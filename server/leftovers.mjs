import { unitList, factor, key, round, isFoodCandidate } from "../core.js";
const text = (x, n) => (typeof x === "string" ? x.trim().slice(0, n) : "");
const number = (x, max = 1e6) =>
  ["number", "string"].includes(typeof x) &&
  x !== null &&
  x !== "" &&
  Number.isFinite(Number(x)) &&
  Number(x) > 0 &&
  Number(x) <= max
    ? Number(x)
    : null;
const unitGroup = (u) => ({ kg: "g", l: "ml" })[u] || u;
export function validateLeftoversInput(input) {
  if (
    !input ||
    !Array.isArray(input.stock) ||
    !input.stock.length ||
    input.stock.length > 200 ||
    JSON.stringify(input).length > 110000
  )
    throw Error("KI-Resteverwertung: Bitte vorhandene Zutaten auswählen.");
  const p = input.preferences;
  if (
    !p ||
    !Number.isInteger(p.persons) ||
    p.persons < 1 ||
    p.persons > 12 ||
    typeof p.extras !== "boolean" ||
    !(
      p.maxMinutes === null ||
      (Number.isInteger(p.maxMinutes) &&
        p.maxMinutes >= 5 &&
        p.maxMinutes <= 180)
    )
  )
    throw Error("KI-Resteverwertung: Portionen oder Zeit prüfen.");
  const ids = new Set();
  for (const x of input.stock) {
    if (
      !x ||
      typeof x.id !== "string" ||
      !x.id ||
      x.id.length > 150 ||
      ids.has(x.id) ||
      !text(x.name, 100) ||
      !isFoodCandidate(x.name) ||
      !number(x.qty) ||
      !unitList.includes(x.unit)
    )
      throw Error("KI-Resteverwertung: Eintrag im Vorrat prüfen.");
    ids.add(x.id);
  }
  if (
    !Array.isArray(input.mustUse) ||
    input.mustUse.length > 12 ||
    new Set(input.mustUse).size !== input.mustUse.length ||
    input.mustUse.some((id) => !ids.has(id))
  )
    throw Error("KI-Resteverwertung: ausgewählte Zutaten prüfen.");
  return input;
}
function displayAmount(x) {
  return `${String(round(x.qty)).replace(".", ",")} ${x.unit} ${x.name}`;
}
export function normalizeLeftovers(value, input) {
  if (!Array.isArray(value?.items))
    throw Error(
      "KI-Resteverwertung: Rezeptantwort konnte nicht gelesen werden.",
    );
  const stock = new Map(input.stock.map((x) => [x.id, x])),
    p = input.preferences,
    items = [],
    seen = new Set();
  for (const r of value.items.slice(0, 4)) {
    const name = text(r?.name, 180),
      instructions = text(r?.instructions, 10000),
      minutes = number(r?.minutes, 180);
    if (
      !name ||
      !instructions ||
      !minutes ||
      !Number.isInteger(minutes) ||
      (p.maxMinutes && minutes > p.maxMinutes) ||
      Number(r.servings) !== p.persons ||
      seen.has(name.toLocaleLowerCase("de-DE")) ||
      !Array.isArray(r.used) ||
      !r.used.length ||
      r.used.length > 40 ||
      !Array.isArray(r.missing) ||
      r.missing.length > (p.extras ? 3 : 0)
    )
      continue;
    const totals = new Map(),
      actual = [],
      missing = [];
    let ok = true;
    for (const u of r.used) {
      const x = stock.get(u?.stockId),
        qty = number(u?.qty),
        unit = u?.unit;
      if (
        !x ||
        !qty ||
        !unitList.includes(unit) ||
        unitGroup(unit) !== unitGroup(x.unit)
      ) {
        ok = false;
        break;
      }
      // Validate cumulative usage for this exact lot in its own unit, even if the model splits it.
      const q = (qty * factor({ unit })) / factor(x),
        total = (totals.get(x.id) || 0) + q;
      if (
        total > Number(x.qty) + 1e-8 ||
        round(total) > Number(x.qty) + 1e-8 ||
        round(total) <= 0
      ) {
        ok = false;
        break;
      }
      totals.set(x.id, total);
    }
    if (!ok || input.mustUse.some((id) => !totals.has(id))) continue;
    for (const [id, qty] of totals) {
      const x = stock.get(id);
      actual.push({ stockId: id, name: x.name, qty: round(qty), unit: x.unit });
    }
    for (const m of r.missing) {
      const n = text(m?.name, 100),
        qty = number(m?.qty),
        unit = m?.unit;
      if (
        !n ||
        !isFoodCandidate(n) ||
        !qty ||
        !unitList.includes(unit) ||
        round(qty) <= 0
      ) {
        ok = false;
        break;
      }
      missing.push({ name: n, qty: round(qty), unit });
    }
    if (!ok) continue;
    // Use existing names and validated quantities, not a free-form ingredient list from the model.
    const merged = new Map();
    for (const a of [...actual, ...missing]) {
      const k = key(a),
        x = merged.get(k) || { name: a.name, qty: 0, unit: a.unit };
      x.qty += (a.qty * factor(a)) / factor(x);
      merged.set(k, x);
    }
    seen.add(name.toLocaleLowerCase("de-DE"));
    items.push({
      name,
      instructions,
      minutes,
      servings: p.persons,
      category: text(r.category, 80),
      ingredients: [...merged.values()].map(displayAmount).join("\n"),
      used: actual,
      missing,
    });
    if (items.length >= 3) break;
  }
  return {
    items,
    reason: items.length
      ? ""
      : text(value.reason, 240) ||
        "Keine passende Idee mit den ausgewählten Zutaten und Mengen gefunden. Bitte ändere die Auswahl oder erlaube bis zu drei zusätzliche Zutaten.",
  };
}
