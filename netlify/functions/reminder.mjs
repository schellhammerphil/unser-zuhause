import { db, send } from "../../server/lib.mjs";
import {
  reminderCandidates,
  dispatchReminders,
} from "../../server/reminders.mjs";
export const config = { schedule: "*/5 * * * *" };
export default async () => {
  const c = db();
  const { data: devices } = await c
    .from("devices")
    .select("*,members(person)")
    .throwOnError();
  if (!devices?.length) return new Response(null, { status: 204 });
  const {
    data: { data },
  } = await c.from("house").select().single().throwOnError();
  const now = new Date(),
    jobs = reminderCandidates(data, devices, now);
  const result = await dispatchReminders(c, jobs, send, now);
  if (result.failed)
    console.warn("Push reminders not delivered", {
      failed: result.failed,
      sent: result.sent,
    });
  return Response.json(result);
};
