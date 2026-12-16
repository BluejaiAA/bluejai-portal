// A private calendar feed for Outlook, Google Calendar and iPhone.
// Each person's link carries their own secret token (from my_calendar_token()).
// It shows what that person can see in the portal: visits, key dates, document reviews,
// open actions, training expiry and (Level 3 and Amie) contract renewals.
import { admin, env } from "../_shared/util.ts";

const esc = (t: string) => (t ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const day = (s: string) => s.replace(/-/g, "");
const next = (s: string) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10).replace(/-/g, ""); };
const fold = (l: string) => { const out: string[] = []; let x = l; while (x.length > 74) { out.push(x.slice(0, 74)); x = " " + x.slice(74); } out.push(x); return out.join("\r\n"); };

Deno.serve(async (req) => {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  if (!/^[0-9a-f]{64}$/.test(t)) return new Response("Not found", { status: 404 });
  const sb = admin();
  const { data: me } = await sb.from("profiles").select("id, role, client_id, access, site_ids, access_expires").eq("cal_token", t).maybeSingle();
  if (!me) return new Response("Not found", { status: 404 });
  const adv = me.role === "adviser";
  if (!adv && (!me.client_id || (me.access_expires && me.access_expires < new Date().toISOString().slice(0, 10)))) return new Response("Not found", { status: 404 });
  const l1 = me.access === "level1", l3 = adv || me.access === "admin";

  const { data: cls } = adv ? await sb.from("clients").select("id, name, level2_hidden").eq("active", true) : await sb.from("clients").select("id, name, level2_hidden").eq("id", me.client_id);
  const ids = (cls ?? []).map((c) => c.id), cname = new Map((cls ?? []).map((c) => [c.id, c.name]));
  const hid = new Map((cls ?? []).map((c) => [c.id, (c.level2_hidden ?? []) as string[]]));
  const siteOk = (s: string | null) => adv || !me.site_ids || !s || (me.site_ids as string[]).includes(s);
  const from = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10), to = new Date(Date.now() + 400 * 864e5).toISOString().slice(0, 10);
  const who = (cid: string) => adv ? ` (${cname.get(cid)})` : "";
  const ev: string[] = [], now = stamp(new Date());
  const allDay = (uid: string, d: string, title: string, desc = "") => ev.push(["BEGIN:VEVENT", `UID:${uid}@portal.bluejai.co.uk`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${day(d)}`, `DTEND;VALUE=DATE:${next(d)}`, `SUMMARY:${esc(title)}`, desc ? `DESCRIPTION:${esc(desc)}` : "", "TRANSP:TRANSPARENT", "END:VEVENT"].filter(Boolean).map(fold).join("\r\n"));

  if (ids.length) {
    const { data: vs } = await sb.from("visits").select("id, client_id, site_id, visit_type, starts_at, ends_at, location, status").in("client_id", ids).neq("status", "cancelled").gte("starts_at", from).lte("starts_at", to);
    for (const v of vs ?? []) if (siteOk(v.site_id)) ev.push(["BEGIN:VEVENT", `UID:visit-${v.id}@portal.bluejai.co.uk`, `DTSTAMP:${now}`, `DTSTART:${stamp(new Date(v.starts_at))}`, `DTEND:${stamp(new Date(v.ends_at))}`, `SUMMARY:${esc(`${v.visit_type} with Bluejai${who(v.client_id)}`)}`, v.location ? `LOCATION:${esc(v.location)}` : "", v.location ? `DESCRIPTION:${esc("Directions: https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(v.location))}` : "", v.location ? `URL:https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v.location)}` : "", "END:VEVENT"].filter(Boolean).map(fold).join("\r\n"));
    if (!l1) {
      const { data: kd } = await sb.from("key_dates").select("id, client_id, site_id, title, due_on").in("client_id", ids).gte("due_on", from).lte("due_on", to);
      for (const k of kd ?? []) if (siteOk(k.site_id)) allDay(`kd-${k.id}`, k.due_on, `Due: ${k.title}${who(k.client_id)}`);
      const { data: ds } = await sb.from("documents").select("id, client_id, site_id, folder_id, title, review_on, hidden").in("client_id", ids).gte("review_on", from).lte("review_on", to);
      for (const d of ds ?? []) if (siteOk(d.site_id) && (adv || !d.hidden) && (adv || me.access !== "download" || !hid.get(d.client_id)!.includes(d.folder_id))) allDay(`doc-${d.id}`, d.review_on, `Review due: ${d.title}${who(d.client_id)}`, "Amie will update this document.");
      const { data: ac } = await sb.from("actions").select("id, client_id, site_id, title, due_on, owner, status").in("client_id", ids).neq("status", "done").gte("due_on", from).lte("due_on", to);
      for (const a of ac ?? []) if (siteOk(a.site_id)) allDay(`act-${a.id}`, a.due_on, `Action due: ${a.title}${who(a.client_id)}`, a.owner ? `Responsible: ${a.owner}` : "");
      const { data: tr } = await sb.from("training").select("id, client_id, expires_on, staff(name, site_id), courses(name)").in("client_id", ids).gte("expires_on", from).lte("expires_on", to);
      for (const r of tr ?? []) if (siteOk((r as any).staff?.site_id ?? null)) allDay(`tr-${r.id}`, r.expires_on!, `Training expires: ${(r as any).staff?.name} – ${(r as any).courses?.name}${who(r.client_id)}`);
    }
    if (l3) {
      const { data: cs } = await sb.from("contracts").select("client_id, renews_on").in("client_id", ids).gte("renews_on", from).lte("renews_on", to);
      for (const c of cs ?? []) allDay(`contract-${c.client_id}`, c.renews_on!, `Bluejai contract renews${who(c.client_id)}`);
    }
  }
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Bluejai//Portal//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Bluejai health and safety", "X-WR-TIMEZONE:Europe/London", "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H", ...ev, "END:VCALENDAR"].join("\r\n");
  return new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="bluejai.ics"', "Cache-Control": "private, max-age=900" } });
});
