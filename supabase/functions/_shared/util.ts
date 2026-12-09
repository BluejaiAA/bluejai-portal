// Shared helpers for the Bluejai portal server functions
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export const env = (k: string, d = "") => Deno.env.get(k) ?? d;

// The server key: newer Supabase projects give it as SUPABASE_SECRET_KEYS (JSON), older ones as SUPABASE_SERVICE_ROLE_KEY
function serverKey(): string {
  try {
    const keys = JSON.parse(env("SUPABASE_SECRET_KEYS", "{}"));
    const k = keys.default ?? Object.values(keys)[0];
    if (typeof k === "string" && k) return k;
  } catch { /* fall back */ }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}

export function admin(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), serverKey(), { auth: { persistSession: false } });
}

// Why the last caller() check failed, for clearer error messages
export let callerProblem = "";

function decodeJwt(token: string): Record<string, unknown> {
  try {
    const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(p + "=".repeat((4 - (p.length % 4)) % 4)));
  } catch { return {}; }
}

export type Caller = { id: string; email: string; aal: string; role: string; client_id: string | null; access: string; full_name: string };

// Who is calling? Checks the token with Supabase and loads their profile.
export async function caller(req: Request): Promise<Caller | null> {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  callerProblem = "";
  if (!token) { callerProblem = "no sign-in token was sent"; return null; }
  const sb = admin();
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) { callerProblem = "sign-in check failed: " + (error?.message ?? "no user"); console.log("caller", callerProblem); return null; }
  const claims = decodeJwt(token);
  const { data: p, error: pe } = await sb.from("profiles").select("role, client_id, access, full_name, access_expires").eq("id", data.user.id).single();
  if (!p) { callerProblem = "profile not found: " + (pe?.message ?? "none"); console.log("caller", callerProblem); return null; }
  if (p.access_expires && new Date(p.access_expires) < new Date(new Date().toDateString())) { callerProblem = "access has ended"; return null; }
  return { id: data.user.id, email: data.user.email ?? "", aal: String(claims.aal ?? ""), role: p.role, client_id: p.client_id, access: p.access, full_name: p.full_name ?? "" };
}

export async function settings() {
  const { data } = await admin().from("settings").select("*").eq("id", 1).single();
  return {
    name: data?.adviser_name ?? "Amie",
    email: data?.adviser_email ?? "amie@bluejai.co.uk",
    phone: data?.adviser_phone ?? "07823 884736",
    url: (data?.portal_url ?? env("PORTAL_URL", "https://portal.bluejai.co.uk")).replace(/\/$/, ""),
  };
}

export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

// Branded email layout
export function layout(title: string, bodyHtml: string, button?: { text: string; url: string }, footer = "") {
  return `<!DOCTYPE html><html><body style="margin:0;background:#f4f7fb;font-family:Montserrat,Segoe UI,Arial,sans-serif;color:#14203d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7fb;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden">
<tr><td style="background:#1C3D7A;color:#ffffff;padding:18px 24px;font-size:17px"><b>Bluejai</b> Safety Solutions<br><span style="font-size:12px;color:#cfdcf5">Safe people. Stronger businesses.</span></td></tr>
<tr><td style="padding:24px">
<h1 style="font-size:21px;margin:0 0 12px;color:#1C3D7A">${esc(title)}</h1>
<div style="font-size:15px;line-height:1.55">${bodyHtml}</div>
${button ? `<p style="margin:22px 0 4px"><a href="${esc(button.url)}" style="background:#2F6FD0;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;display:inline-block">${esc(button.text)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #e8ecf3;font-size:12px;color:#56607a">${footer || "Sent by the Bluejai client portal. Please don't share this email outside your organisation."}</td></tr>
</table></td></tr></table></body></html>`;
}

export type Attachment = { filename: string; content: string; content_type?: string };

// Send through Resend. Returns true if accepted.
export async function sendEmail(to: string[], subject: string, html: string, opts: { replyTo?: string; attachments?: Attachment[] } = {}) {
  const key = env("RESEND_API_KEY");
  const from = env("EMAIL_FROM", "Bluejai Portal <portal@bluejai.co.uk>");
  const list = [...new Set(to.filter(Boolean))];
  if (!key || !list.length) { console.log("email skipped", subject, list); return false; }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: list, subject, html, reply_to: opts.replyTo, attachments: opts.attachments }),
  });
  if (!res.ok) console.log("resend error", res.status, await res.text());
  return res.ok;
}

// Email addresses of a client's portal users (excluding view-only unless asked)
export async function clientEmails(clientId: string, includeView = false, remindersOnly = false) {
  const q = admin().from("profiles").select("email, access, access_expires, email_reminders").eq("client_id", clientId).eq("role", "client");
  const { data } = await q;
  const today = new Date(new Date().toDateString());
  return (data ?? []).filter((p) => (includeView || p.access !== "view") && (!p.access_expires || new Date(p.access_expires) >= today)
    && (!remindersOnly || p.email_reminders !== false)).map((p) => p.email as string);
}

export const ukDate = (d: string | Date) => new Date(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
export const ukTime = (d: string | Date) => new Date(d).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", timeZone: "Europe/London" });
