import {
  db,
  env,
  ai,
  readPage,
  send,
  validPush,
  recipePhotoPages,
  validateWeekInput,
} from "../../server/lib.mjs";
import { validateLeftoversInput } from "../../server/leftovers.mjs";
export default async (req) => {
  const reply = (value, status = 200) =>
    Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
  if (
    req.method !== "POST" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply({}, 405);
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return reply({}, 401);
  try {
    const c = db(),
      {
        data: { user },
      } = await c.auth.getUser(token);
    if (!user) return reply({}, 401);
    const { data: member } = await c
      .from("members")
      .select()
      .eq("id", user.id)
      .maybeSingle();
    if (!member) return reply({}, 403);
    let raw = await req.text();
    if (raw.length > 3800000) return reply({}, 413);
    const { action, input, image } = JSON.parse(raw);
    if (action === "recipe_photo") recipePhotoPages(image);
    if (["week_select", "week_web"].includes(action))
      validateWeekInput(action, input);
    if (action === "leftovers") validateLeftoversInput(input);
    let paid = [
      "photo",
      "receipt",
      "week",
      "week_select",
      "week_web",
      "recipe",
      "search",
      "recipe_photo",
      "leftovers",
    ].includes(action);
    const { data: n, error } = await c.rpc("charge", {
      p: user.id,
      b: new Date().toISOString().slice(0, 10) + (paid ? "ai" : "api"),
    });
    const configured = Number(env.AI_LIMIT ?? 12);
    const limit =
      Number.isSafeInteger(configured) && configured >= 0 ? configured : 12;
    if (error || n > (paid ? limit : 180))
      return reply({ error: "Tageslimit oder Datenbank prüfen" }, 429);
    if (action === "subscribe" || action === "unsubscribe") {
      if (!validPush(input)) throw Error("Push-Dienst nicht unterstützt");
      if (action === "unsubscribe")
        await c
          .from("devices")
          .delete()
          .eq("owner", user.id)
          .eq("endpoint", input.endpoint)
          .throwOnError();
      else {
        await c
          .from("devices")
          .upsert({ endpoint: input.endpoint, sub: input, owner: user.id })
          .throwOnError();
        await send(
          c,
          { sub: input, endpoint: input.endpoint },
          "Erinnerungen sind aktiviert.",
        );
      }
      return reply({ ok: true });
    }
    if (action === "barcode") {
      if (!/^\d{8,14}$/.test(input)) throw Error("Barcode prüfen");
      const r = await fetch(
        "https://world.openfoodfacts.org/api/v2/product/" +
          input +
          ".json?fields=product_name_de,product_name,quantity",
        {
          headers: {
            "User-Agent": "UnserZuhause/1.0 (" + env.VAPID_SUBJECT + ")",
          },
        },
      );
      const p = (await r.json()).product,
        name = p?.product_name_de || p?.product_name;
      if (!name) throw Error("Produkt nicht gefunden. Bitte manuell eingeben.");
      return reply({ name, details: p.quantity });
    }
    if (action === "import") return reply(await readPage(input));
    if (paid) return reply(await ai(action, input, image));
    return reply({}, 400);
  } catch (e) {
    return reply(
      {
        error:
          /^(Adresse|Seite|Produkt|Push|KI-|Plan |Bild |Kein |OPENAI|Barcode)/.test(
            e.message,
          )
            ? e.message
            : "Anfrage fehlgeschlagen. Eingabe und Serverkonfiguration prüfen.",
      },
      422,
    );
  }
};
