import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  MockAgent,
  getGlobalDispatcher,
  setGlobalDispatcher,
  fetch as undiciFetch,
} from "undici";
import {
  transferBought,
  merge,
  taskIsDue,
  berlinClock,
  taskTime,
  needs,
  isFoodCandidate,
} from "../core.js";
import {
  taskReminder,
  reminderCandidates,
  dispatchReminders,
} from "../server/reminders.mjs";
import {
  validateLeftoversInput,
  normalizeLeftovers,
} from "../server/leftovers.mjs";
import { ai } from "../server/lib.mjs";
import handler from "../netlify/functions/house.mjs";
import { config } from "../netlify/functions/reminder.mjs";
const task = {
  id: "task1",
  type: "task",
  name: "Bad putzen",
  date: "2026-12-28",
  remindAt: "18:30",
  person: "Leonie",
  done: false,
  repeat: "Einmal",
};
const when = (iso) => new Date(iso + "Z");

test("Unified stock and shopping transfer: preserve old MHD, open items and deterministic lot identity", () => {
  const s = {
    a: { type: "shop", id: "a", name: "Reis", qty: 1, unit: "kg", done: true },
    b: { type: "shop", id: "b", name: "Milch", qty: 1, unit: "l", done: false },
    old: {
      type: "stock",
      id: "old",
      name: "Reis",
      qty: 200,
      unit: "g",
      date: "2027-01-03",
      store: "Gefrierschrank",
    },
  };
  const ops = transferBought(s, ["a", "b", "a"]);
  assert.equal(ops.length, 2);
  assert.equal(ops[0].id, "purchase:a");
  assert.equal(ops[0].store, "Vorrat");
  assert.equal(ops[1], "a");
  assert.ok(!ops[0].date);
  const apply = (data, ops) => {
    const copy = { ...data };
    for (const o of ops)
      typeof o === "string" ? delete copy[o] : (copy[o.id] = o);
    return copy;
  };
  const l = apply(s, ops),
    r = apply(s, transferBought(s, ["a"]));
  assert.deepEqual(merge(s, l, r).conflicts, []);
  assert.deepEqual(merge(s, l, r).out, l);
  assert.deepEqual(l.old, s.old);
  assert.deepEqual(l.b, s.b);
  assert.deepEqual(transferBought(l, ["a"]), []);
  assert.deepEqual(transferBought({ ...l, a: s.a }, ["a"]), ["a"]);
  assert.deepEqual(
    needs(
      [{ recipe: "r", servings: 2 }],
      [{ id: "r", servings: 2, ingredients: "1200 g Reis" }],
      [l.old, l["purchase:a"]],
    ),
    [],
  );
  assert.throws(
    () => transferBought({ ...s, a: { ...s.a, qty: 0 } }, ["a"]),
    /Menge/,
  );
});
test("Task due clock and reminder stages 0,1,7,30 in Europe/Berlin; overdue latest only, cancellation and DST", () => {
  assert.equal(config.schedule, "*/5 * * * *");
  assert.deepEqual(berlinClock(when("2026-12-28T17:30")), {
    date: "2026-12-28",
    time: "18:30",
  });
  assert.equal(taskIsDue(task, berlinClock(when("2026-12-28T17:29"))), false);
  assert.equal(taskReminder(task, when("2026-12-28T17:29")), null);
  const first = taskReminder(task, when("2026-12-28T17:30"));
  assert.equal(first.stage, 0);
  assert.equal(
    first.eventKey,
    taskReminder(task, when("2026-12-28T17:40")).eventKey,
  );
  assert.equal(taskReminder(task, when("2026-12-29T17:29")).stage, 0);
  assert.equal(taskReminder(task, when("2026-12-29T17:30")).stage, 1);
  assert.equal(taskReminder(task, when("2027-01-04T17:30")).stage, 7);
  assert.equal(taskReminder(task, when("2027-01-27T17:30")).stage, 30);
  assert.equal(taskReminder(task, when("2027-03-01T12:00")).stage, 30);
  assert.equal(
    taskReminder({ ...task, done: true }, when("2027-01-04T17:30")),
    null,
  );
  assert.equal(
    taskReminder({ ...task, reminderEnabled: false }, when("2027-01-04T17:30")),
    null,
  );
  assert.equal(taskTime({ ...task, remindAt: undefined }), "09:00");
  const spring = { ...task, date: "2027-03-28", remindAt: "02:30" };
  assert.equal(taskReminder(spring, when("2027-03-28T00:55")), null);
  assert.equal(taskReminder(spring, when("2027-03-28T01:00")).stage, 0);
  const fall = { ...task, date: "2027-10-31", remindAt: "02:30" };
  assert.equal(
    taskReminder(fall, when("2027-10-31T00:30")).eventKey,
    taskReminder(fall, when("2027-10-31T01:30")).eventKey,
  );
  assert.notEqual(
    taskReminder({ ...task, remindAt: "18:20" }, when("2026-12-28T17:30"))
      .eventKey,
    first.eventKey,
  );
});
test("Task recipient and daily MHD/Budget dedup keys are separate", () => {
  const devices = [
    { endpoint: "p", members: { person: "Philipp" } },
    { endpoint: "l", members: { person: "Leonie" } },
  ];
  const data = {
    task,
    shared: { ...task, id: "two", person: "Beide" },
    done: { ...task, id: "three", done: true },
    stock: { type: "stock", date: "2026-12-28" },
  };
  let jobs = reminderCandidates(data, devices, when("2026-12-28T17:30"));
  assert.equal(jobs.filter((j) => j.eventKey.startsWith("task:")).length, 3);
  assert.equal(jobs.filter((j) => j.eventKey.startsWith("daily:")).length, 2);
  assert.equal(
    jobs
      .filter((j) => j.person === "Leonie")
      .every((j) => j.device.endpoint === "l"),
    true,
  );
  assert.ok(jobs.some((j) => j.eventKey === "daily:2026-12-28"));
  assert.equal(
    reminderCandidates(data, devices, when("2026-12-28T06:00")).length,
    0,
  );
});

test("SQL migration idempotent and private; claims deduplicate per device, leases retry, cascade removes device history", async () => {
  const pg = new PGlite();
  await pg.exec(
    `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select current_setting('app.uid')::uuid $$;grant usage on schema auth to authenticated;create publication supabase_realtime;`,
  );
  const schema = readFileSync(
      new URL("../schema.sql", import.meta.url),
      "utf8",
    ),
    migration = readFileSync(
      new URL("../migrations/1.3-reminders.sql", import.meta.url),
      "utf8",
    );
  await pg.exec(schema);
  await pg.exec(migration);
  await pg.exec(migration);
  const uid = "20000000-0000-4000-8000-000000000001";
  await pg.exec(
    `insert into auth.users values('${uid}');insert into members values('${uid}','Philipp');insert into devices(endpoint,owner,sub) values('p','${uid}','{}'),('p2','${uid}','{}');update house set version=1,data='{"keep":true}' where id=1;`,
  );
  await pg.exec("set role service_role");
  const claim = async (ep, k) =>
    (await pg.query("select public.claim_reminder($1,$2) as claimed", [ep, k]))
      .rows[0].claimed;
  assert.equal(await claim("p", "task:one:0"), true);
  assert.equal(await claim("p", "task:one:0"), false);
  assert.equal(await claim("p2", "task:one:0"), true);
  await pg.exec(
    "update reminder_deliveries set claimed_at=now()-interval '11 minutes' where endpoint='p'",
  );
  assert.equal(await claim("p", "task:one:0"), true);
  await pg.exec(
    "update reminder_deliveries set sent_at=now() where endpoint='p'",
  );
  assert.equal(await claim("p", "task:one:0"), false);
  // Dispatch using the real SQL table with a small database-client adapter; send is a test recorder only.
  const adapter = {
    from: () => ({
      select: () => ({
        in: (_col, keys) => ({
          throwOnError: async () => ({
            data: (
              await pg.query(
                "select endpoint,event_key,sent_at,claimed_at from reminder_deliveries where event_key=any($1::text[])",
                [keys],
              )
            ).rows,
          }),
        }),
      }),
      update: (values) => ({
        eq: (_e, endpoint) => ({
          eq: (_k, event) => ({
            throwOnError: async () => {
              await pg.query(
                "update reminder_deliveries set sent_at=$1 where endpoint=$2 and event_key=$3",
                [values.sent_at, endpoint, event],
              );
              return { data: [] };
            },
          }),
        }),
      }),
    }),
    rpc: (_, args) => ({
      throwOnError: async () => ({
        data: await claim(args.p_endpoint, args.p_event),
      }),
    }),
  };
  let sent = [];
  const jobs = [
    { eventKey: "task:test:0", device: { endpoint: "p" }, message: "Test" },
    { eventKey: "task:test:0", device: { endpoint: "p2" }, message: "Test" },
  ];
  assert.deepEqual(
    await dispatchReminders(adapter, jobs, async (_c, d) => {
      sent.push(d.endpoint);
    }),
    { sent: 2, failed: 0 },
  );
  assert.deepEqual(
    await dispatchReminders(adapter, jobs, async () =>
      assert.fail("duplicate"),
    ),
    { sent: 0, failed: 0 },
  );
  assert.equal(sent.length, 2);
  const nextJob = [
    {
      eventKey: "task:test:1",
      device: { endpoint: "p" },
      message: "Test followup",
    },
  ];
  assert.deepEqual(
    await dispatchReminders(adapter, nextJob, async () => {
      throw Error("test failure");
    }),
    { sent: 0, failed: 1 },
  );
  assert.deepEqual(
    await dispatchReminders(adapter, nextJob, async () =>
      assert.fail("lease active"),
    ),
    { sent: 0, failed: 0 },
  );
  await pg.exec(
    "update reminder_deliveries set claimed_at=now()-interval '11 minutes' where event_key='task:test:1'",
  );
  assert.deepEqual(await dispatchReminders(adapter, nextJob, async () => {}), {
    sent: 1,
    failed: 0,
  });
  await pg.exec("delete from devices where endpoint='p'");
  assert.equal(
    (await pg.query("select * from reminder_deliveries where endpoint='p'"))
      .rows.length,
    0,
  );
  await pg.exec("reset role");
  await pg.exec("set role authenticated");
  await assert.rejects(pg.query("select * from reminder_deliveries"));
  await assert.rejects(pg.query("select claim_reminder('p2','x')"));
  await pg.exec("reset role");
  assert.deepEqual((await pg.query("select data from house")).rows[0].data, {
    keep: true,
  });
  await pg.close();
});
const input = {
  preferences: {
    persons: 2,
    extras: false,
    maxMinutes: 30,
    kind: "Mittagessen",
    diet: "Vegetarisch",
  },
  stock: [
    { id: "r", name: "Reis", qty: 0.5, unit: "kg" },
    { id: "e", name: "Eier", qty: 3, unit: "Stück" },
  ],
  mustUse: ["r"],
};
const idea = {
  name: "Reispfanne",
  minutes: 20,
  servings: 2,
  instructions: "Reis garen und Eier braten.",
  used: [
    { stockId: "r", qty: 200, unit: "g" },
    { stockId: "e", qty: 2, unit: "Stück" },
  ],
  missing: [],
};
test("Leftovers validates actual lots, quantities, units, required ingredients and no implicit extras", () => {
  assert.equal(validateLeftoversInput(input), input);
  const x = normalizeLeftovers({ items: [idea] }, input).items[0];
  assert.equal(x.ingredients, "0,2 kg Reis\n2 Stück Eier");
  assert.equal(x.used[0].stockId, "r");
  for (const r of [
    { ...idea, used: [{ stockId: "x", qty: 1, unit: "Stück" }] },
    {
      ...idea,
      used: [
        { stockId: "r", qty: 300, unit: "g" },
        { stockId: "r", qty: 300, unit: "g" },
      ],
    },
    { ...idea, used: [{ stockId: "r", qty: 200, unit: "ml" }] },
    { ...idea, used: [{ stockId: "e", qty: 1, unit: "Stück" }] },
    { ...idea, missing: [{ name: "Öl", qty: 1, unit: "EL" }] },
    { ...idea, servings: 3 },
    { ...idea, minutes: 60 },
  ])
    assert.equal(normalizeLeftovers({ items: [r] }, input).items.length, 0);
  const extras = {
    ...input,
    preferences: { ...input.preferences, extras: true },
  };
  assert.equal(
    normalizeLeftovers(
      {
        items: [
          { ...idea, missing: [{ name: "Olivenöl", qty: 1, unit: "EL" }] },
        ],
      },
      extras,
    ).items[0].missing.length,
    1,
  );
  assert.equal(
    normalizeLeftovers(
      {
        items: [
          { ...idea, missing: [{ name: "Spülmittel", qty: 1, unit: "EL" }] },
        ],
      },
      extras,
    ).items.length,
    0,
  );
  assert.ok(!isFoodCandidate("Waschmittel"));
  assert.ok(isFoodCandidate("Mittelscharfer Senf"));
  assert.ok(isFoodCandidate("Reispapier"));
  assert.throws(
    () =>
      validateLeftoversInput({
        ...input,
        stock: [{ id: "r", name: "Spülmittel", qty: 1, unit: "l" }],
      }),
    /Vorrat/,
  );
});
test("Leftovers authenticated API, daily limit and original JSON input contract; controlled network only", async () => {
  const old = getGlobalDispatcher(),
    mock = new MockAgent();
  mock.disableNetConnect();
  setGlobalDispatcher(mock);
  const oldFetch = globalThis.fetch;
  globalThis.fetch = undiciFetch;
  const env = {
      OPENAI_API_KEY: "test-not-live",
      OPENAI_MODEL: "gpt-4.1-mini",
      VITE_SUPABASE_URL: "https://leftovers-test.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "dummy",
      AI_LIMIT: "12",
    },
    backup = {};
  for (const [k, v] of Object.entries(env)) {
    backup[k] = process.env[k];
    process.env[k] = v;
  }
  const pool = mock.get("https://api.openai.com"),
    db = mock.get(env.VITE_SUPABASE_URL),
    user = "2aa98a90-2c96-4f66-9c4a-0b25bde35852";
  const req = (token = true, i = input) =>
    new Request("https://localhost/.netlify/functions/house", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer tok" } : {}),
      },
      body: JSON.stringify({ action: "leftovers", input: i }),
    });
  function auth(member) {
    db.intercept({ path: "/auth/v1/user", method: "GET" }).reply(200, {
      id: user,
      aud: "authenticated",
    });
    db.intercept({ path: /^\/rest\/v1\/members\?/, method: "GET" }).reply(
      200,
      member ? [{ id: user, person: "Philipp" }] : [],
    );
  }
  function charge(n) {
    db.intercept({ path: "/rest/v1/rpc/charge", method: "POST" }).reply(
      200,
      (r) => {
        assert.match(JSON.parse(r.body).b, /ai$/);
        return n;
      },
    );
  }
  try {
    assert.equal((await handler(req(false))).status, 401);
    auth(false);
    assert.equal((await handler(req())).status, 403);
    auth(true);
    assert.equal((await handler(req(true, { stock: [] }))).status, 422);
    auth(true);
    charge(13);
    assert.equal((await handler(req())).status, 429);
    auth(true);
    charge(1);
    pool
      .intercept({ path: "/v1/responses", method: "POST" })
      .reply(200, (r) => {
        const b = JSON.parse(r.body);
        assert.match(b.input[0].content[0].text, /JSON/);
        assert.match(b.input[0].content[0].text, /Reis/);
        assert.equal(b.text.format.type, "json_object");
        assert.equal(b.tools, undefined);
        return {
          status: "completed",
          output: [
            {
              type: "message",
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({ items: [idea] }),
                },
              ],
            },
          ],
        };
      });
    let response = await handler(req());
    assert.equal(response.status, 200);
    assert.equal((await response.json()).items[0].name, "Reispfanne");
    mock.assertNoPendingInterceptors();
  } finally {
    for (const [k, v] of Object.entries(backup)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    globalThis.fetch = oldFetch;
    setGlobalDispatcher(old);
    await mock.close();
  }
});
