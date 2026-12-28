export const people = ["Philipp", "Leonie"],
  stores = ["Vorrat"],
  cats = [
    "Lebensmittel",
    "Wohnen",
    "Freizeit",
    "Mobilität",
    "Haushalt",
    "Sonstiges",
  ];
const rules = {
  "Obst & Gemüse":
    /apfel|äpfel|tomat|kartoffel|banan|obst|gemüse|zwiebel|lauch|gurke|möhre|karotte|salat|paprika|beere|brokkoli|pilz|birne|spinat|zitrone|avocado|zucchini|orange|basilikum|petersilie/,
  Backwaren: /brot|brötchen|brezel|toast|baguette/,
  "Fleisch & Fisch":
    /hähn|hackfleisch|schwein|rind|steak|lachs|fisch|wurst|pute|schinken/,
  Kühlregal:
    /milch|käse|ei(er)?$|butter|sahne|quark|joghurt|moz(z)?arella|feta|parmesan|tofu|skyr|creme|schmand/,
  Trockenwaren:
    /nudel|pasta|penne|spaghetti|mehl|reis|hafer|zucker|müsli|linsen|couscous/,
  "Konserven & Gewürze":
    /öl|essig|salz|pfeffer|dose|bohne|gewürz|sauce|soße|brühe|mark|senf/,
  Tiefkühlung: /^tk|tiefkühl|gefroren|eiscreme/,
  Getränke: /wasser|saft|bier|wein|kaffee|tee|cola/,
  "Süßes & Snacks": /schoko|chips|keks|nüsse|gummi/,
  "Drogerie & Haushalt":
    /papier|reiniger|seife|pasta für zähne|shampoo|mittel|folie|müll|zahn/,
  Sonstiges: /.*/,
};
export const departments = Object.keys(rules),
  dept = (n) =>
    ["Tiefkühlung", "Drogerie & Haushalt", ...departments].find((k) =>
      rules[k].test(n.toLowerCase()),
    );
export const money = (n) =>
  (n / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
export function iso(d = new Date()) {
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export function plus(s, n) {
  let d = new Date(s + "T12:00");
  d.setDate(d.getDate() + n);
  return iso(d);
}
export function next(s, period, anchor = s) {
  if (period !== "Monatlich")
    return plus(
      s,
      period === "Täglich" ? 1 : period === "Wöchentlich" ? 7 : 14,
    );
  let d = new Date(s + "T12:00");
  d.setMonth(d.getMonth() + 2, 0);
  d.setDate(Math.min(+anchor.slice(-2), d.getDate()));
  return iso(d);
}
export function ledger(all, today) {
  let out = [];
  for (let a of all.filter((x) => x.type === "expense")) {
    let date = a.date;
    do {
      out.push({ ...a, date, original: a });
      if (!a.repeat || a.repeat === "Einmal") break;
      date = next(date, a.repeat, a.date);
    } while (date <= today && date > a.date);
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
export function balance(list) {
  return list.reduce(
    (s, x) =>
      s +
      (x.payer === "Philipp" ? x.amount : 0) -
      Math.round((x.amount * x.split) / 100),
    0,
  );
}
export const unitList = [
  "Stück",
  "g",
  "kg",
  "ml",
  "l",
  "EL",
  "TL",
  "Packung",
  "Dose",
  "Bund",
  "Prise",
  "Portion",
];
export function ingredient(line) {
  let m = line
    .trim()
    .match(
      /^(\d+(?:[.,]\d+)?)\s*(Stück|Stk\.?|g|kg|ml|l|EL|TL|Packung|Dose|Bund|Prise|Portion)?\s+(.+)$/i,
    );
  return m
    ? {
        qty: +m[1].replace(",", "."),
        unit:
          unitList.find((u) => u.toLowerCase() === m[2]?.toLowerCase()) ||
          "Stück",
        name: m[3],
      }
    : { qty: 1, unit: "Stück", name: line.trim() };
}
export const factor = (x) => (["kg", "l"].includes(x.unit) ? 1000 : 1);
export const key = (x) =>
  x.name.trim().toLowerCase() + "|" + ({ kg: "g", l: "ml" }[x.unit] || x.unit);
export const round = (n) => Math.round(n * 1000) / 1000;
export function needs(meals, recipes, stock = [], shopping = []) {
  const map = new Map();
  for (let m of meals) {
    let r = recipes.find((x) => x.id === m.recipe);
    if (!r) continue;
    for (let line of r.ingredients.split("\n").filter((a) => a.trim())) {
      let a = ingredient(line),
        k = key(a),
        x = map.get(k) || { ...a, qty: 0 };
      x.qty += (a.qty * factor(a) * m.servings) / (r.servings * factor(x));
      map.set(k, x);
    }
  }
  return [...map.values()]
    .map((x) => ({
      ...x,
      qty: round(
        x.qty -
          [...stock, ...shopping.filter((y) => !y.done)]
            .filter((y) => key(y) === key(x))
            .reduce((a, b) => a + (b.qty * factor(b)) / factor(x), 0),
      ),
    }))
    .filter((x) => x.qty > 0);
}
function stable(x) {
  return JSON.stringify(x, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
export function merge(base, local, remote) {
  let out = { ...remote },
    conflicts = [];
  const same = (a, b) => stable(a) === stable(b);
  for (let id of new Set([...Object.keys(base), ...Object.keys(local)])) {
    if (same(base[id], local[id])) continue;
    if (!same(base[id], remote[id]) && !same(local[id], remote[id]))
      conflicts.push(id);
    if (local[id]) out[id] = local[id];
    else delete out[id];
  }
  return { out, conflicts };
}

// A checked shopping entry becomes one stable stock lot, regardless of which device clears it.
// Separate lots preserve existing expiry dates and prevent duplicate transfers after concurrent sync.
export function transferBought(data, selectedIds) {
  const ops = [];
  for (const id of new Set(selectedIds)) {
    const item = data[id];
    if (!item || item.type !== "shop" || item.done !== true) continue;
    if (
      !item.name?.trim() ||
      !Number.isFinite(Number(item.qty)) ||
      Number(item.qty) <= 0 ||
      !unitList.includes(item.unit)
    )
      throw Error("Name, Menge oder Einheit eines Einkaufs prüfen.");
    const stockId = "purchase:" + item.id;
    if (
      data[stockId] &&
      (data[stockId].type !== "stock" ||
        data[stockId].sourceShoppingId !== item.id)
    )
      throw Error("Dieser Einkauf kann nicht eindeutig übernommen werden.");
    if (!data[stockId])
      ops.push({
        id: stockId,
        type: "stock",
        name: item.name.trim(),
        qty: Number(item.qty),
        unit: item.unit,
        store: "Vorrat",
        sourceShoppingId: item.id,
      });
    ops.push(item.id);
  }
  return ops;
}
export function berlinClock(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Berlin",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}
export const taskTime = (task) =>
  typeof task?.remindAt === "string" &&
  /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(task.remindAt)
    ? task.remindAt
    : "09:00";
export const taskIsDue = (task, clock = berlinClock()) =>
  !!task?.date &&
  (task.date < clock.date ||
    (task.date === clock.date && taskTime(task) <= clock.time));
// Kitchen ideas must not select obvious non-food household articles.
export const isFoodCandidate = (name) =>
  typeof name === "string" &&
  name.trim() &&
  !/(?:reiniger|reinigungsmittel|spülmittel|waschmittel|putzmittel|weichspüler|desinfektionsmittel|toilettenpapier|klopapier|taschentücher|küchenrolle|backpapier|alufolie|frischhaltefolie|zahnpasta|zahnbürste|hundefutter|katzenfutter|tierfutter|spülmaschinentabs|geschirrspültabs|spülschwamm|müllbeutel|plastikbeutel|feuchttücher|nagellack|kalklöser|entkalker|\b(?:batterie|batterien|waschpulver|spültabs|desinfektion|bleiche|medikament|medikamente|tabletten|kerzen|tiersnack|dünger|kosmetik|deo|windeln|shampoo|seife)\b)/i.test(
    name,
  );
