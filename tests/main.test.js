import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  merge,
  needs,
  ledger,
  balance,
  ingredient,
  next,
  dept,
} from "../core.js";
import { urlOf, allowedIP, validPush, parseRecipe } from "../server/lib.mjs";
import handler from "../netlify/functions/house.mjs";
test("Rundung und Ausgleich", () => {
  for (let n = 0; n <= 100; n++) {
    const a = { payer: "Philipp", split: n, amount: 2355 },
      owed = balance([a]);
    assert.equal(owed, 2355 - Math.round((2355 * n) / 100));
    assert.equal(
      balance([a, { payer: "Leonie", amount: owed, split: 100 }]),
      0,
    );
  }
});
test("Monatsende", () => {
  const a = ledger(
    [{ type: "expense", date: "2024-01-31", repeat: "Monatlich" }],
    "2024-03-31",
  );
  assert.deepEqual(
    a.map((x) => x.date),
    ["2024-03-31", "2024-02-29", "2024-01-31"],
  );
  assert.equal(next("2026-12-28", "Wöchentlich"), "2027-01-04");
});
test("Mengen und Einheiten", () => {
  let m = { recipe: "r", servings: 1 },
    r = {
      id: "r",
      servings: 2,
      ingredients: "1 kg Reis\n1,5 l Milch\n1 EL Öl",
    };
  assert.deepEqual(
    needs(
      [m, m],
      [r],
      [ingredient("750 g reis")],
      [ingredient("500 ml Milch")],
    ).map((x) => x.qty),
    [0.25, 1, 1],
  );
  assert.equal(dept("TK Beeren"), "Tiefkühlung");
});
test("Konflikt bei Änderung gegen Löschung", () => {
  let a = { a: { x: 1 } },
    b = { b: { x: 2 } };
  assert.deepEqual(merge({}, a, b), { out: { ...a, ...b }, conflicts: [] });
  assert.deepEqual(merge(a, {}, { a: { x: 3 } }).conflicts, ["a"]);
  assert.equal(merge(a, { a: { x: 2 } }, { a: { x: 2 } }).conflicts.length, 0);
});
test("Import verschachteltes JSON-LD", () => {
  const r = parseRecipe(
    '<script type="application/ld+json">' +
      JSON.stringify({
        "@graph": [
          {
            "@type": "Recipe",
            recipeIngredient: ["2 Eier"],
            totalTime: "PT1H10M",
            recipeInstructions: [{ text: "Kochen" }],
          },
        ],
      }) +
      "</script>",
    "https://example.org",
  );
  assert.equal(r.minutes, 70);
  assert.equal(r.instructions, "Kochen");
});
test("URL-Grenzen", () => {
  for (let s of [
    "file:///etc",
    "http://example.org",
    "https://127.0.0.1",
    "https://user@example.com",
    "https://[::1]",
    "https://localhost",
    "https://example.com:8080",
  ])
    assert.throws(() => urlOf(s));
  for (let a of [
    "::1",
    "::ffff:127.0.0.1",
    "169.254.169.254",
    "10.1.1.2",
    "192.168.1.1",
  ])
    assert.equal(allowedIP(a), false);
  assert.equal(
    validPush({
      endpoint: "https://example.org",
      keys: { auth: "x", p256dh: "x" },
    }),
    false,
  );
});
test("API verweigert ohne Token", async () => {
  for (let method of ["GET", "POST"])
    assert.equal(
      (
        await handler(
          new Request("https://example.org", {
            method,
            headers: { "Content-Type": "application/json" },
          }),
        )
      ).status,
      method === "GET" ? 405 : 401,
    );
});
test("Postgres RLS, Rollen, Versionsschutz und Wiederholbarkeit", async () => {
  const pg = new PGlite();
  const uuid = (n) => "20000000-0000-4000-8000-00000000000" + n;
  await pg.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select current_setting('app.uid')::uuid $$;
 grant usage on schema auth to authenticated;
 create publication supabase_realtime;`);
  const sql = readFileSync("schema.sql", "utf8");
  await pg.exec(sql);
  await pg.exec(sql);
  await pg.exec(`insert into auth.users values('${uuid(1)}'),('${uuid(2)}'),('${uuid(3)}');
 insert into members values ('${uuid(1)}','Philipp'),('${uuid(2)}','Leonie');set role anon`);
  await assert.rejects(pg.query("select * from house"));
  await pg.exec(`set role authenticated; set app.uid='${uuid(3)}'`);
  assert.equal((await pg.query("select * from house")).rows.length, 0);
  assert.equal((await pg.query("update house set version=1")).affectedRows, 0);
  await assert.rejects(pg.query("select * from devices"));
  await assert.rejects(pg.query("select charge(auth.uid(),'x')"));
  await pg.exec(`set app.uid='${uuid(1)}'`);
  assert.equal((await pg.query("select * from members")).rows.length, 1);
  await assert.rejects(pg.query("update house set version=3"));
  await pg.exec(
    `update house set data='{"a":1}',version=1 where version=0;set app.uid='${uuid(2)}'`,
  );
  assert.equal((await pg.query("select data from house")).rows[0].data.a, 1);
  assert.equal(
    (await pg.query("update house set version=1 where version=0")).affectedRows,
    0,
  );
  await pg.close();
});
test("Parallele Änderung verschachtelter Budgets", () => {
  const a = { settings: { budgets: { Gesamt: 200 } } };
  const b = { settings: { budgets: { Gesamt: 300 } } };
  assert.deepEqual(merge({}, a, b).conflicts, ["settings"]);
  assert.deepEqual(merge(a, b, a).out, b);
});
test("Import ohne Recipe wird abgelehnt", () =>
  assert.throws(() => parseRecipe("<html></html>", "https://example.org")));
test("Push-Nachricht lässt sich für ein Testgerät erstellen", async () => {
  const web = await import("web-push");
  const { randomBytes } = await import("node:crypto");
  const client = web.generateVAPIDKeys();
  const sub = {
    endpoint: "https://web.push.apple.com/test",
    keys: {
      auth: randomBytes(16).toString("base64url"),
      p256dh: client.publicKey,
    },
  };
  assert.equal(validPush(sub), true);
  const request = await web.generateRequestDetails(sub, "Test", {
    vapidDetails: {
      subject: "mailto:test@example.org",
      ...web.generateVAPIDKeys(),
    },
  });
  assert.ok(request.body.length > 4);
});
