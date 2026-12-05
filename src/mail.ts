import { isDemo } from "./demo.js";
import type { Mail } from "./emails.js";
import type { Settings } from "./model.js";
import * as store from "./store.js";
import { enqueue, log, noQueue, whiskApi } from "./whisk.js";

export const baseUrl = () => (process.env.PUBLIC_URL || process.env.WHISK_PUBLIC_URL || `http://localhost:${process.env.PORT ?? 8080}`).replace(/\/$/, "");

const fromHeader = (s: Settings) => (s.email_from ? `"${s.business_name.replace(/["\\\r\n]/g, "")}" <${s.email_from}>` : undefined);

export const sendNow = async (id: number) => {
  const [e, s] = await Promise.all([store.emailById(id), store.settings()]);
  if (!e || e.status === "sent" || e.status === "demo") return e?.status ?? "missing";
  if (isDemo() || process.env.WHISK_DEV === "1") {
    log.info({ to: e.to_address, subject: e.subject }, "email recorded, not sent");
    await store.markEmail(id, "demo");
    return "demo";
  }
  await whiskApi("/email/send", { to: e.to_address, subject: e.subject, html: e.html, text: e.body_text, from: fromHeader(s), reply_to: s.reply_to || undefined });
  await store.markEmail(id, "sent");
  return "sent";
};

export const email = async (bookingId: number | null, kind: string, m: Mail) => {
  if (!m.to) return;
  try {
    const id = await store.queueEmail({ booking_id: bookingId, kind, ...m });
    if (noQueue() || isDemo()) await sendNow(id).catch(async (err) => store.markEmail(id, "failed", String(err instanceof Error ? err.message : err)));
    else await enqueue("email.send", { email_id: id }, `email-${id}`);
  } catch (err) {
    log.error({ booking_id: bookingId, kind, err: String(err) }, "email not queued");
  }
};
