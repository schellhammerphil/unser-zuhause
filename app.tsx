import React, { useEffect, useRef, useState as use } from "react";
import { createRoot } from "react-dom/client";
import {
  Menu,
  House,
  Wallet,
  CalendarDays,
  ShoppingBasket,
  Refrigerator,
  BookOpen,
  Brush,
  Settings,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Check,
  Camera,
  ScanBarcode,
  Sparkles,
  Trash2,
  ArrowRight,
  Heart,
  Utensils,
  Cloud,
  RefreshCw,
  Search,
  GripVertical,
  ReceiptText,
  ArrowUpRight,
  Clock,
  ChartPie,
  Pencil,
  Bell,
} from "lucide-react";
import {
  iso,
  plus,
  people,
  transferBought,
  berlinClock,
  taskTime,
  taskIsDue,
  cats,
  money,
  ledger,
  balance,
  departments,
  dept,
  ingredient,
  unitList,
  needs,
  key,
  factor,
  round,
  next,
} from "./core";
import { client, api, connect, push } from "./sync";
import "./styles.css";
import { WeekPlanner } from "./week-plan";
import { Leftovers } from "./leftovers";
const photoUrl = (s) =>
  typeof s === "string" && s.startsWith("data:image/jpeg;base64,")
    ? s
    : safe(s);
const pages = [
    "Übersicht",
    "Finanzen",
    "Essensplan",
    "Einkauf",
    "Vorrat",
    "Rezepte",
    "Aufgaben",
    "Einstellungen",
  ],
  icons = [
    House,
    Wallet,
    CalendarDays,
    ShoppingBasket,
    Refrigerator,
    BookOpen,
    Brush,
    Settings,
  ],
  slots = ["Mittagessen", "Abendessen"],
  repeat = ["Einmal", "Täglich", "Wöchentlich", "Alle 2 Wochen", "Monatlich"];
const id = () => crypto.randomUUID(),
  dateLabel = (s, options: any = { day: "numeric", month: "short" }) =>
    new Date(s + "T12:00").toLocaleDateString("de-DE", options),
  qty = (x) => String(round(x.qty)).replace(".", ",") + " " + x.unit;
const safe = (s) => (typeof s === "string" && /^https:\/\//i.test(s) ? s : "");
const title = {
  expense: "Ausgabe",
  recipe: "Rezept",
  task: "Aufgabe",
  stock: "Vorrat",
  shop: "Einkauf",
  meal: "Mahlzeit",
  transfer: "Ausgleich",
};
function Sheet({ close, children, name, side = false }) {
  let ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={side ? "side" : ""}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <header>
          <h2>{name}</h2>
          <button aria-label="Schließen" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}
function Scanner({ result }) {
  const ref = useRef(null),
    [error, set] = use("");
  useEffect(() => {
    let ctrl,
      cancel = false;
    import("@zxing/browser")
      .then(async ({ BrowserMultiFormatReader }) => {
        if (cancel) return;
        ctrl = await new BrowserMultiFormatReader().decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } } },
          ref.current,
          (r, e, c) => {
            if (!cancel && r && /^\d{8,14}$/.test(r.getText())) {
              c.stop();
              result(r.getText());
            }
          },
        );
        if (cancel) ctrl.stop();
      })
      .catch(() => set("Kamera nicht verfügbar. Bitte Code eingeben."));
    return () => {
      cancel = true;
      ctrl?.stop();
    };
  }, []);
  return (
    <>
      <video muted playsInline ref={ref} />
      <small>{error || "Barcode mittig vor die Kamera halten"}</small>
    </>
  );
}
async function jpg(file, size = 1500) {
  let img = await createImageBitmap(file),
    c = document.createElement("canvas"),
    s = Math.min(1, size / Math.max(img.width, img.height));
  c.width = img.width * s;
  c.height = img.height * s;
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c.toDataURL("image/jpeg", size < 600 ? 0.65 : 0.78);
}
// Resize a recipe page for OCR while keeping enough resolution for small print.
async function recipePage(file: File): Promise<string> {
  let image: CanvasImageSource;
  let width: number, height: number;
  try {
    const bitmap = await createImageBitmap(file);
    image = bitmap;
    width = bitmap.width;
    height = bitmap.height;
  } catch {
    // Safari can decode some Photos formats through an image element.
    const url = URL.createObjectURL(file);
    const img = new Image();
    try {
      img.src = url;
      await img.decode();
      image = img;
      width = img.naturalWidth;
      height = img.naturalHeight;
    } catch {
      throw Error(
        "Dieses Bildformat konnte nicht geöffnet werden. Bitte ein JPEG oder PNG auswählen.",
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const canvas = document.createElement("canvas");
  try {
    for (const [size, quality] of [
      [2200, 0.86],
      [2000, 0.78],
      [1650, 0.72],
      [1350, 0.67],
      [1100, 0.6],
    ]) {
      const scale = Math.min(1, size / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx)
        throw Error("Bildvorbereitung ist auf diesem Gerät nicht möglich.");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.startsWith("data:image/jpeg;base64,") && data.length <= 760000)
        return data;
    }
    throw Error(
      "Das Foto ist zu groß. Bitte näher an die Rezeptseite herangehen oder das Bild zuschneiden.",
    );
  } finally {
    if ("close" in image && typeof image.close === "function") image.close();
    canvas.width = canvas.height = 0;
  }
}

function RecipePhotoImport({ onExtract }) {
  const [images, setImages] = use<{ id: string; data: string }[]>([]);
  const [working, setWorking] = use("");
  const [error, setError] = use("");
  const camera = useRef<HTMLInputElement>(null),
    gallery = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function addPages(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.currentTarget.files || []);
    e.currentTarget.value = "";
    if (!files.length || working) return;
    if (images.length + files.length > 4) {
      setError(
        "Maximal vier Fotos pro Rezept. Bitte weniger Bilder auswählen.",
      );
      return;
    }
    setError("");
    setWorking("Fotos werden vorbereitet …");
    const prepared = [];
    try {
      for (const file of files) {
        try {
          prepared.push({ id: id(), data: await recipePage(file) });
        } catch (e) {
          if (alive.current)
            setError(
              e instanceof Error
                ? e.message
                : "Ein Foto konnte nicht geöffnet werden.",
            );
        }
      }
      if (alive.current) setImages((old) => [...old, ...prepared]);
    } finally {
      if (alive.current) setWorking("");
    }
  }

  function reorder(i: number, step: number) {
    setImages((old) => {
      const next = [...old];
      [next[i], next[i + step]] = [next[i + step], next[i]];
      return next;
    });
  }

  async function recognize() {
    if (!images.length || working) return;
    if (!navigator.onLine) {
      setError(
        "Zum Erkennen der Fotos ist eine Internetverbindung erforderlich.",
      );
      return;
    }
    setError("");
    setWorking("Rezept wird gelesen …");
    try {
      const result = await api(
        "recipe_photo",
        {},
        images.map((p) => p.data),
      );
      if (!result?.recipe || !Array.isArray(result.warnings))
        throw Error(
          "Keine lesbaren Rezeptdaten erhalten. Bitte die Fotos prüfen.",
        );
      if (alive.current) onExtract(result);
    } catch (e) {
      if (alive.current)
        setError(
          e instanceof Error
            ? e.message
            : "Rezept konnte nicht gelesen werden.",
        );
    } finally {
      if (alive.current) setWorking("");
    }
  }

  return (
    <>
      <p>
        Fotografiere Zutaten und Zubereitung für ein Rezept oder wähle bis zu
        vier Seiten aus deiner Mediathek.
      </p>
      <div className="flex">
        <button
          type="button"
          disabled={!!working || images.length >= 4}
          onClick={() => camera.current?.click()}
        >
          <Camera /> Foto aufnehmen
        </button>
        <button
          type="button"
          disabled={!!working || images.length >= 4}
          onClick={() => gallery.current?.click()}
        >
          <Plus /> Fotos auswählen
        </button>
        <input
          ref={camera}
          aria-label="Rezeptkamera"
          hidden
          type="file"
          accept="image/*"
          capture="environment"
          onChange={addPages}
        />
        <input
          ref={gallery}
          aria-label="Rezeptfotos"
          hidden
          type="file"
          accept="image/*"
          multiple
          onChange={addPages}
        />
      </div>
      {images.length > 0 && (
        <div>
          <small>{images.length} von 4 Seiten · Reihenfolge prüfen</small>
          {images.map((p, i) => (
            <div
              key={p.id}
              className="row"
              style={{ alignItems: "center", flexWrap: "wrap" }}
            >
              <img
                src={p.data}
                alt={"Rezeptseite " + (i + 1)}
                style={{
                  width: 76,
                  height: 100,
                  objectFit: "contain",
                  borderRadius: 10,
                  background: "var(--soft)",
                }}
              />
              <div className="grow">
                <b>Seite {i + 1}</b>
                <div className="flex">
                  <button
                    type="button"
                    disabled={!!working || i === 0}
                    onClick={() => reorder(i, -1)}
                    aria-label={"Seite " + (i + 1) + " nach vorne"}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={!!working || i === images.length - 1}
                    onClick={() => reorder(i, 1)}
                    aria-label={"Seite " + (i + 1) + " nach hinten"}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    disabled={!!working}
                    onClick={() =>
                      setImages((old) => old.filter((x) => x.id !== p.id))
                    }
                    aria-label={"Seite " + (i + 1) + " entfernen"}
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <p>
        Mit „Rezept erkennen“ sendest du die ausgewählten Fotos zur Auswertung
        an OpenAI. Die Originalfotos werden nicht in der Haushaltsdatenbank
        gespeichert.
      </p>
      <button
        type="button"
        className="primary"
        disabled={!images.length || !!working}
        onClick={recognize}
      >
        <Sparkles /> {working || "Rezept erkennen"}
      </button>
      {working && <progress aria-label={working} />}
    </>
  );
}
function Login({ error }) {
  const [msg, set] = use(error);
  return (
    <main className="login card">
      <img width="66" src="/192.png" />
      <h1>Unser Zuhause</h1>
      <p>Philipp & Leonie</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          set("Anmeldung läuft …");
          try {
            let r = await client.auth.signInWithPassword({
              email: String(f.get("email")),
              password: String(f.get("pw")),
            });
            if (r.error) throw r.error;
            location.reload();
          } catch {
            set("Zugangsdaten oder Verbindung prüfen.");
          }
        }}
      >
        <label>
          E-Mail
          <input type="email" name="email" required autoComplete="email" />
        </label>
        <label>
          Passwort
          <input
            type="password"
            name="pw"
            required
            autoComplete="current-password"
          />
        </label>
        <button className="primary">Anmelden</button>
      </form>
      {msg}
    </main>
  );
}
function App({ s }) {
  const [page, P] = use(0),
    [m, M] = use<any>(null),
    [q, Q] = use(""),
    [offset, O] = use(0),
    [pick, K] = use<any>(null),
    [busy, B] = use(""),
    [toast, T] = use(""),
    [dark, D] = use(
      localStorage.theme === "dark" ||
        (!localStorage.theme &&
          matchMedia("(prefers-color-scheme: dark)").matches),
    ),
    [month, H] = use(iso().slice(0, 7)),
    [annual, A] = use(false),
    [filter, F] = use("Alle"),
    [clock, tick] = use(0);
  useEffect(() => {
    let t = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    if (toast) {
      let t = setTimeout(() => T(""), 3300);
      return () => clearTimeout(t);
    }
  }, [toast]);
  const today = iso(),
    store = "Vorrat",
    taskClock = berlinClock(),
    start = plus(today, (-(new Date().getDay() + 6) % 7) + offset * 7),
    week = Array.from({ length: 7 }, (_, i) => plus(start, i)),
    person = s.person;
  const data = s.data,
    all: any[] = Object.values(data),
    list = (t) => all.filter((x) => x.type === t),
    prefs = data.settings || {
      id: "settings",
      type: "settings",
      split: 50,
      budgets: {},
      order: departments,
      days: 3,
    };
  const expenses = ledger(all, today),
    bal = balance(expenses),
    rows = expenses.filter(
      (x) => !x.transfer && x.date.startsWith(month.slice(0, annual ? 4 : 7)),
    ),
    sum = (arr) => arr.reduce((v, x) => v + x.amount, 0);
  const stock = list("stock").sort((a, b) =>
      (a.date || "z").localeCompare(b.date || "z"),
    ),
    soon = stock.filter((x) => x.date && x.date <= plus(today, prefs.days)),
    shopping = list("shop"),
    open = shopping.filter((x) => !x.done),
    bought = shopping.filter((x) => x.done),
    tasks = list("task").sort(
      (a, b) =>
        +!!a.done - +!!b.done ||
        a.date.localeCompare(b.date) ||
        taskTime(a).localeCompare(taskTime(b)),
    ),
    due = tasks.filter((x) => !x.done && taskIsDue(x, taskClock)),
    recipes = list("recipe").sort(
      (a, b) =>
        Number(!!b.fav) - Number(!!a.fav) || a.name.localeCompare(b.name),
    ),
    meals = list("meal").filter((x) => week.includes(x.date));
  const current = expenses.filter(
      (x) => !x.transfer && x.date.startsWith(today.slice(0, 7)),
    ),
    budget = prefs.budgets.Gesamt;
  const go = (i) => {
    P(i);
    if (i === 0) O(0);
    Q("");
    M(null);
    K(null);
    H(today.slice(0, 7));
    A(false);
    F("Alle");
    window.scrollTo(0, 0);
  };
  const close = () => M(null),
    change = (...args) => {
      if (s.change(...args) !== false) close();
    },
    save = (x) => change(x);
  const run = async (fn, label = "Einen Moment …") => {
    B(label);
    try {
      await fn();
    } catch (e) {
      alert(e.message);
    } finally {
      B("");
    }
  };
  const edit = (type, extra: any = {}) =>
    M({
      type,
      id: id(),
      name: "",
      ...(["expense", "transfer", "task"].includes(type)
        ? {
            date: today,
            repeat: "Einmal",
            person,
            payer: person,
            cat: cats[0],
            split: prefs.split,
          }
        : {}),
      ...(type === "task" ? { remindAt: "09:00", reminderEnabled: true } : {}),
      ...(["shop", "stock"].includes(type)
        ? { qty: 1, unit: "Stück", store, dept: "" }
        : {}),
      ...(["recipe", "meal"].includes(type) ? { servings: 2 } : {}),
      ...extra,
    });
  const patch = (x) => M({ ...m, ...x }),
    input = (label, k, type = "text", opts: any = {}) => (
      <label>
        {label}
        <input
          type={type}
          required
          {...opts}
          value={m[k] ?? ""}
          onChange={(e) => patch({ [k]: e.target.value })}
        />
      </label>
    );
  const select = (label, k, options) => (
    <label>
      {label}
      <select
        value={m[k] || ""}
        onChange={(e) => patch({ [k]: e.target.value })}
      >
        {options.map((v) => (
          <option key={v} value={v}>
            {v || "Automatisch"}
          </option>
        ))}
      </select>
    </label>
  );
  const area = (label, k, required = false) => (
    <label>
      {label}
      <textarea
        rows={5}
        value={m[k] || ""}
        required={required}
        onChange={(e) => patch({ [k]: e.target.value })}
      />
    </label>
  );
  const add = (t, o = {}) => (
    <button className="primary" onClick={() => edit(t, o)}>
      <Plus />
      {title[t]}
    </button>
  );
  const slider = () => (
    <div className="split">
      <div className="between">
        <b>Philipp · {m.split}%</b>
        <b>Leonie · {100 - m.split}%</b>
      </div>
      <input
        aria-label="Philipps Anteil"
        type="range"
        min="0"
        max="100"
        value={m.split}
        style={{
          background:
            "linear-gradient(to right,#297962 " + m.split + "%,#cd8fa6 0)",
        }}
        onChange={(e) => patch({ split: +e.target.value })}
      />
      {m.type === "expense" && (
        <div className="between">
          <strong>{money(Math.round((+m.value || 0) * m.split))}</strong>
          <strong>
            {money(
              Math.round((+m.value || 0) * 100) -
                Math.round((+m.value || 0) * m.split),
            )}
          </strong>
        </div>
      )}
      <div className="flex">
        {[0, 25, 50, 75, 100].map((n) => (
          <button
            type="button"
            className={m.split === n ? "selected" : ""}
            key={n}
            onClick={() => patch({ split: n })}
          >
            {n}/{100 - n}
          </button>
        ))}
      </div>
    </div>
  );
  const first = useRef<any>(null);
  if (!m) first.current = null;
  if (m && first.current?.id !== m.id)
    first.current = { id: m.id, value: JSON.stringify(data[m.id]) };
  function existingChange(x) {
    return (
      first.current?.id === x.id &&
      first.current.value !== JSON.stringify(data[x.id]) &&
      !confirm(
        "Der Eintrag hat sich inzwischen geändert. Eigene Fassung trotzdem speichern?",
      )
    );
  }
  function submit(e) {
    e.preventDefault();
    let x = { ...m };
    if (existingChange(x)) return;
    if (x.name != null) x.name = x.name.trim();
    if (
      ["stock", "shop", "recipe", "task", "expense"].includes(x.type) &&
      !x.name
    )
      return alert("Bitte einen Namen eingeben.");
    if (x.type === "transfer") {
      x.type = "expense";
      x.transfer = true;
      x.name = "Ausgleich";
      x.split = x.payer === people[0] ? 0 : 100;
    }
    if (x.type === "expense") {
      x.amount = Math.round(+x.value * 100);
      delete x.value;
    }
    if (x.type === "shop" && !x.dept) x.dept = dept(x.name);
    if (x.type === "shop" && !data[x.id]) {
      const found = open.find((y) => key(y) === key(x) && x.dept === y.dept);
      if (found)
        return save({
          ...found,
          qty: round(found.qty + (Number(x.qty) * factor(x)) / factor(found)),
        });
    }
    if (x.type === "meal" && x.recipe && !data[x.recipe])
      return alert("Rezept entfernt. Bitte neu wählen.");
    if (x.type === "meal") {
      x.name = data[x.recipe]?.name || x.name;
      if (!x.name) return alert("Bitte Gericht wählen oder eintragen.");
    }
    if (x.type === "settings") {
      x.days = +x.days;
      x.budgets = Object.fromEntries(
        Object.entries(x.budgets).map(([k, v]) => [k, Math.round(Number(v))]),
      );
    }
    if (x.type === "recipe" && !x.ingredients?.trim())
      return alert("Zutaten fehlen.");
    if (x.type === "recipe") {
      if (
        !Number.isInteger(Number(x.servings)) ||
        Number(x.servings) < 1 ||
        Number(x.servings) > 100
      )
        return alert("Bitte eine gültige Portionenzahl eingeben.");
      for (const k of ["prepMinutes", "cookMinutes"]) {
        if (x[k] === "" || x[k] == null) delete x[k];
        else x[k] = Number(x[k]);
      }
      delete x.scanWarnings;
      delete x.scanDraft;
    }
    for (let k of ["qty", "minutes", "servings"])
      if (x[k] != null) x[k] = +x[k];
    if (x.type === "stock") x.store = "Vorrat";
    if (x.type === "task") {
      x.remindAt = taskTime(x);
      x.reminderEnabled = x.reminderEnabled !== false;
      if (x.date !== data[x.id]?.date) x.anchor = x.date;
    }
    save(x);
  }
  function remove(x) {
    if (x.type === "recipe" && list("meal").some((y) => y.recipe === x.id))
      return alert(
        "Dieses Rezept ist noch eingeplant. Bitte zuerst die Mahlzeiten ändern.",
      );
    if (confirm("Eintrag löschen? Bei Serien betrifft dies alle Termine."))
      save(x.id);
  }
  function complete(x) {
    if (x.type === "task" && !x.done && x.repeat && x.repeat !== "Einmal") {
      change(
        { ...x, done: true },
        { ...x, id: id(), date: next(x.date, x.repeat, x.anchor || x.date) },
      );
      return;
    }
    save({ ...x, done: !x.done });
  }
  const line = (x, sub, check = false, amount = null) => (
    <div className={"row " + (x.done ? "done" : "")} key={x.id + x.date}>
      {check && (
        <button
          aria-label="Abhaken"
          className="circle"
          onClick={() => complete(x)}
        >
          {x.done && <Check />}
        </button>
      )}
      <button
        className="plain grow"
        onClick={() =>
          x.type === "recipe"
            ? M({ ...x, type: "view" })
            : x.type === "expense"
              ? M({
                  ...x.original,
                  type: x.transfer ? "transfer" : "expense",
                  value: x.amount / 100,
                })
              : M(x)
        }
      >
        <b>{x.name}</b>
        <small>{sub}</small>
      </button>
      {amount}
      <button
        aria-label="Bearbeiten"
        className="plain"
        onClick={() =>
          x.type === "expense"
            ? M({
                ...x.original,
                type: x.transfer ? "transfer" : "expense",
                value: x.amount / 100,
              })
            : M(x)
        }
      >
        <Pencil size={16} />
      </button>
    </div>
  );
  const search = (ph = "Suchen") => (
    <label className="finder">
      <Search />
      <input
        placeholder={ph}
        type="search"
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
    </label>
  );
  const match = (x) =>
    [x.name, x.ingredients, x.category, x.sourceNote]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase());
  const empty = (text) => <p className="empty">{text}</p>;
  const fromRecipe = (r, servings) => ({ recipe: r.id, servings });
  function missing(ms) {
    if (!ms.some((x) => x.recipe))
      return alert("Verknüpfe zuerst ein Rezept mit Zutaten.");
    let items = needs(ms, recipes, stock, shopping);
    M({
      type: "review",
      target: "shop",
      items,
      store,
      info: "Vorräte und offene Einkäufe wurden abgezogen. Gleiche Namen und passende Einheiten werden zusammengefasst.",
    });
  }
  function cook(meal) {
    const amounts = needs([meal], recipes),
      ops = [];
    for (let a of amounts) {
      let left = a.qty * factor(a);
      for (let x of stock.filter((y) => key(y) === key(a))) {
        if (left <= 0) break;
        let n = x.qty * factor(x);
        ops.push(
          n <= left ? x.id : { ...x, qty: round((n - left) / factor(x)) },
        );
        left -= n;
      }
    }
    if (
      confirm(
        "Passende Mengen aus den Vorräten abziehen und als gekocht markieren?",
      )
    )
      change(...ops, { ...meal, cooked: true });
  }
  function bulk(items, target, location = store) {
    const pool = [...(target === "shop" ? open : stock.filter((x) => !x.date))],
      ops = new Map();
    for (let item of items) {
      const a = { name: item.name.trim(), qty: +item.qty, unit: item.unit };
      if (!a.name || !(a.qty > 0)) throw Error("Menge oder Name fehlt");
      let x = pool.find((y) => key(y) === key(a));
      if (!x) {
        x = {
          ...a,
          id: id(),
          type: target,
          store: location,
          dept: dept(a.name),
          qty: 0,
        };
        pool.push(x);
      }
      let y = ops.get(x.id) || x;
      ops.set(x.id, {
        ...y,
        ...(target === "stock" ? { store: "Vorrat" } : {}),
        qty: round(y.qty + (a.qty * factor(a)) / factor(y)),
      });
    }
    return [...ops.values()];
  }
  const photo = (action, label) => (
    <label className="button">
      <Camera />
      {label}
      <input
        hidden
        type="file"
        accept="image/*"
        onChange={(e) => {
          let f = e.target.files[0];
          e.target.value = "";
          if (
            f &&
            confirm(
              "Dieses Foto zur Erkennung an OpenAI senden? Bitte persönliche Angaben vorher abdecken.",
            )
          )
            run(async () => {
              const image = await jpg(f),
                r = await api(action, {}, image);
              const items = (r.items || []).map((x) => ({
                name: String(x.name || ""),
                qty: Number(x.qty) || 1,
                unit: unitList.includes(x.unit) ? x.unit : "Stück",
              }));
              M({
                type: "review",
                items,
                image,
                store,
                target: "stock",
                info: "Erkennung prüfen. Mengen sind Schätzungen. Nur neue Bestände übernehmen.",
                receipt:
                  action === "receipt"
                    ? {
                        name: String(r.name || ""),
                        value: Number(r.amount) || "",
                        date: /^\d{4}-\d\d-\d\d$/.test(r.date) ? r.date : today,
                      }
                    : null,
              });
            }, "Foto wird ausgewertet …");
        }}
      />
    </label>
  );
  const adapt = (r) => ({
    type: "recipe",
    id: id(),
    name: String(r.name || ""),
    ingredients: String(r.ingredients || ""),
    instructions: String(r.instructions || ""),
    minutes: Number(r.minutes) || 0,
    servings: Number(r.servings) || 2,
    image: safe(r.image),
    url: safe(r.url),
  });
  function generate(action) {
    run(
      async () => {
        const r = await api(action, {
          wishes: m.wishes,
          stock:
            action === "search"
              ? []
              : stock.map(({ name, qty, unit, date }) => ({
                  name,
                  qty,
                  unit,
                  date,
                })),
          persons: 2,
        });
        if (action === "search") M({ ...m, results: r.items });
        else if (action === "recipe") M(adapt(r.items[0]));
        else M({ type: "preview", items: r.items.map(adapt) });
      },
      action === "week"
        ? "Wochenplan wird erstellt …"
        : "Rezepte werden gesucht …",
    );
  }
  const importLink = (url) =>
    run(
      async () => M(adapt(await api("import", url))),
      "Rezept wird geladen …",
    );
  const barcode = (code) =>
    run(async () => {
      let x = await api("barcode", code);
      edit("stock", {
        name: x.name,
        ...(x.details
          ? ingredient(x.details + " " + x.name).name === x.name
            ? ingredient(x.details + " " + x.name)
            : {}
          : {}),
      });
    });
  function slot(date, slot, extra = {}) {
    let k = date + "-" + slot,
      old = data[k];
    if (pick) {
      if (k === pick.id) return K(null);
      if (
        old &&
        !confirm(pick.copy ? "Mahlzeit ersetzen?" : "Mahlzeiten tauschen?")
      )
        return;
      const { copy, ...x } = pick;
      change(
        { ...x, date, slot, id: k },
        ...(!copy
          ? [old ? { ...old, id: x.id, date: x.date, slot: x.slot } : x.id]
          : []),
      );
      K(null);
    } else edit("meal", { id: k, date, slot, ...old, ...extra });
  }
  const food = (d, i) => {
    let x = data[d + "-" + i];
    return (
      <button
        key={i}
        className={
          "food " +
          (x ? "filled" : "") +
          (pick?.id === x?.id && x ? " selected" : "")
        }
        onClick={() => slot(d, i)}
        draggable={!!x}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", x.id);
          K(x);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (pick) slot(d, i);
        }}
      >
        {x ? (
          <>
            <b>{data[x.recipe]?.name || x.name}</b>
            <small>
              {x.cooked ? "Gekocht" : x.servings + " Portionen"}{" "}
              {x.recipe ? "· Rezept" : ""}
            </small>
          </>
        ) : (
          <>
            <Plus size={16} /> <span>Planen</span>
          </>
        )}
      </button>
    );
  };
  const cards = (k, n, sub) => {
    const Icon = icons[k];
    return (
      <button key={k} className={"tile c" + k} onClick={() => go(k)}>
        <span className="badge">
          <Icon />
        </span>
        <ArrowUpRight />
        <small>{pages[k]}</small>
        <b>{n}</b>
        <small>{sub}</small>
      </button>
    );
  };
  const hero = (total, label) => (
    <article className="hero">
      <small>{label}</small>
      <strong>{money(total)}</strong>
      <div className="between">
        <span>
          {bal === 0
            ? "Alles ausgeglichen"
            : bal > 0
              ? "Leonie an Philipp"
              : "Philipp an Leonie"}
          <small>Offener Ausgleich insgesamt</small>
        </span>
        <b>{money(Math.abs(bal))}</b>
      </div>
    </article>
  );
  const alerts = (
    <>
      {soon.map((x) => line(x, "MHD · " + dateLabel(x.date)))}
      {due.map((x) =>
        line(
          x,
          x.person + " · " + dateLabel(x.date) + " · " + taskTime(x) + " Uhr",
          true,
        ),
      )}
      {Object.entries(prefs.budgets).map(([k, v]) =>
        Number(v) > 0 &&
        sum(current.filter((x) => k === "Gesamt" || x.cat === k)) >= +v ? (
          <p key={k}>{k} · Budget erreicht</p>
        ) : null,
      )}
    </>
  );
  const prefsEdit = () => M({ ...prefs });
  let body;
  switch (page) {
    case 0:
      body = (
        <>
          <div className="dashboard">
            <div
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && go(1)}
              style={{ cursor: "pointer" }}
              onClick={() => go(1)}
            >
              {hero(
                sum(current),
                "Ausgaben im " + dateLabel(today, { month: "long" }),
              )}
            </div>
            <article className="card">
              <div className="between">
                <h2>Heute auf dem Tisch</h2>
                <button
                  onClick={() => {
                    go(2);
                    O(0);
                  }}
                >
                  <ArrowRight />
                </button>
              </div>
              <div className="two">
                {slots.map((a, i) => (
                  <div key={a}>
                    <small>{a}</small>
                    {food(today, i)}
                  </div>
                ))}
              </div>
            </article>
          </div>
          <div className="tiles">
            {cards(3, open.length + " offen", bought.length + " eingekauft")}
            {cards(
              4,
              stock.length + " Produkte",
              soon.length + " MHD-Hinweise",
            )}
            {cards(2, meals.length + " von 14", "Mahlzeiten geplant")}
            {cards(
              6,
              tasks.filter((x) => !x.done).length + " offen",
              due.length + " fällig",
            )}
          </div>
          <div className="dashboard">
            <article className="card">
              <h2>Schnell hinzufügen</h2>
              <div className="flex">
                {add("expense")}
                {add("shop")}
                {photo("photo", "Vorräte scannen")}
                {add("task")}
              </div>
            </article>
            <article className="card">
              <h2>Im Blick behalten</h2>
              {alerts}
              {!soon.length && !due.length && (
                <p>Keine fälligen Aufgaben oder MHD-Hinweise.</p>
              )}
            </article>
          </div>
        </>
      );
      break;
    case 1:
      body = (
        <>
          <div className="flex">
            <input
              type="month"
              value={month}
              onChange={(e) => e.target.value && H(e.target.value)}
            />
            <button onClick={() => A(!annual)}>
              {annual ? "Monat zeigen" : "Jahr zeigen"}
            </button>
            {add("expense")}
            {photo("receipt", "Bon lesen")}
            <button
              onClick={() =>
                edit("transfer", {
                  value: Math.abs(bal) / 100 || "",
                  payer: people[bal > 0 ? 1 : 0],
                })
              }
            >
              Ausgleich buchen
            </button>
          </div>
          <div className="dashboard">
            {hero(
              sum(rows),
              annual
                ? month.slice(0, 4)
                : dateLabel(month + "-01", { month: "long", year: "numeric" }),
            )}
            <article className="card">
              <div className="between">
                <h2>{annual ? "Jahresübersicht" : "Monatsbudgets"}</h2>
                <button aria-label="Budgets bearbeiten" onClick={prefsEdit}>
                  <Settings />
                </button>
              </div>
              {["Gesamt", ...cats].map((c) => {
                let n = sum(rows.filter((x) => c === "Gesamt" || x.cat === c)),
                  limit = prefs.budgets[c] * (annual ? 12 : 1);
                return (
                  <div key={c}>
                    <div className="between">
                      <span>{c}</span>
                      <b>
                        {money(n)}
                        {limit ? " / " + money(limit) : ""}
                      </b>
                    </div>
                    <progress
                      className={n > limit ? "warn" : ""}
                      max={limit || sum(rows) || 1}
                      value={n}
                    />
                  </div>
                );
              })}
              {people.map((p) => (
                <p key={p}>
                  {p} bezahlt · {money(sum(rows.filter((x) => x.payer === p)))}
                </p>
              ))}
            </article>
          </div>
          <article className="card">
            <h2>Buchungen</h2>
            {search()}{" "}
            {expenses
              .filter(
                (x) =>
                  x.date.startsWith(month.slice(0, annual ? 4 : 7)) && match(x),
              )
              .map((x) =>
                line(
                  x,
                  dateLabel(x.date) +
                    " · " +
                    x.payer +
                    " · " +
                    (x.transfer
                      ? "Ausgleich"
                      : x.cat + " · " + x.split + "/" + (100 - x.split)) +
                    (x.repeat !== "Einmal" ? " · Serie" : ""),
                  false,
                  <b>{money(x.amount)}</b>,
                ),
              )}
          </article>
        </>
      );
      break;
    case 2:
      body = (
        <>
          <div className="flex">
            <button aria-label="Vorige Woche" onClick={() => O(offset - 1)}>
              <ChevronLeft />
            </button>
            <b>
              {dateLabel(start)} –{" "}
              {dateLabel(week[6], {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </b>
            <button aria-label="Nächste Woche" onClick={() => O(offset + 1)}>
              <ChevronRight />
            </button>
            <button onClick={() => O(0)}>Heute</button>
            <button className="primary" onClick={() => M({ type: "week" })}>
              <Sparkles />
              KI-Wochenplan
            </button>
            <button onClick={() => missing(meals.filter((x) => !x.cooked))}>
              <ShoppingBasket />
              Wochenbedarf
            </button>
          </div>
          {pick && (
            <button className="primary" onClick={() => K(null)}>
              Ziel für „{pick.name}“ antippen · Abbrechen
            </button>
          )}
          <article className="card plan">
            <div className="day">
              <span />
              {slots.map((x) => (
                <b key={x}>{x}</b>
              ))}
            </div>
            {week.map((d) => (
              <div key={d} className={"day " + (d === today ? "today" : "")}>
                <div>
                  <small>{dateLabel(d, { weekday: "short" })}</small>
                  <strong>{d.slice(-2)}</strong>
                </div>
                {slots.map((a, i) => food(d, i))}
              </div>
            ))}
          </article>
          <p>
            Antippen zum Bearbeiten, Kopieren oder Verschieben. Am Computer
            kannst du Gerichte direkt ziehen.
          </p>
        </>
      );
      break;
    case 3:
      body = (
        <>
          <div className="flex">
            {add("shop")}
            <button onClick={prefsEdit}>Abteilungen sortieren</button>
            {bought.length > 0 && (
              <button
                className="primary"
                onClick={() => {
                  try {
                    const ops = transferBought(
                      data,
                      bought.map((x) => x.id),
                    );
                    if (!ops.length) return;
                    if (s.change(...ops) === false) return;
                    T(
                      `${bought.length} ${bought.length === 1 ? "Einkauf" : "Einkäufe"} in Vorrat übernommen`,
                    );
                    if (confirm("Einkauf zusätzlich als Ausgabe erfassen?"))
                      edit("expense", { name: "Einkauf" });
                  } catch (e) {
                    alert(e.message);
                  }
                }}
              >
                <Check /> Abgehakte leeren & in Vorrat
              </button>
            )}
          </div>
          <article className="card">
            <div className="between">
              <h2>{open.length} noch offen</h2>
              {bought.length} von {shopping.length} gekauft
            </div>
            <progress max={shopping.length || 1} value={bought.length} />
            {search("Einkauf durchsuchen")}
          </article>
          <div className="columns">
            {prefs.order.map((k) => {
              let group = shopping
                .filter((x) => x.dept === k && match(x))
                .sort((a, b) => +!!a.done - +!!b.done);
              return group.length ? (
                <article className="card" key={k}>
                  <h2>{k}</h2>
                  {group.map((x) => line(x, qty(x), true))}
                </article>
              ) : null;
            })}
          </div>
        </>
      );
      break;
    case 4:
      body = (
        <>
          <div className="flex">
            {add("stock")}
            {photo("photo", "Foto erkennen")}
            <button onClick={() => M({ type: "barcode" })}>
              <ScanBarcode />
              Barcode
            </button>
            <button onClick={() => M({ type: "leftovers" })}>
              <Sparkles />
              Resteverwertung
            </button>
          </div>
          <article className="card">
            <div className="between">
              <h2>Alle Lebensmittel & Vorräte</h2>
              <small>{stock.length} Einträge</small>
            </div>
            {search("Vorrat durchsuchen")}
            {stock
              .filter((x) => match(x))
              .map((x) =>
                line(
                  x,
                  qty(x) + (x.date ? " · MHD " + dateLabel(x.date) : ""),
                  false,
                  <>
                    {soon.includes(x) && <Bell color="#c5782c" />}
                    <button
                      aria-label="Nachkaufen"
                      onClick={() =>
                        edit("shop", { name: x.name, qty: x.qty, unit: x.unit })
                      }
                    >
                      <ShoppingBasket />
                    </button>
                  </>,
                ),
              )}
            {!stock.length &&
              empty("Hier sind noch keine Lebensmittel eingetragen.")}
          </article>
        </>
      );
      break;
    case 5:
      body = (
        <>
          <div className="flex">
            <button
              className="primary"
              onClick={() => M({ type: "recipePhoto" })}
            >
              <Camera /> Rezept fotografieren
            </button>
            <button onClick={() => M({ type: "search", wishes: q })}>
              <Search />
              Websuche
            </button>
            <button onClick={() => M({ type: "link" })}>
              Link importieren
            </button>
            <button onClick={() => M({ type: "leftovers" })}>
              <Sparkles />
              Aus Vorräten
            </button>
            {add("recipe")}
          </div>
          {search("Meine Rezepte und Zutaten")}
          <div className="flex">
            {["Alle", "Favoriten", "Bis 30 Min.", "Vorräte reichen"].map(
              (a) => (
                <button
                  className={filter === a ? "selected" : ""}
                  key={a}
                  onClick={() => F(a)}
                >
                  {a}
                </button>
              ),
            )}
          </div>
          <div className="tiles">
            {recipes.filter(match).map((r) => {
              let n = needs([fromRecipe(r, 2)], recipes, stock).length;
              if (
                (filter === "Favoriten" && !r.fav) ||
                (filter === "Bis 30 Min." && (!r.minutes || r.minutes > 30)) ||
                (filter === "Vorräte reichen" && n)
              )
                return null;
              return (
                <article className="card recipe" key={r.id}>
                  {photoUrl(r.image) ? (
                    <img loading="lazy" src={r.image} alt="" />
                  ) : (
                    <Utensils />
                  )}
                  <button
                    className="plain"
                    onClick={() => M({ ...r, type: "view" })}
                  >
                    <h2>{r.name}</h2>
                    <small>
                      {r.category ? r.category + " · " : ""}
                      {r.minutes ? r.minutes + " Min. · " : ""}
                      {n
                        ? n + " Zutaten fehlen für zwei"
                        : "Für zwei vorhanden"}
                    </small>
                  </button>
                  <button
                    aria-label="Favorit"
                    onClick={() => save({ ...r, fav: !r.fav })}
                  >
                    <Heart fill={r.fav ? "currentColor" : "none"} />
                  </button>
                </article>
              );
            })}
          </div>
          {!recipes.length &&
            empty(
              "Fotografiere dein Lieblingsrezept, suche im Web oder lege es manuell an.",
            )}
        </>
      );
      break;
    case 6:
      body = (
        <>
          <div className="flex">
            {add("task")}
            {["Alle", ...people, "Beide"].map((a) => (
              <button
                key={a}
                className={filter === a ? "selected" : ""}
                onClick={() => F(a)}
              >
                {a}
              </button>
            ))}
          </div>
          {["Fällig", "Geplant", "Erledigt"].map((k, i) => (
            <article key={k} className="card">
              <h2>{k}</h2>
              {tasks
                .filter(
                  (x) =>
                    (filter === "Alle" || x.person === filter) &&
                    (x.done ? 2 : taskIsDue(x, taskClock) ? 0 : 1) === i,
                )
                .map((x) =>
                  line(
                    x,
                    x.person +
                      " · " +
                      dateLabel(x.date) +
                      " · " +
                      taskTime(x) +
                      " Uhr · " +
                      (x.repeat || "Einmal") +
                      (x.reminderEnabled === false ? " · Push aus" : ""),
                    !(x.done && x.repeat !== "Einmal"),
                  ),
                )}
            </article>
          ))}
        </>
      );
      break;
    case 7:
      body = (
        <>
          <article className="card">
            <h2>Philipp & Leonie</h2>
            <p>
              {client
                ? "Angemeldet als " + person
                : "Lokaler Einzelbetrieb. Für gemeinsamen Zugriff die Supabase-Variablen setzen."}
            </p>
            <div className="flex">
              <button onClick={prefsEdit}>
                Verteilung, Budgets & Abteilungen
              </button>
              <button onClick={() => D(!dark)}>
                {dark ? "Helle" : "Dunkle"} Darstellung
              </button>
            </div>
          </article>
          <article className="card">
            <h2>Erinnerungen</h2>
            <p>
              Aufgaben zur gewählten Uhrzeit sowie nach 1, 7 und 30 Tagen,
              sofern sie offen sind. Prüfung etwa alle fünf Minuten. Tägliche
              MHD- und Budgethinweise. Push muss auf jedem Gerät aktiviert sein.
            </p>
            <div className="flex">
              {[true, false].map((v) => (
                <button
                  key={String(v)}
                  onClick={() =>
                    run(async () => {
                      await push(v);
                      T("Einstellung gespeichert");
                    })
                  }
                >
                  {v ? "Push aktivieren" : "Push deaktivieren"}
                </button>
              ))}
            </div>
          </article>
          <article className="card">
            <h2>Daten & Synchronisierung</h2>
            <p>
              {s.status} {s.pending ? " · Änderungen ausstehend" : ""}
            </p>
            <div className="flex">
              <button
                onClick={() => {
                  let a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob([JSON.stringify(data, null, 2)]),
                  );
                  a.download = "Zuhause-" + today + ".json";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
                }}
              >
                JSON exportieren
              </button>
              {client && (
                <>
                  <button onClick={s.sync}>Synchronisieren</button>
                  <button onClick={() => run(s.logout)}>Abmelden</button>
                </>
              )}
            </div>
          </article>
          <p>
            Unser Zuhause 1.3 · Produktdaten von{" "}
            <a href="https://world.openfoodfacts.org/">Open Food Facts</a>{" "}
            (ODbL). KI-Funktionen über OpenAI. Bilder und Anfragen werden nur
            nach Auswahl der jeweiligen Funktion gesendet.
          </p>
        </>
      );
  }
  function modal() {
    const t = m.type,
      existing = data[m.id];
    if (t === "menu")
      return (
        <nav>
          {pages.map((n, i) => {
            const Icon = icons[i];
            return (
              <button
                key={n}
                className={page === i ? "selected" : ""}
                onClick={() => go(i)}
              >
                <Icon />
                {n}
              </button>
            );
          })}
          <p>Philipp & Leonie</p>
        </nav>
      );
    if (t === "recipePhoto")
      return (
        <RecipePhotoImport
          onExtract={({ recipe: r, warnings }) => {
            M({
              ...adapt(r),
              servings: r.servings ?? "",
              minutes: r.minutes ?? "",
              prepMinutes: r.prepMinutes ?? "",
              cookMinutes: r.cookMinutes ?? "",
              category: r.category || "",
              nutrition: r.nutrition || "",
              sourceNote: r.sourceNote || "",
              scanWarnings: warnings,
              scanDraft: true,
            });
          }}
        />
      );
    if (t === "barcode")
      return (
        <>
          <Scanner result={barcode} />
          {input("EAN", "code", "tel")}
          <button onClick={() => barcode(m.code)}>Produkt suchen</button>
        </>
      );
    if (t === "link")
      return (
        <>
          {input("Öffentliche Rezeptseite", "url", "url")}
          <button className="primary" onClick={() => importLink(m.url)}>
            Importieren
          </button>
        </>
      );
    if (t === "leftovers")
      return (
        <Leftovers
          stock={stock}
          onDraft={(r) =>
            M({
              ...adapt(r),
              category: r.category || "",
              sourceNote: "KI-Resteverwertung aus Vorrat",
              scanWarnings: r.missing?.length
                ? [
                    "Fehlende Zutaten prüfen: " +
                      r.missing.map((x) => x.name).join(", "),
                  ]
                : [],
              scanDraft: "idea",
            })
          }
        />
      );
    if (t === "week")
      return (
        <WeekPlanner
          dates={week}
          recipes={recipes}
          stock={stock}
          existing={meals}
          close={close}
          onApply={(rows) => s.change(...rows) !== false}
        />
      );
    if (["idea", "search"].includes(t))
      return (
        <>
          {area(
            t === "search"
              ? "Gericht, Zutaten, Ernährungsform und maximale Dauer"
              : "Wünsche, Zeit und Unverträglichkeiten",
            "wishes",
          )}
          <p>
            {t === "search"
              ? "Websuche mit OpenAI. Bitte Quellen und Zutaten prüfen."
              : "OpenAI erhält deine Wünsche und Lebensmittel inklusive MHD. Bitte Vorschläge vor der Verwendung prüfen."}
          </p>
          <button
            className="primary"
            onClick={() => generate(t === "idea" ? "recipe" : t)}
          >
            <Sparkles />
            {t === "search" ? "Im Web suchen" : "Vorschlag erstellen"}
          </button>
          {m.results?.length === 0 &&
            empty("Keine Treffer. Suche anders formulieren.")}
          {m.results
            ?.filter((x) => safe(x.url))
            .map((r, i) => (
              <div className="row" key={i}>
                <a
                  className="grow"
                  target="_blank"
                  rel="noreferrer"
                  href={r.url}
                >
                  {String(r.name)}
                  <small>{String(r.details || r.url)}</small>
                </a>
                <button onClick={() => importLink(r.url)}>Import</button>
              </div>
            ))}
        </>
      );
    if (t === "preview")
      return (
        <>
          <p>
            Beim Übernehmen werden beide Mahlzeiten der angezeigten Woche
            ersetzt. Alle Rezepte werden gespeichert.
          </p>
          {m.items.map((r, i) => (
            <details key={i}>
              <summary>
                {dateLabel(week[i >> 1])} · {slots[i % 2]} · {r.name}
              </summary>
              <pre>{r.ingredients}</pre>
              {r.instructions}
            </details>
          ))}
          <button
            className="primary"
            onClick={() =>
              change(
                ...m.items,
                ...m.items.map((r, i) => ({
                  type: "meal",
                  date: week[i >> 1],
                  slot: i % 2,
                  id: week[i >> 1] + "-" + (i % 2),
                  name: r.name,
                  ...fromRecipe(r, 2),
                })),
              )
            }
          >
            14 Mahlzeiten übernehmen
          </button>
        </>
      );
    if (t === "review") {
      const update = (i, values) =>
        patch({
          items: m.items.map((x, j) => (i === j ? { ...x, ...values } : x)),
        });
      return (
        <>
          {m.image && <img className="preview" src={m.image} />}
          <p>{m.info}</p>
          {!m.items.length && empty("Keine weiteren Produkte.")}
          {m.items.map((a, i) => (
            <div key={i} className="row item">
              <input
                aria-label="Produkt"
                value={a.name}
                onChange={(e) => update(i, { name: e.target.value })}
              />
              <input
                aria-label="Menge"
                type="number"
                step="any"
                value={a.qty}
                onChange={(e) => update(i, { qty: e.target.value })}
              />
              <select
                value={a.unit}
                onChange={(e) => update(i, { unit: e.target.value })}
              >
                {unitList.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
              <button
                aria-label="Auslassen"
                onClick={() =>
                  patch({ items: m.items.filter((_, j) => j !== i) })
                }
              >
                <X />
              </button>
            </div>
          ))}
          <div className="flex">
            {(!!m.items.length || m.receipt) && (
              <button
                className="primary"
                onClick={() => {
                  try {
                    if (s.change(...bulk(m.items, m.target, store)) === false)
                      return;
                    if (m.receipt) edit("expense", m.receipt);
                    else {
                      close();
                      T("Übernommen");
                    }
                  } catch (e) {
                    alert(e.message);
                  }
                }}
              >
                {m.target === "shop" ? "Zum Einkauf" : "Vorräte übernehmen"}
                {m.receipt ? " & Bon prüfen" : ""}
              </button>
            )}
            {m.receipt && (
              <button onClick={() => edit("expense", m.receipt)}>
                Nur Ausgabe prüfen
              </button>
            )}
          </div>
        </>
      );
    }
    if (t === "view" && !existing) return <p>Rezept wurde entfernt.</p>;
    if (t === "view") {
      const original = existing;
      return (
        <>
          {photoUrl(m.image) && <img src={m.image} className="preview" />}
          <h2>{m.name}</h2>
          {(m.category ||
            m.minutes > 0 ||
            m.prepMinutes != null ||
            m.cookMinutes != null) && (
            <small>
              {[
                m.category,
                m.minutes > 0 && m.minutes + " Min. gesamt",
                m.prepMinutes != null && m.prepMinutes + " Min. Vorbereitung",
                m.cookMinutes != null && m.cookMinutes + " Min. Garzeit",
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          )}
          {m.sourceNote && <small>Quelle: {m.sourceNote}</small>}
          {safe(m.url) && (
            <a target="_blank" rel="noreferrer" href={m.url}>
              Originalrezept ↗
            </a>
          )}
          {input("Portionen", "servings", "number", { min: 1, max: 100 })}
          <h3>Zutaten</h3>
          {needs([fromRecipe(original, +m.servings || 1)], recipes).map((x) => (
            <p key={key(x)}>
              {qty(x)} {x.name}
            </p>
          ))}
          <pre>{m.instructions}</pre>
          {m.nutrition && (
            <>
              <h3>Nährwerte (Rezeptangabe)</h3>
              <pre>{m.nutrition}</pre>
            </>
          )}
          <div className="flex">
            <button onClick={() => M(original)}>Bearbeiten</button>
            <button
              onClick={() => missing([fromRecipe(original, +m.servings || 1)])}
            >
              Fehlendes einkaufen
            </button>
            <button
              className="primary"
              onClick={() =>
                M({
                  type: "schedule",
                  date: today,
                  slot: slots[1],
                  recipe: m.id,
                  servings: +m.servings || 1,
                  name: m.name,
                })
              }
            >
              Einplanen
            </button>
          </div>
        </>
      );
    }
    if (t === "schedule")
      return (
        <>
          {input("Tag", "date", "date")}
          {select("Mahlzeit", "slot", slots)}
          <button
            className="primary"
            onClick={() => {
              if (!m.date) return;
              let i = slots.indexOf(m.slot),
                k = m.date + "-" + i;
              if (!data[k] || confirm("Vorhandene Mahlzeit ersetzen?")) {
                save({ ...m, id: k, slot: i, type: "meal" });
                T("Im Plan gespeichert");
              }
            }}
          >
            Speichern
          </button>
        </>
      );
    return (
      <form onSubmit={submit}>
        {t === "recipe" && m.scanDraft && (
          <div className="notice">
            <b>
              {m.scanDraft === "idea"
                ? "KI-Rezeptidee – bitte prüfen"
                : "Rezept erkannt – bitte prüfen"}
            </b>
            <p>
              Kontrolliere Zutaten, Mengen, Portionen und Zubereitung
              {m.scanDraft === "idea"
                ? " mit eurem tatsächlichen Vorrat"
                : " anhand der Vorlage"}
              . Erst beim Speichern wird das Rezept mit Leonie bzw. Philipp
              geteilt.
            </p>
            {!!m.scanWarnings?.length && (
              <ul>
                {m.scanWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {["expense", "stock", "shop", "recipe", "task"].includes(t) &&
          input("Bezeichnung", "name", "text", { maxLength: 180 })}
        {["expense", "transfer", "task", "stock"].includes(t) &&
          input(
            t === "stock"
              ? "MHD (optional)"
              : t === "task"
                ? "Fällig am"
                : "Datum",
            "date",
            "date",
            {
              required: t !== "stock",
              min: "2000-01-01",
              max: ["expense", "transfer"].includes(t) ? today : "2100-12-31",
            },
          )}
        {["expense", "transfer"].includes(t) && (
          <>
            {input("Betrag in Euro", "value", "number", {
              min: 0.01,
              max: 10000000,
              step: 0.01,
            })}
            {select(
              t === "expense" ? "Bezahlt von" : "Überwiesen von",
              "payer",
              people,
            )}
          </>
        )}
        {t === "expense" && (
          <>
            {select("Kategorie", "cat", cats)}
            {slider()}
          </>
        )}
        {t === "task" && (
          <>
            {select("Zuständig", "person", [...people, "Beide"])}
            <label>
              Erinnerungszeit (Europe/Berlin)
              <input
                type="time"
                required
                value={m.remindAt ?? taskTime(m)}
                onChange={(e) => patch({ remindAt: e.target.value })}
              />
            </label>
            <label className="wp-check">
              <input
                type="checkbox"
                checked={m.reminderEnabled !== false}
                onChange={(e) => patch({ reminderEnabled: e.target.checked })}
              />
              Push-Erinnerung für diese Aufgabe
            </label>
            <small>
              Am Fälligkeitstag zur gewählten Uhrzeit, bei offenen Aufgaben
              erneut nach 1, 7 und 30 Tagen. Prüfung etwa alle 5 Minuten.
            </small>
          </>
        )}
        {["task", "expense"].includes(t) &&
          select("Wiederholung", "repeat", repeat)}
        {t === "expense" && existing && (
          <small>
            Änderungen an einer Serie gelten ab ihrem ersten Buchungsdatum.
          </small>
        )}
        {["stock", "shop"].includes(t) && (
          <>
            <div className="two">
              {input("Menge", "qty", "number", { min: 0.001, step: 0.001 })}
              {select("Einheit", "unit", unitList)}
            </div>
            {t === "shop" && select("Abteilung", "dept", ["", ...prefs.order])}
          </>
        )}
        {t === "recipe" && (
          <>
            <div className="two">
              {input("Portionen", "servings", "number", { min: 1, max: 100 })}
              {input("Gesamtzeit in Minuten", "minutes", "number", {
                min: 0,
                required: false,
              })}
            </div>
            {area(
              "Zutaten · eine pro Zeile, z. B. 250 g Reis",
              "ingredients",
              true,
            )}
            {area("Zubereitung", "instructions")}
            {input("Rezeptkategorie (optional)", "category", "text", {
              required: false,
              maxLength: 100,
            })}
            <details open={m.scanDraft || undefined}>
              <summary>Weitere Angaben zum Rezept</summary>
              <div className="two" style={{ margin: "10px 0" }}>
                {input("Vorbereitung (Min.)", "prepMinutes", "number", {
                  min: 0,
                  max: 10080,
                  required: false,
                })}
                {input("Garzeit (Min.)", "cookMinutes", "number", {
                  min: 0,
                  max: 10080,
                  required: false,
                })}
              </div>
              {area("Nährwerte laut Rezept (optional)", "nutrition")}
              {input("Kochbuch / Quelle (optional)", "sourceNote", "text", {
                required: false,
                maxLength: 300,
              })}
            </details>
            {!m.image?.startsWith("data:") &&
              input("Foto-URL (HTTPS)", "image", "url", {
                required: false,
                pattern: "https://.*",
              })}
            {photoUrl(m.image) && (
              <img className="preview" alt="Rezeptbild" src={m.image} />
            )}
            <label className="button">
              <Camera /> Gerichtsfoto hinzufügen
              <input
                hidden
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  if (e.target.files[0]) {
                    const file = e.target.files[0],
                      recipeId = m.id;
                    try {
                      const image = await jpg(file, 380);
                      M((old) =>
                        old?.id === recipeId ? { ...old, image } : old,
                      );
                    } catch {
                      alert(
                        "Gerichtsfoto konnte nicht geöffnet werden. Bitte JPEG oder PNG verwenden.",
                      );
                    }
                  }
                }}
              />
            </label>
            {m.image?.startsWith("data:") && (
              <button type="button" onClick={() => patch({ image: "" })}>
                Foto entfernen
              </button>
            )}
            {input("Quelle", "url", "url", {
              required: false,
              pattern: "https://.*",
            })}
          </>
        )}
        {t === "meal" && (
          <>
            <label>
              Rezept
              <select
                value={m.recipe || ""}
                onChange={(e) =>
                  patch({
                    recipe: e.target.value,
                    name: data[e.target.value]?.name || "",
                    cooked: false,
                  })
                }
              >
                <option value="">Frei eintragen</option>
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            {!m.recipe && input("Gericht", "name")}
            {input("Portionen", "servings", "number", { min: 1, max: 100 })}
            {existing && (
              <div className="flex">
                {[false, true].map((c) => (
                  <button
                    type="button"
                    key={String(c)}
                    onClick={() => {
                      K({ ...existing, copy: c });
                      P(2);
                      close();
                    }}
                  >
                    {c ? "Kopieren" : "Verschieben"}
                  </button>
                ))}
                {existing.recipe && data[existing.recipe] && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        M({
                          ...data[existing.recipe],
                          type: "view",
                          servings: existing.servings,
                        })
                      }
                    >
                      Rezept ansehen
                    </button>
                    <button type="button" onClick={() => missing([existing])}>
                      Zutaten prüfen
                    </button>
                    {!existing.cooked && (
                      <button type="button" onClick={() => cook(existing)}>
                        Gekocht · Vorrat anpassen
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}
        {t === "settings" && (
          <>
            <h3>Standard für neue Ausgaben</h3>
            {slider()}
            <h3>Monatsbudgets in Euro</h3>
            <div className="two">
              {["Gesamt", ...cats].map((c) => (
                <label key={c}>
                  {c}
                  <input
                    type="number"
                    step=".01"
                    min="0"
                    placeholder="Ohne Limit"
                    defaultValue={
                      m.budgets[c] != null ? m.budgets[c] / 100 : ""
                    }
                    onChange={(e) =>
                      patch({
                        budgets: { ...m.budgets, [c]: +e.target.value * 100 },
                      })
                    }
                  />
                </label>
              ))}
            </div>
            {input("MHD-Hinweis · Tage vorher", "days", "number", {
              min: 0,
              max: 90,
            })}
            <h3>Reihenfolge im Supermarkt</h3>
            {m.order.map((n, i) => (
              <div className="between" key={n}>
                {n}
                <button
                  type="button"
                  disabled={!i}
                  onClick={() => {
                    let order = m.order.slice();
                    order.splice(i, 1);
                    order.splice(i - 1, 0, n);
                    patch({ order });
                  }}
                >
                  Nach oben
                </button>
              </div>
            ))}
          </>
        )}
        <div className="between">
          <button className="primary">Speichern</button>
          {existing && t !== "settings" && (
            <button className="danger" type="button" onClick={() => remove(m)}>
              <Trash2 />
              Löschen
            </button>
          )}
        </div>
      </form>
    );
  }
  const labels = {
    menu: "Unser Zuhause",
    settings: "Haushalt",
    view: "Rezept",
    week: "Woche planen",
    idea: "Rezeptidee",
    leftovers: "Resteverwertung",
    link: "Rezept importieren",
    recipePhoto: "Rezept fotografieren",
    search: "Rezeptsuche",
    review: "Produkte prüfen",
    preview: "Vorschlag prüfen",
    checkout: "Einkauf verstauen",
    schedule: "Einplanen",
    barcode: "Barcode lesen",
  };
  return (
    <>
      <header className="top">
        <div className="wrap between">
          <div className="flex">
            <button aria-label="Menü" onClick={() => M({ type: "menu" })}>
              <Menu />
            </button>
            <b>Unser Zuhause</b>
          </div>
          <div className="flex">
            <button className="plain status" onClick={() => go(7)}>
              <Cloud size={17} />
              {s.status}
              {s.pending ? " •" : ""}
            </button>
            <button aria-label="Darstellung" onClick={() => D(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
            <button className="avatar" onClick={() => go(7)}>
              {person[0]}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap" key={page}>
        <small>
          {dateLabel(today, { weekday: "long", day: "numeric", month: "long" })}
        </small>
        <h1>{page ? pages[page] : "Hallo " + person + "!"}</h1>
        {!client && (
          <p className="notice">
            Lokaler Betrieb · Daten bleiben auf diesem Gerät. Online-Dienste
            erfordern die Einrichtung laut README.
          </p>
        )}
        {body}
      </main>
      {m && (
        <Sheet
          key={m.type}
          name={title[m.type] || labels[m.type]}
          side={m.type === "menu"}
          close={close}
        >
          {modal()}
        </Sheet>
      )}
      {busy && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={(e) => e.preventDefault()}
        >
          <section>
            <b>{busy}</b>
            <progress />
          </section>
        </dialog>
      )}
      {toast && <aside>{toast}</aside>}
    </>
  );
}
const root = createRoot(document.getElementById("root"));
root.render(<main>Unser Zuhause lädt …</main>);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js");
connect((s) => root.render(s ? <App s={s} /> : <Login error="" />)).catch((e) =>
  root.render(
    client ? (
      <Login error={e.message} />
    ) : (
      <main>Lokalen Speicher aktivieren. {e.message}</main>
    ),
  ),
);
