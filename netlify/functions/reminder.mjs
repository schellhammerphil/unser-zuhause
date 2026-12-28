import { db, send } from "../../server/lib.mjs";
import { ledger, plus } from "../../core.js";
export const config = { schedule: "0 7 * * *" };
export default async () => {
  const c = db(),
    {
      data: { data },
    } = await c.from("house").select().single().throwOnError();
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Berlin",
  });
  const all = Object.values(data),
    prefs = data.settings || {},
    list = ledger(all, today).filter(
      (x) => !x.transfer && x.date.startsWith(today.slice(0, 7)),
    );
  const over = Object.entries(prefs.budgets || {}).some(
    ([k, v]) =>
      v &&
      list
        .filter((x) => k === "Gesamt" || k === x.cat)
        .reduce((a, b) => a + b.amount, 0) >= v,
  );
  const stock = all.filter(
    (x) =>
      x.type === "stock" && x.date && x.date <= plus(today, prefs.days ?? 3),
  ).length;
  const { data: devices } = await c
    .from("devices")
    .select("*,members(person)")
    .throwOnError();
  await Promise.all(
    devices.map(async (d) => {
      let tasks = all.filter(
        (x) =>
          x.type === "task" &&
          !x.done &&
          x.date <= today &&
          [d.members.person, "Beide"].includes(x.person),
      ).length;
      let text = [
        stock && stock + " MHD-Hinweise",
        tasks && tasks + " fällige Aufgaben",
        over && "Budget erreicht",
      ]
        .filter(Boolean)
        .join(" · ");
      if (text) await send(c, d, text);
    }),
  );
};
