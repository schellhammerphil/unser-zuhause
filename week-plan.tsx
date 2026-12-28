import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  Check,
  Sparkles,
  RefreshCw,
  BookOpen,
  Search,
  ExternalLink,
} from "lucide-react";
import { api } from "./sync";
import { ingredient } from "./core";

const meals = ["Mittagessen", "Abendessen"];
const label = (date: string) =>
  new Date(date + "T12:00").toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
const clean = (x: unknown, n = 180) =>
  typeof x === "string" ? x.trim().slice(0, n) : "";
const norm = (x: unknown) => clean(x).toLocaleLowerCase("de-DE");
const safeUrl = (v: unknown) => {
  try {
    const u = new URL(String(v));
    return u.protocol === "https:" && !u.username && !u.password ? u.href : "";
  } catch {
    return "";
  }
};
const validRecipe = (r: any) =>
  !!r &&
  clean(r.name) &&
  clean(r.ingredients, 16000) &&
  clean(r.instructions, 24000) &&
  Number.isInteger(Number(r.servings)) &&
  +r.servings > 0 &&
  +r.servings <= 100;
const chunks = <T,>(a: T[], n: number) =>
  Array.from({ length: Math.ceil(a.length / n) }, (_, i) =>
    a.slice(i * n, (i + 1) * n),
  );
const diets = ["Alles erlaubt", "Vegetarisch", "Vegan", "Pescetarisch"];
const goals = [
  "Proteinreich",
  "Low Carb (kohlenhydratbewusst)",
  "Viel Gemüse",
  "Abwechslungsreich",
  "Günstig",
];
type Slot = {
  key: string;
  date: string;
  slot: number;
  meal: string;
  before: any;
};
type Entry = {
  target: Slot;
  recipe: any;
  source: "local" | "import" | "web";
  warning?: string;
};

export function planTargets(
  dates: string[],
  scope: string,
  replace: boolean,
  existing: any[],
): Slot[] {
  const selected = scope === "lunch" ? [0] : scope === "dinner" ? [1] : [0, 1];
  return dates.flatMap((date) =>
    selected.flatMap((slot) => {
      const key = date + "-" + slot,
        before = existing.find((m) => m.id === key) || null;
      return before && (before.cooked || !replace)
        ? []
        : [{ key, date, slot, meal: meals[slot], before }];
    }),
  );
}
function snapshot(r: any) {
  return {
    id: r.id,
    name: clean(r.name),
    ingredients: clean(r.ingredients, 1400),
    category: clean(r.category, 100),
    minutes: Number(r.minutes) || null,
    servings: Number(r.servings),
    fav: !!r.fav,
  };
}
function sourceRecipe(r: any, url: string, sourceNote: string) {
  return {
    type: "recipe",
    id: crypto.randomUUID(),
    name: clean(r.name),
    ingredients: clean(r.ingredients, 16000),
    instructions: clean(r.instructions, 24000),
    servings: Number(r.servings),
    minutes: Number(r.minutes) || 0,
    category: clean(r.category, 100),
    image: safeUrl(r.image),
    url: safeUrl(url),
    sourceNote,
  };
}
function Choice({
  value,
  active,
  onClick,
}: {
  value: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={"wp-choice " + (active ? "selected" : "")}
      aria-pressed={active}
      onClick={onClick}
    >
      {active && <Check size={16} />}
      {value}
    </button>
  );
}
export function WeekPlanner({
  dates,
  recipes,
  stock,
  existing,
  onApply,
  close,
}: {
  dates: string[];
  recipes: any[];
  stock: any[];
  existing: any[];
  onApply: (rows: any[]) => boolean;
  close: () => void;
}) {
  const [step, setStep] = useState(0),
    [diet, setDiet] = useState(diets[0]),
    [focus, setFocus] = useState<string[]>([]),
    [scope, setScope] = useState("both"),
    [selectedDays, setSelectedDays] = useState<string[]>(() => [...dates]),
    [persons, setPersons] = useState(2),
    [maxMinutes, setMaxMinutes] = useState(0),
    [avoid, setAvoid] = useState(""),
    [wishes, setWishes] = useState(""),
    [pantry, setPantry] = useState(true),
    [replace, setReplace] = useState(false),
    [targets, setTargets] = useState<Slot[]>([]),
    [draft, setDraft] = useState<Entry[]>([]),
    [running, setRunning] = useState(false),
    [progress, setProgress] = useState(""),
    [error, setError] = useState(""),
    [localDone, setLocalDone] = useState(false),
    [reviewed, setReviewed] = useState(false);
  const alive = useRef(true),
    stop = useRef(false),
    lock = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stop.current = true;
    };
  }, []);
  const selectedDates = dates.filter((d) => selectedDays.includes(d)),
    available = planTargets(selectedDates, scope, replace, existing),
    preferences = {
      diet,
      focus,
      persons,
      maxMinutes: maxMinutes || null,
      avoid: avoid.trim(),
      wishes: wishes.trim(),
      pantry,
    };
  const relevantStock = pantry
    ? stock
        .filter(
          (x) => !x.date || x.date >= new Date().toLocaleDateString("sv-SE"),
        )
        .slice(0, 100)
        .map((x) => ({
          name: clean(x.name, 100),
          qty: x.qty,
          unit: x.unit,
          date: x.date,
        }))
    : [];
  const ready = (recipe: any) =>
    validRecipe(recipe) &&
    (!maxMinutes || (+recipe.minutes > 0 && +recipe.minutes <= maxMinutes));
  const slotData = (t: Slot) => ({ key: t.key, date: t.date, meal: t.meal });
  const existingNames = existing
    .filter(
      (m) => dates.includes(m.date) && !targets.some((t) => t.key === m.id),
    )
    .map((m) => ({
      name: m.name,
      url: recipes.find((r) => r.id === m.recipe)?.url,
    }));
  async function fill(wanted: Slot[], previous: Entry[], skipLocal: boolean) {
    if (lock.current || !wanted.length) return;
    if (!navigator.onLine) {
      setError("Für die KI-Planung ist eine Internetverbindung erforderlich.");
      return;
    }
    lock.current = true;
    stop.current = false;
    setRunning(true);
    setError("");
    setReviewed(false);
    let found = [...previous];
    const pending = () =>
      wanted.filter((t) => !found.some((e) => e.target.key === t.key));
    const excluded = () =>
      [
        ...existingNames,
        ...found.map((e) => ({ name: e.recipe.name, url: e.recipe.url })),
      ].map((x) => ({ name: clean(x.name), url: safeUrl(x.url) }));
    const duplicate = (r: any) =>
      excluded().some(
        (x) =>
          norm(x.name) === norm(r.name) || (x.url && x.url === safeUrl(r.url)),
      );
    const keep = (entry: Entry) => {
      found.push(entry);
      if (alive.current) setDraft([...found]);
    };
    const current = () => alive.current && !stop.current;
    try {
      if (!skipLocal) {
        const local = recipes.filter((r) => ready(r) && !duplicate(r));
        for (const group of chunks(local, 50)) {
          if (!current() || !pending().length) break;
          setProgress(
            "Passende Rezepte aus eurer Sammlung werden ausgewählt …",
          );
          const answer = await api("week_select", {
            slots: pending().map(slotData),
            preferences,
            stock: relevantStock,
            exclude: excluded(),
            recipes: group.map(snapshot),
          });
          if (!current()) return;
          for (const p of Array.isArray(answer.items) ? answer.items : []) {
            const target = pending().find((t) => t.key === p.slot),
              r = group.find((r) => r.id === p.recipeId);
            if (target && r && !duplicate(r))
              keep({ target, recipe: r, source: "local" });
          }
        }
        if (!current()) return;
        setLocalDone(true);
      }
      // Small requests; no all-or-nothing response. Failed or missing slots remain retryable.
      const groups = chunks(pending(), 3);
      let extra = 0;
      for (let index = 0; index < groups.length; index++) {
        const group = groups[index].filter((t) =>
          pending().some((p) => p.key === t.key),
        );
        if (!group.length) continue;
        if (!current()) return;
        setProgress(
          `Websuche für ${group.length} weitere Mahlzeit${group.length === 1 ? "" : "en"} …`,
        );
        const answer = await api("week_web", {
          slots: group.map(slotData),
          preferences,
          stock: relevantStock,
          exclude: excluded(),
        });
        if (!current()) return;
        const candidates = Array.isArray(answer.items) ? answer.items : [];
        // Each page import is its own short, authenticated Netlify invocation.
        const checked = await Promise.all(
          candidates
            .filter(
              (v) => group.some((t) => t.key === v.slot) && safeUrl(v.url),
            )
            .map(async (v) => {
              try {
                const actual = await api("import", v.url);
                if (validRecipe(actual)) return { v, actual };
              } catch {
                /* a blocked/unsupported page can still have a source-grounded suggestion */
              }
              return { v, actual: null };
            }),
        );
        if (!current()) return;
        for (const { v, actual } of checked) {
          const target = pending().find((t) => t.key === v.slot);
          if (!target) continue;
          const homeRecipe = recipes.find(
            (r) => safeUrl(r.url) && safeUrl(r.url) === safeUrl(v.url),
          );
          if (homeRecipe) {
            if (ready(homeRecipe) && !duplicate(homeRecipe))
              keep({ target, recipe: homeRecipe, source: "local" });
            continue;
          }
          const imported = actual && ready(actual) ? actual : null,
            fallback = ready(v) ? v : null;
          const raw = imported || fallback;
          if (!raw || duplicate({ ...raw, url: v.url })) continue;
          const source = imported ? "import" : "web";
          const recipe = sourceRecipe(
            raw,
            imported?.url || v.url,
            imported
              ? "Online-Rezeptimport – Mengen und Quelle vor dem Kochen prüfen."
              : "KI-Webvorschlag – Angaben mit der verlinkten Originalquelle abgleichen.",
          );
          // If both provide ingredient lists, select the source import; external formats can require correction.
          const ambiguous = recipe.ingredients
            .split("\n")
            .some(
              (line) =>
                line.trim() &&
                (!/^\s*\d+(?:[.,]\d+)?\s+\S/.test(line) ||
                  ingredient(line).qty <= 0),
            );
          keep({
            target,
            recipe,
            source,
            warning:
              source === "web"
                ? "KI-Webvorschlag: Website konnte nicht direkt importiert werden. Bitte Zutaten und Portionen mit Original abgleichen."
                : ambiguous
                  ? "Zutatenformat und Mengen bitte prüfen."
                  : undefined,
          });
        }
        // Retry at most two short batches automatically if sources were incomplete.
        if (
          index === groups.length - 1 &&
          pending().length &&
          extra < 2 &&
          current()
        ) {
          groups.push(pending().slice(0, Math.min(3, pending().length)));
          extra++;
        }
      }
      if (current() && pending().length)
        setError(
          `${pending().length} Mahlzeit${pending().length === 1 ? "" : "en"} noch offen. Du kannst gezielt weitersuchen oder bereits gefundene Vorschläge übernehmen.`,
        );
    } catch (e) {
      if (current())
        setError(
          (e instanceof Error
            ? e.message
            : "Die Planung konnte nicht abgeschlossen werden.") +
            " Bereits gefundene Vorschläge bleiben erhalten.",
        );
    } finally {
      lock.current = false;
      if (alive.current) {
        setRunning(false);
        setProgress("");
      }
    }
  }
  function begin() {
    const snapshot = available;
    setTargets(snapshot);
    setDraft([]);
    setLocalDone(false);
    setStep(3);
    void fill(snapshot, [], false);
  }
  function save() {
    if (!draft.length || running || !reviewed) return;
    // Do not silently overwrite an entry added or cooked by the second household member in the meantime.
    if (
      draft.some(
        (e) =>
          JSON.stringify(
            existing.find((m) => m.id === e.target.key) || null,
          ) !== JSON.stringify(e.target.before),
      )
    ) {
      setError(
        "Der Essensplan wurde zwischenzeitlich geändert. Bitte Planung neu starten, damit keine Änderung verloren geht.",
      );
      return;
    }
    if (
      draft.some(
        (e) =>
          e.source === "local" &&
          !recipes.some((r) => r.id === e.recipe.id && validRecipe(r)),
      )
    ) {
      setError(
        "Ein vorhandenes Rezept wurde inzwischen geändert oder gelöscht. Bitte neu planen.",
      );
      return;
    }
    const rows: any[] = [];
    for (const e of draft) {
      if (e.source !== "local") rows.push(e.recipe);
      const r =
        e.source === "local"
          ? recipes.find((r) => r.id === e.recipe.id)
          : e.recipe;
      rows.push({
        type: "meal",
        id: e.target.key,
        date: e.target.date,
        slot: e.target.slot,
        name: r.name,
        recipe: r.id,
        servings: persons,
      });
    }
    if (onApply(rows)) close();
  }
  if (step === 3) {
    const missing = targets.length - draft.length;
    return (
      <div className="wp">
        <div className="wp-result-head">
          <div>
            <small>
              {label(dates[0])} – {label(dates[6])} · {selectedDates.length}{" "}
              ausgewählte {selectedDates.length === 1 ? "Tag" : "Tage"}
            </small>
            <h2>
              {draft.length} von {targets.length} Mahlzeiten
            </h2>
            <p>
              {draft.filter((e) => e.source === "local").length} aus euren
              Rezepten · {draft.filter((e) => e.source !== "local").length} aus
              dem Web
            </p>
          </div>
          <Sparkles />
        </div>
        <progress max={targets.length || 1} value={draft.length} />
        {running && (
          <div className="wp-status" role="status">
            {progress || "Planung läuft …"}
            <small>
              Bitte geöffnet lassen. Einzelne Webanfragen können etwas dauern.
            </small>
            <button
              onClick={() => {
                stop.current = true;
                setProgress("Stoppt nach der laufenden Anfrage …");
              }}
            >
              Suche stoppen
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        {targets.map((t) => {
          const e = draft.find((e) => e.target.key === t.key);
          return (
            <div className="wp-meal" key={t.key}>
              <small>
                {label(t.date)} · {t.meal}
              </small>
              {e ? (
                <>
                  <b>{e.recipe.name}</b>
                  <div className="flex">
                    <span className="wp-tag">
                      {e.source === "local" ? (
                        <BookOpen size={13} />
                      ) : (
                        <Search size={13} />
                      )}{" "}
                      {e.source === "local"
                        ? "Eure Rezepte"
                        : e.source === "import"
                          ? "Webimport"
                          : "KI-Webvorschlag"}
                    </span>
                    {!!e.recipe.minutes && (
                      <small>{e.recipe.minutes} Min.</small>
                    )}
                    <small>{persons} Portionen</small>
                  </div>
                  {safeUrl(e.recipe.url) && (
                    <a
                      href={safeUrl(e.recipe.url)}
                      target="_blank"
                      rel="noreferrer"
                      className="wp-link"
                    >
                      Originalrezept <ExternalLink size={13} />
                    </a>
                  )}
                  {e.warning && (
                    <small className="wp-warning">{e.warning}</small>
                  )}
                  <details>
                    <summary>Zutaten und Zubereitung prüfen</summary>
                    <small>
                      Rezeptangaben für {e.recipe.servings} Portionen
                    </small>
                    <pre>{e.recipe.ingredients}</pre>
                    <pre>{e.recipe.instructions}</pre>
                  </details>
                  <button
                    className="plain danger"
                    disabled={running}
                    onClick={() => {
                      setDraft((old) =>
                        old.filter((x) => x.target.key !== t.key),
                      );
                      setReviewed(false);
                    }}
                  >
                    Vorschlag entfernen
                  </button>
                </>
              ) : (
                <p>
                  {running ? "Noch in Planung …" : "Noch kein Rezept gefunden"}
                </p>
              )}
            </div>
          );
        })}
        {!running && missing > 0 && (
          <button
            className="primary"
            onClick={() => void fill(targets, draft, localDone)}
          >
            <RefreshCw /> Fehlende {missing} Mahlzeiten suchen
          </button>
        )}
        {!running && draft.length > 0 && (
          <>
            <label className="wp-check">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(e) => setReviewed(e.target.checked)}
              />{" "}
              Ich habe Rezepte, Zutaten, Allergene, Portionen sowie die
              gewünschten Vorgaben geprüft.
            </label>
            <button className="primary" disabled={!reviewed} onClick={save}>
              <Check />
              {missing
                ? `${draft.length} gefundene Mahlzeiten übernehmen (Rest offen)`
                : `Alle ${draft.length} Mahlzeiten übernehmen`}
            </button>
          </>
        )}
        {!running && (
          <button
            onClick={() => {
              setStep(0);
              setDraft([]);
              setError("");
            }}
          >
            <ChevronLeft /> Neu planen
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="wp">
      <div className="wp-step">
        <small>Schritt {step + 1} von 3</small>
        <div className="wp-bars" aria-hidden="true">
          {[0, 1, 2].map((n) => (
            <span className={step >= n ? "on" : ""} key={n} />
          ))}
        </div>
      </div>
      {step === 0 && (
        <>
          <h2>Was möchtet ihr essen?</h2>
          <p>Wählt eine Ernährungsform und beliebig viele Vorlieben.</p>
          <h3>Ernährungsform</h3>
          <div className="wp-options">
            {diets.map((v) => (
              <Choice
                key={v}
                value={v}
                active={diet === v}
                onClick={() => setDiet(v)}
              />
            ))}
          </div>
          <h3>Was ist euch wichtig?</h3>
          <div className="wp-options">
            {goals.map((v) => (
              <Choice
                key={v}
                value={v}
                active={focus.includes(v)}
                onClick={() =>
                  setFocus((old) =>
                    old.includes(v) ? old.filter((x) => x !== v) : [...old, v],
                  )
                }
              />
            ))}
          </div>
          <label>
            Besondere Wünsche (optional)
            <textarea
              value={wishes}
              maxLength={700}
              onChange={(e) => setWishes(e.target.value)}
              placeholder="z. B. italienisch, gerne Lachs, verschiedene Küchen"
            />
          </label>
          <label>
            Unverträglichkeiten oder Zutaten vermeiden (optional)
            <textarea
              value={avoid}
              maxLength={400}
              onChange={(e) => setAvoid(e.target.value)}
              placeholder="z. B. Erdnüsse, Pilze"
            />
          </label>
        </>
      )}
      {step === 1 && (
        <>
          <h2>Wann und für wie viele?</h2>
          <p>
            {label(dates[0])} bis {label(dates[6])}
          </p>
          <div className="wp-days-section">
            <div className="between">
              <h3>Welche Tage sollen geplant werden?</h3>
              <small aria-live="polite">
                {selectedDates.length} von {dates.length}
              </small>
            </div>
            <div
              className="wp-day-presets flex"
              aria-label="Schnellauswahl Tage"
            >
              <button type="button" onClick={() => setSelectedDays([...dates])}>
                Alle Tage
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedDays(
                    dates.filter((d) => {
                      const day = new Date(d + "T12:00").getDay();
                      return day >= 1 && day <= 5;
                    }),
                  )
                }
              >
                Mo–Fr
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedDays(
                    dates.filter((d) => {
                      const day = new Date(d + "T12:00").getDay();
                      return day === 0 || day === 6;
                    }),
                  )
                }
              >
                Wochenende
              </button>
              <button type="button" onClick={() => setSelectedDays([])}>
                Keine Tage
              </button>
            </div>
            <div
              className="wp-day-grid"
              role="group"
              aria-label="Planungstage auswählen"
            >
              {dates.map((d) => {
                const active = selectedDays.includes(d),
                  dt = new Date(d + "T12:00");
                return (
                  <button
                    type="button"
                    key={d}
                    aria-label={label(d)}
                    aria-pressed={active}
                    className={"wp-day " + (active ? "selected" : "")}
                    onClick={() =>
                      setSelectedDays((old) =>
                        old.includes(d)
                          ? old.filter((x) => x !== d)
                          : [...old, d],
                      )
                    }
                  >
                    <span>
                      {dt
                        .toLocaleDateString("de-DE", { weekday: "short" })
                        .replace(/\.$/, "")}
                    </span>
                    <b>
                      {dt.toLocaleDateString("de-DE", {
                        day: "2-digit",
                        month: "2-digit",
                      })}
                    </b>
                    <span className="wp-day-mark" aria-hidden="true">
                      {active && <Check size={14} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <p>Nicht ausgewählte Tage bleiben unverändert.</p>
            {!selectedDates.length && (
              <p className="notice" role="status">
                Bitte mindestens einen Tag auswählen.
              </p>
            )}
          </div>
          <h3>Mahlzeiten an den ausgewählten Tagen</h3>
          <div className="wp-options">
            {[
              ["lunch", "Nur Mittagessen"],
              ["dinner", "Nur Abendessen"],
              ["both", "Mittag- und Abendessen"],
            ].map(([key, v]) => (
              <Choice
                key={key}
                value={v}
                active={scope === key}
                onClick={() => setScope(key)}
              />
            ))}
          </div>
          <label>
            Portionen pro Mahlzeit{" "}
            <select
              value={persons}
              onChange={(e) => setPersons(+e.target.value)}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1} {i === 0 ? "Portion" : "Portionen"}
                </option>
              ))}
            </select>
          </label>
          <h3>Maximale Gesamtzeit</h3>
          <div className="wp-options">
            {[0, 15, 30, 45, 60, 90].map((v) => (
              <Choice
                key={v}
                value={v ? `${v} Min.` : "Egal"}
                active={maxMinutes === v}
                onClick={() => setMaxMinutes(v)}
              />
            ))}
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <h2>So soll geplant werden</h2>
          <label className="wp-check">
            <input
              type="checkbox"
              checked={pantry}
              onChange={(e) => setPantry(e.target.checked)}
            />
            Vorhandene Lebensmittel bevorzugen (nicht abgelaufene Vorräte)
          </label>
          <label className="wp-check">
            <input
              type="checkbox"
              checked={replace}
              onChange={(e) => setReplace(e.target.checked)}
            />{" "}
            Bereits geplante, noch nicht gekochte Mahlzeiten ersetzen
          </label>
          <div className="wp-result-head">
            <div>
              <h3>{available.length} Mahlzeiten werden geplant</h3>
              <p>
                {selectedDates.length}{" "}
                {selectedDates.length === 1
                  ? "ausgewählter Tag"
                  : "ausgewählte Tage"}
                :{" "}
                {selectedDates
                  .map((d) =>
                    new Date(d + "T12:00").toLocaleDateString("de-DE", {
                      weekday: "short",
                    }),
                  )
                  .join(", ")}
              </p>
              <p>
                {diet}
                {focus.length ? " · " + focus.join(" · ") : ""} · {persons}{" "}
                Portionen ·{" "}
                {maxMinutes ? `bis ${maxMinutes} Min.` : "Zeit egal"}
              </p>
              <p>
                Vorhandene geeignete Rezepte zuerst. Nur offene Plätze mit
                Web-Rezepten ergänzen.
              </p>
            </div>
            <BookOpen />
          </div>
          <p>
            Die KI erhält deine Auswahl, Rezeptnamen und Zutaten sowie auf
            Wunsch die Vorräte. Die Websuche kann zusätzliche API-Kosten
            verursachen. Vorschläge vor der Verwendung kontrollieren. Gekochte
            und nicht ausgewählte Mahlzeiten bleiben unverändert.
          </p>
          {!available.length && (
            <p className="notice">
              Alle ausgewählten Mahlzeiten sind bereits belegt oder gekocht.
              Wähle eine andere Woche oder erlaube das Ersetzen.
            </p>
          )}
        </>
      )}
      <div className="between wp-nav">
        {step > 0 ? (
          <button onClick={() => setStep(step - 1)}>
            <ChevronLeft /> Zurück
          </button>
        ) : (
          <span />
        )}
        {step < 2 ? (
          <button
            className="primary"
            disabled={step === 1 && !selectedDates.length}
            onClick={() => setStep(step + 1)}
          >
            Weiter <ArrowRight />
          </button>
        ) : (
          <button
            className="primary"
            disabled={!available.length}
            onClick={begin}
          >
            <Sparkles /> Plan erstellen
          </button>
        )}
      </div>
    </div>
  );
}
