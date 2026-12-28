import { createHash } from "node:crypto";
import { berlinClock, taskTime, ledger, plus } from "../core.js";
const stages = [0, 1, 7, 30];
const validDate = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s + "T12:00:00Z")) &&
  new Date(s + "T12:00:00Z").toISOString().slice(0, 10) === s;
const dateAfter = (s, days) => {
  const d = new Date(s + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
// Compare local Berlin wall time: DST gaps are delivered at the first subsequent check,
// repeated fall-back minutes remain one event because its key depends on local date/time.
export function taskReminder(task, now = new Date()) {
  if (
    task?.type !== "task" ||
    task.done ||
    task.reminderEnabled === false ||
    !validDate(task.date) ||
    !task.id ||
    !task.name ||
    !["Philipp", "Leonie", "Beide"].includes(task.person)
  )
    return null;
  const clock = berlinClock(now),
    time = taskTime(task);
  const stage = [...stages].reverse().find((days) => {
    const day = dateAfter(task.date, days);
    return day < clock.date || (day === clock.date && time <= clock.time);
  });
  if (stage === undefined) return null;
  // If the service was unavailable, send only the latest achieved milestone, not a burst of past notifications.
  const eventKey =
    "task:" +
    createHash("sha256")
      .update(JSON.stringify([task.id, task.date, time]))
      .digest("hex") +
    ":" +
    stage;
  return {
    eventKey,
    stage,
    person: task.person,
    message: `${stage === 0 ? "Aufgabe fällig" : `${stage} ${stage === 1 ? "Tag" : "Tage"} überfällig`}: ${String(task.name).slice(0, 150)} · ${task.date.slice(8, 10)}.${task.date.slice(5, 7)}. ${time} Uhr`,
  };
}
export function reminderCandidates(data, devices, now = new Date()) {
  const clock = berlinClock(now),
    all = Object.values(data || {}),
    prefs = data?.settings || {};
  const tasks = all.map((t) => taskReminder(t, now)).filter(Boolean);
  const general = [];
  if (clock.time >= "08:00") {
    const stock = all.filter(
      (x) =>
        x.type === "stock" &&
        x.date &&
        x.date <= plus(clock.date, prefs.days ?? 3),
    ).length;
    if (stock) general.push(`${stock} MHD-Hinweis${stock === 1 ? "" : "e"}`);
    const list = ledger(all, clock.date).filter(
      (x) => !x.transfer && x.date.startsWith(clock.date.slice(0, 7)),
    );
    const over = Object.entries(prefs.budgets || {}).some(
      ([k, v]) =>
        Number(v) > 0 &&
        list
          .filter((x) => k === "Gesamt" || k === x.cat)
          .reduce((a, b) => a + b.amount, 0) >= Number(v),
    );
    if (over) general.push("Budget erreicht");
  }
  const jobs = [];
  for (const d of devices || []) {
    const who = d.members?.person;
    if (!d.endpoint || !["Philipp", "Leonie"].includes(who)) continue;
    for (const t of tasks)
      if (t.person === who || t.person === "Beide")
        jobs.push({ ...t, device: d });
    if (general.length)
      jobs.push({
        eventKey: "daily:" + clock.date,
        message: general.join(" · "),
        device: d,
      });
  }
  return jobs;
}
const rowKey = (endpoint, event) => JSON.stringify([endpoint, event]);
// Avoid claiming already delivered or recently claimed events in each five-minute run.
export async function dispatchReminders(client, jobs, send, now = new Date()) {
  if (!jobs.length) return { sent: 0, failed: 0 };
  const existing = new Map(),
    keys = [...new Set(jobs.map((x) => x.eventKey))];
  for (let i = 0; i < keys.length; i += 40) {
    const { data } = await client
      .from("reminder_deliveries")
      .select("endpoint,event_key,sent_at,claimed_at")
      .in("event_key", keys.slice(i, i + 40))
      .throwOnError();
    for (const d of data || [])
      existing.set(rowKey(d.endpoint, d.event_key), d);
  }
  const due = jobs
    .filter((j) => {
      const old = existing.get(rowKey(j.device.endpoint, j.eventKey));
      return (
        !old || (!old.sent_at && Date.parse(old.claimed_at) < +now - 600000)
      );
    })
    .slice(0, 12);
  let sent = 0,
    failed = 0;
  async function deliver(j) {
    const { data: claim } = await client
      .rpc("claim_reminder", {
        p_endpoint: j.device.endpoint,
        p_event: j.eventKey,
      })
      .throwOnError();
    if (claim !== true) return;
    try {
      await send(client, j.device, j.message, j.eventKey);
      await client
        .from("reminder_deliveries")
        .update({ sent_at: new Date().toISOString() })
        .eq("endpoint", j.device.endpoint)
        .eq("event_key", j.eventKey)
        .throwOnError();
      sent++;
    } catch {
      failed++; /* Lease expires after ten minutes; transient push errors can be retried. */
    }
  }
  for (let i = 0; i < due.length; i += 4) {
    const results = await Promise.allSettled(due.slice(i, i + 4).map(deliver));
    failed += results.filter((x) => x.status === "rejected").length;
  }
  return { sent, failed };
}
