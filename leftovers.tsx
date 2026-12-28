import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  Check,
  Sparkles,
  RefreshCw,
  Refrigerator,
  ShoppingBasket,
} from "lucide-react";
import { api } from "./sync";
import { berlinClock, isFoodCandidate, unitList } from "./core";
const kinds = [
  "Egal",
  "Mittagessen",
  "Abendessen",
  "Backen",
  "Süßes / Dessert",
  "Suppe / Eintopf",
];
const diets = ["Alles erlaubt", "Vegetarisch", "Vegan", "Pescetarisch"];
const goals = [
  "Proteinreich",
  "Low Carb (kohlenhydratbewusst)",
  "Viel Gemüse",
  "Einfach & schnell",
];
const amount = (x: any) =>
  `${String(x.qty).replace(".", ",")} ${x.unit} ${x.name}`;
const Choice = ({
  value,
  active,
  click,
}: {
  value: string;
  active: boolean;
  click: () => void;
}) => (
  <button
    type="button"
    className={"wp-choice " + (active ? "selected" : "")}
    aria-pressed={active}
    onClick={click}
  >
    {active && <Check size={16} />}
    {value}
  </button>
);

export function Leftovers({
  stock,
  onDraft,
}: {
  stock: any[];
  onDraft: (r: any) => void;
}) {
  const [step, setStep] = useState(0),
    [kind, K] = useState(kinds[0]),
    [diet, D] = useState(diets[0]),
    [goalsSelected, G] = useState<string[]>([]),
    [wishes, W] = useState(""),
    [avoid, A] = useState(""),
    [persons, P] = useState(2),
    [maxMinutes, M] = useState(30),
    [extras, E] = useState(false),
    [soon, S] = useState(true),
    [priority, Q] = useState<string[]>([]),
    [filter, F] = useState(""),
    [items, I] = useState<any[]>([]),
    [error, ER] = useState(""),
    [running, R] = useState(false);
  const alive = useRef(true),
    lock = useRef(false),
    today = berlinClock().date;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const eligible = stock.filter(
    (x) =>
      x.type === "stock" &&
      typeof x.id === "string" &&
      x.id.length <= 150 &&
      isFoodCandidate(x.name) &&
      Number.isFinite(Number(x.qty)) &&
      +x.qty > 0 &&
      +x.qty <= 1e6 &&
      unitList.includes(x.unit) &&
      (!x.date || x.date >= today),
  );
  // Keep the explicit selections first, even if a very large inventory must be capped.
  const allowed = eligible
    .slice()
    .sort(
      (a, b) =>
        Number(priority.includes(b.id)) - Number(priority.includes(a.id)) ||
        (a.date || "z").localeCompare(b.date || "z"),
    )
    .slice(0, 200);
  const selected = priority.filter((id) => allowed.some((r) => r.id === id));
  const available = allowed.filter((x) =>
    x.name.toLowerCase().includes(filter.toLowerCase()),
  );
  const validResult = (r: any) =>
    r &&
    typeof r.name === "string" &&
    typeof r.ingredients === "string" &&
    r.ingredients.trim() &&
    typeof r.instructions === "string" &&
    Array.isArray(r.used) &&
    Array.isArray(r.missing) &&
    Number(r.servings) === persons;
  async function generate() {
    if (lock.current) return;
    if (!allowed.length) {
      ER(
        "Keine geeigneten Lebensmittel im Vorrat. Bitte zuerst Lebensmittel eintragen.",
      );
      return;
    }
    if (!navigator.onLine) {
      ER("Für die Resteverwertung ist eine Internetverbindung erforderlich.");
      return;
    }
    lock.current = true;
    R(true);
    ER("");
    setStep(2);
    I([]);
    try {
      const answer = await api("leftovers", {
        preferences: {
          kind,
          diet,
          goals: goalsSelected,
          persons,
          maxMinutes: maxMinutes || null,
          extras,
          soon,
          wishes: wishes.trim(),
          avoid: avoid.trim(),
        },
        mustUse: selected,
        stock: allowed.map((x) => ({
          id: x.id,
          name: x.name.trim().slice(0, 100),
          qty: Number(x.qty),
          unit: x.unit,
          date: x.date || null,
        })),
      });
      if (!alive.current) return;
      const ideas = (Array.isArray(answer.items) ? answer.items : []).filter(
        validResult,
      );
      I(ideas);
      if (!ideas.length)
        ER(
          typeof answer.reason === "string" && answer.reason
            ? answer.reason
            : "Keine passende Idee gefunden. Passe die Wünsche oder die Zutaten an.",
        );
    } catch (e) {
      if (alive.current)
        ER(
          e instanceof Error
            ? e.message
            : "Die Resteverwertung war nicht erfolgreich.",
        );
    } finally {
      lock.current = false;
      if (alive.current) R(false);
    }
  }
  if (step === 2)
    return (
      <div className="wp">
        <div className="wp-result-head">
          <div>
            <h2>
              {running
                ? "Wir kombinieren euren Vorrat …"
                : "Kochideen aus eurem Vorrat"}
            </h2>
            <p>
              {persons} Portionen ·{" "}
              {extras
                ? "Bis zu drei fehlende Zutaten erlaubt"
                : "Ohne zusätzliche Lebensmittel"}
            </p>
          </div>
          <Sparkles />
        </div>
        {running && (
          <div className="wp-status" role="status">
            <progress />
            Die KI entwirft Gerichte mit verfügbaren Zutaten und Mengen.
          </div>
        )}
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
        {items.map((r, i) => (
          <div className="wp-meal" key={i}>
            <h3>{r.name}</h3>
            <div className="flex">
              <small>
                {r.minutes} Min. · {r.servings} Portionen
              </small>
              <span className="wp-tag">
                <Refrigerator size={13} /> {r.used.length} Bestandszutaten
              </span>
            </div>
            <h3>Aus eurem Vorrat</h3>
            <ul>
              {r.used.map((x, j) => (
                <li key={j}>{amount(x)}</li>
              ))}
            </ul>
            {!!r.missing.length ? (
              <>
                <h3>
                  <ShoppingBasket size={15} /> Noch benötigt
                </h3>
                <ul>
                  {r.missing.map((x, j) => (
                    <li key={j}>{amount(x)}</li>
                  ))}
                </ul>
              </>
            ) : (
              <small className="wp-tag">
                <Check size={13} /> Keine weiteren Lebensmittel angegeben
              </small>
            )}
            <details>
              <summary>Zubereitung ansehen</summary>
              <pre>{r.instructions}</pre>
            </details>
            <p>
              KI-Idee: Mengen, tatsächliche Verfügbarkeit, Unverträglichkeiten
              und Zubereitung prüfen.
            </p>
            <button
              className="primary"
              disabled={running}
              onClick={() => onDraft(r)}
            >
              <ArrowRight /> Rezept prüfen & übernehmen
            </button>
          </div>
        ))}
        {!running && (
          <div className="flex">
            <button onClick={() => setStep(1)}>
              <ChevronLeft /> Auswahl ändern
            </button>
            <button onClick={() => void generate()}>
              <RefreshCw /> Neue Ideen
            </button>
          </div>
        )}
        <p>
          Es wird nichts automatisch aus dem Vorrat abgezogen oder gespeichert.
          Der Rezeptentwurf kann vor dem Speichern angepasst werden.
        </p>
      </div>
    );
  return (
    <div className="wp">
      <div className="wp-step">
        <small>Schritt {step + 1} von 2</small>
        <div className="wp-bars" aria-hidden="true">
          {[0, 1].map((n) => (
            <span className={step >= n ? "on" : ""} key={n} />
          ))}
        </div>
      </div>
      {step === 0 ? (
        <>
          <h2>Was möchtet ihr zubereiten?</h2>
          <p>
            Die KI entwirft passende Ideen aus eurem Vorrat. Kein vorhandenes
            Rezept ist nötig.
          </p>
          <div className="wp-options">
            {kinds.map((v) => (
              <Choice
                key={v}
                value={v}
                active={kind === v}
                click={() => K(v)}
              />
            ))}
          </div>
          <h3>Ernährungsform</h3>
          <div className="wp-options">
            {diets.map((v) => (
              <Choice
                key={v}
                value={v}
                active={diet === v}
                click={() => D(v)}
              />
            ))}
          </div>
          <h3>Vorlieben</h3>
          <div className="wp-options">
            {goals.map((v) => (
              <Choice
                key={v}
                value={v}
                active={goalsSelected.includes(v)}
                click={() =>
                  G((old) =>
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
              onChange={(e) => W(e.target.value)}
              placeholder="z. B. Pfannengericht, italienisch, etwas mit Tomaten"
            />
          </label>
          <label>
            Unverträglichkeiten oder Zutaten vermeiden (optional)
            <textarea
              value={avoid}
              maxLength={400}
              onChange={(e) => A(e.target.value)}
            />
          </label>
        </>
      ) : (
        <>
          <h2>Welche Zutaten sollen weg?</h2>
          <p>
            Wähle optional bis zu 12 Zutaten, die in jeder Idee vorkommen
            sollen. Ohne Auswahl verwendet die KI passende Zutaten aus dem
            gesamten verfügbaren Vorrat.
          </p>
          <label>
            Vorrat durchsuchen
            <input
              type="search"
              value={filter}
              onChange={(e) => F(e.target.value)}
              placeholder="z. B. Kartoffeln"
            />
          </label>
          <div
            className="wp-left-stock"
            role="group"
            aria-label="Bevorzugte Vorratszutaten"
          >
            {available.map((x) => (
              <label className="wp-check" key={x.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(x.id)}
                  disabled={!selected.includes(x.id) && selected.length >= 12}
                  onChange={(e) =>
                    Q((old) =>
                      e.target.checked
                        ? [...old, x.id]
                        : old.filter((id) => id !== x.id),
                    )
                  }
                />
                <span>
                  <b>{x.name}</b>
                  <small>
                    {x.qty} {x.unit}
                    {x.date
                      ? ` · MHD ${x.date.split("-").reverse().join(".")}`
                      : ""}
                  </small>
                </span>
              </label>
            ))}
          </div>
          <small>
            {selected.length} ausgewählt · {allowed.length} Lebensmittel
            verfügbar
          </small>
          {eligible.length > 200 && (
            <p className="notice">
              Es werden die ersten 200 geeigneten Vorratseinträge
              berücksichtigt.
            </p>
          )}
          {!!stock.length && (
            <p>
              Nicht eindeutig als Lebensmittel erkennbare Haushaltswaren und
              Einträge mit überschrittenem MHD werden nicht automatisch
              verwendet.
            </p>
          )}
          <label>
            Portionen
            <select value={persons} onChange={(e) => P(+e.target.value)}>
              {Array.from({ length: 12 }, (_, i) => (
                <option value={i + 1} key={i + 1}>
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
                click={() => M(v)}
              />
            ))}
          </div>
          <label className="wp-check">
            <input
              type="checkbox"
              checked={soon}
              onChange={(e) => S(e.target.checked)}
            />{" "}
            Bald fällige Lebensmittel bevorzugen
          </label>
          <label className="wp-check">
            <input
              type="checkbox"
              checked={extras}
              onChange={(e) => E(e.target.checked)}
            />{" "}
            Bis zu drei zusätzliche Zutaten erlauben (werden getrennt angezeigt)
          </label>
          <p>
            Nur die verfügbaren Zutaten, Mengen und eure Wünsche werden an
            OpenAI gesendet. Trinkwasser zum Kochen ist erlaubt.
          </p>
          {!allowed.length && (
            <p className="notice">
              Keine geeigneten Lebensmittel vorhanden. Bitte zuerst Vorräte
              eintragen.
            </p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      <div className="between wp-nav">
        {step === 1 ? (
          <button onClick={() => setStep(0)}>
            <ChevronLeft /> Zurück
          </button>
        ) : (
          <span />
        )}
        {step === 0 ? (
          <button className="primary" onClick={() => setStep(1)}>
            Weiter <ArrowRight />
          </button>
        ) : (
          <button
            className="primary"
            disabled={!allowed.length || running}
            onClick={() => void generate()}
          >
            <Sparkles /> Kochideen finden
          </button>
        )}
      </div>
    </div>
  );
}
