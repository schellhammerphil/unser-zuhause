import { createClient } from "@supabase/supabase-js";
import { openDB } from "idb";
import { merge } from "./core";
const env = import.meta.env;
export const client =
  env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY
    ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY)
    : null;
const db = openDB("zuhause", 1, {
  upgrade(db) {
    db.createObjectStore("house");
  },
});
export async function api(action, input?, image?) {
  if (!client)
    throw Error("Für diesen Dienst bitte Supabase und Netlify einrichten.");
  const token = (await client.auth.getSession()).data.session?.access_token;
  let r = await fetch("/.netlify/functions/house", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action, input, image }),
  });
  let j = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(
      j.error || "Server nicht erreichbar. Anmeldung und Deployment prüfen.",
    );
  return j;
}
export async function push(enable) {
  if (
    !("serviceWorker" in navigator && "PushManager" in window) ||
    !env.VITE_VAPID_PUBLIC
  )
    throw Error("Homescreen-Installation und VAPID-Schlüssel prüfen.");
  if (enable && (await Notification.requestPermission()) !== "granted")
    throw Error("Mitteilungen sind nicht erlaubt.");
  let m = (await navigator.serviceWorker.ready).pushManager,
    s = await m.getSubscription();
  if (enable)
    await api(
      "subscribe",
      s ||
        (await m.subscribe({
          userVisibleOnly: true,
          applicationServerKey: Uint8Array.from(
            atob(env.VITE_VAPID_PUBLIC.replace(/-/g, "+").replace(/_/g, "/")),
            (c) => c.charCodeAt(0),
          ),
        })),
    );
  else if (s) {
    await api("unsubscribe", s);
    await s.unsubscribe();
  }
}
export async function connect(on) {
  const storage = await db;
  let session = client && (await client.auth.getSession()).data.session;
  if (client && !session) {
    on(null);
    return;
  }

  let id = session?.user.id || "local",
    state = (await storage.get("house", id)) || {
      base: {},
      data: {},
      person: client ? "" : "Philipp",
      pending: false,
    };
  if (client && navigator.onLine) {
    const { data, error } = await client.from("members").select().maybeSingle();
    if (!error && !data)
      throw Error("Für dieses Konto fehlt der Eintrag in members.");
    if (data) state.person = data.person;
  }
  if (!client) state.person = "Philipp";
  if (!state.person)
    throw Error("Für die erste Anmeldung ist eine Verbindung erforderlich.");
  if (navigator.locks) {
    let locked = await new Promise<boolean>((resolve, reject) => {
      navigator.locks
        .request("uz-" + id, { ifAvailable: true }, (lock) => {
          resolve(!!lock);
          if (lock) return new Promise<void>(() => {});
        })
        .catch(reject);
    });
    if (!locked)
      throw Error(
        "Die App ist bereits in einem anderen Tab geöffnet. Bitte schließen und neu laden.",
      );
  }
  let status = "Verbinde …",
    busy = false,
    again = false,
    blocked = false;
  client?.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" || (session && session.user.id !== id)) {
      blocked = true;
      on(null);
    }
  });
  function notify() {
    if (!blocked) on({ ...state, status, change, sync, logout });
  }
  async function save() {
    try {
      await storage.put("house", state, id);
      notify();
      return true;
    } catch {
      status = "Speicher voll – bitte Daten exportieren";
      notify();
      return false;
    }
  }
  function change(...ops) {
    const data = { ...state.data };
    for (let x of ops) {
      if (typeof x === "string") delete data[x];
      else data[x.id] = x;
    }
    if (new Blob([JSON.stringify(data)]).size > 3400000) {
      alert(
        "Speichergrenze erreicht. Vor dem Speichern eigene Rezeptbilder entfernen.",
      );
      return false;
    }
    state.data = data;
    state.pending = !!client;
    status = client ? "Warte auf Abgleich" : "Auf diesem Gerät";
    notify();
    save().then((ok) => {
      if (ok) sync();
    });
  }
  async function sync() {
    if (!client || blocked) return;
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      if (!navigator.onLine) throw Error();
      const { data: r } = await client
        .from("house")
        .select()
        .single()
        .throwOnError();
      const { out, conflicts } = merge(state.base, state.data, r.data);
      for (let k of conflicts) {
        const desc = (x) =>
          x ? JSON.stringify(x, null, 1).slice(0, 320) : "gelöscht";
        if (
          !confirm(
            "Beide haben denselben Eintrag geändert. Eigene Version behalten? Abbrechen übernimmt die gemeinsame Version.\nIch: " +
              desc(out[k]) +
              "\nGemeinsam: " +
              desc(r.data[k]),
          )
        ) {
          if (r.data[k]) out[k] = r.data[k];
          else delete out[k];
        }
      }
      state.base = r.data;
      state.data = out;
      if (state.pending) {
        if (!(await save())) return;
        let { data } = await client
          .from("house")
          .update({ version: r.version + 1, data: out })
          .eq("version", r.version)
          .eq("id", 1)
          .select("version")
          .maybeSingle()
          .throwOnError();
        if (!data) {
          again = true;
          return;
        }
        state.base = out;
        state.pending = state.data !== out;
      }
      status = state.pending ? "Synchronisiere …" : "Synchronisiert";
      await save();
    } catch (e) {
      status = navigator.onLine ? "Abgleich fehlgeschlagen" : "Offline";
      notify();
    } finally {
      busy = false;
      if (again) {
        again = false;
        setTimeout(sync, 200);
      }
    }
  }
  async function logout() {
    if (state.pending || busy)
      throw Error("Bitte zuerst die Synchronisierung abschließen.");
    blocked = true;
    try {
      if (
        "serviceWorker" in navigator &&
        (await navigator.serviceWorker.getRegistration())?.pushManager &&
        (await (
          await navigator.serviceWorker.ready
        ).pushManager.getSubscription())
      )
        await push(false);
      await client?.auth.signOut({ scope: "local" });
      await storage.delete("house", id);
      location.reload();
    } catch (e) {
      blocked = false;
      throw e;
    }
  }
  status = client ? "Verbinde …" : "Auf diesem Gerät";
  notify();
  if (client) {
    client
      .channel("house")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "house" },
        sync,
      )
      .subscribe((s) => {
        if (s === "SUBSCRIBED") sync();
      });
    setInterval(() => {
      if (!document.hidden) sync();
    }, 60000);
    for (let e of ["online", "offline", "focus"])
      window.addEventListener(e, sync);
    sync();
  }
}
