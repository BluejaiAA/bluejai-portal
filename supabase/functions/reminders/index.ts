// Reminders. A scheduled job runs this once a day, but clients only get a summary on their
// chosen day: Mondays (weekly) or the 1st of the month (monthly), never daily.
// The 7-day accident check is the exception: it goes out on the day it falls due.
import { admin, clientEmails, cors, env, esc, json, layout, sendEmail, settings, ukDate } from "../_shared/util.ts";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (n: number) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + n); return d; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.headers.get("x-cron-secret") !== env("CRON_SECRET") || !env("CRON_SECRET")) return json({ error: "Not allowed" }, 403);
  const sb = admin();
  const s = await settings();
  const today = iso(addDays(0));
  // pre-use checks: photos kept 12 months, check records 2 years, unless the machine's records are on hold
  try {
    const { data: held } = await sb.from("equipment").select("id").eq("records_hold", true);
    const hold = new Set((held ?? []).map((h) => h.id));
    const yr = new Date(Date.now() - 365 * 864e5).toISOString(), two = new Date(Date.now() - 730 * 864e5).toISOString();
    const { data: old } = await sb.from("prechecks").select("id, equipment_id, answers").eq("photos_purged", false).lt("checked_at", yr).limit(500);
    for (const c of old ?? []) {
      if (hold.has(c.equipment_id)) continue;
      const paths = (c.answers as { photo?: string }[]).map((a) => a.photo).filter(Boolean) as string[];
      if (paths.length) await sb.storage.from("prechecks").remove(paths);
      await sb.from("prechecks").update({ photos_purged: true }).eq("id", c.id);
    }
    let del = sb.from("prechecks").delete().lt("checked_at", two);
    if (hold.size) del = del.not("equipment_id", "in", `(${[...hold].join(",")})`);
    await del;
  } catch (e) { console.warn("precheck clean-up", e); }
  const now = new Date(), monday = now.getUTCDay() === 1, first = now.getUTCDate() === 1;
  const { data: all } = await sb.from("clients").select("id, name, reminder_frequency").eq("active", true);
  // clients due a summary today: every client on Mondays (the weekly summary to managers and directors),
  // plus monthly reminder clients on the 1st
  const clients = (all ?? []).filter((c) => monday || (c.reminder_frequency === "monthly" && first));
  const adviserLines: string[] = [];
  const mine = new Map<string, string[]>();
  const when = (d: string) => d < today ? `was due on ${ukDate(d)} and is <b>overdue</b>` : d === today ? "is due <b>today</b>" : `is due on ${ukDate(d)}`;

  for (const c of clients) {
    const monthly = c.reminder_frequency === "monthly" && first;
    const ahead = iso(addDays(monthly ? 31 : 7));
    const lines: string[] = [];
    const { data: kd } = await sb.from("key_dates").select("title, due_on").eq("client_id", c.id).eq("reminders", true).gte("due_on", iso(addDays(-30))).lte("due_on", ahead);
    for (const k of kd ?? []) lines.push(`<li><b>${esc(k.title)}</b> ${when(k.due_on)}</li>`);
    const { data: docs } = await sb.from("documents").select("title, review_on").eq("client_id", c.id).eq("hidden", false).not("review_on", "is", null).lte("review_on", ahead);
    for (const d of docs ?? []) lines.push(`<li><b>${esc(d.title)}</b> review ${when(d.review_on)}. ${esc(s.name)} will update it.</li>`);
    const { data: tr } = await sb.from("training").select("expires_on, staff(name), courses(name)").eq("client_id", c.id).gte("expires_on", iso(addDays(-30))).lte("expires_on", ahead);
    for (const t of tr ?? []) lines.push(`<li><b>${esc((t as any).staff?.name)}</b>: ${esc((t as any).courses?.name)} ${t.expires_on! < today ? `ran out on ${ukDate(t.expires_on!)}` : `runs out on ${ukDate(t.expires_on!)}`}</li>`);
    const { data: ac } = await sb.from("actions").select("title, owner, due_on, assignees").eq("client_id", c.id).neq("status", "done").not("due_on", "is", null).lte("due_on", ahead);
    for (const a of ac ?? []) {
      lines.push(`<li>Action <b>${esc(a.title)}</b>${a.owner ? ` (${esc(a.owner)})` : ""} ${when(a.due_on!)}</li>`);
      for (const p of (a.assignees ?? []) as { email?: string }[]) {   // each responsible person gets their own list too
        const e = (p.email ?? "").toLowerCase(); if (e) mine.set(e, [...(mine.get(e) ?? []), `<li><b>${esc(a.title)}</b> (${esc(c.name)}) ${when(a.due_on!)}</li>`]);
      }
    }
    const { data: asks } = await sb.from("asks").select("title, due_on").eq("client_id", c.id).eq("status", "open");
    for (const a of asks ?? []) lines.push(`<li>${esc(s.name)} needs <b>${esc(a.title)}</b>${a.due_on ? ` by ${ukDate(a.due_on)}` : ""}</li>`);

    if (lines.length) {
      const period = monthly ? "this month" : "this week";
      // Mondays: the weekly summary goes to managers and directors (Level 2 and 3) at every client, unless they opted out
      const leaders = monday ? await leaderEmails(c.id) : [];
      if (leaders.length) await sendEmail(leaders, `Weekly health and safety summary: ${c.name}`,
        layout("Your weekly summary", `<p>Here's what is overdue or due in the next 7 days at ${esc(c.name)}:</p><ul>${lines.join("")}</ul><p>Tap below to see your tasks in the portal.</p>`, { text: "Open your tasks", url: `${s.url}/#week` }), { replyTo: s.email });
      // the client's own reminders (if switched on) still go to everyone else on their chosen day, without doubling up
      const wanted = c.reminder_frequency === "monthly" ? first : c.reminder_frequency === "weekly" ? monday : false;
      if (wanted) {
        const others = (await clientEmails(c.id, false, true)).filter((e) => !leaders.includes(String(e).toLowerCase()));
        if (others.length) await sendEmail(others, `Health and safety: what's due ${period} at ${c.name}`,
          layout(`What's due ${period}`, `<p>Here's what is overdue or coming up:</p><ul>${lines.join("")}</ul>`, { text: "Open the portal", url: s.url }), { replyTo: s.email });
      }
      adviserLines.push(`<h3 style="font-size:15px;margin:16px 0 4px">${esc(c.name)}</h3><ul>${lines.join("")}</ul>`);
    }
  }
  for (const [e, l] of mine) await sendEmail([e], "Your health and safety actions",
    layout("Your actions", `<p>You're responsible for:</p><ul>${l.join("")}</ul><p>When one is done, mark it done in the portal or tell your manager.</p>`, { text: "Open the action tracker", url: `${s.url}/#actions` }), { replyTo: s.email });

  // the 7-day RIDDOR check: 7 days after an injury, ask the person who reported it.
  // This goes to every client, whether or not they have reminders switched on.
  const { data: inj } = await sb.from("incidents").select("id, ref, incident_type, occurred_on, description, injury, client_id, profiles:reported_by(email, full_name), clients(name, active)")
    .in("incident_type", ["First aid", "Lost time", "Ill health"]).is("riddor_check", null).is("riddor_nudged_at", null)
    .lte("occurred_on", iso(addDays(-7))).gte("occurred_on", iso(addDays(-15)));
  for (const i of inj ?? []) {
    const to = (i as any).profiles?.email, cn = (i as any).clients?.name;
    if (!(i as any).clients?.active) continue;
    if (to) await sendEmail([to], `7-day check: ${i.ref || "accident"} at ${cn}`,
      layout("A quick check on the accident you reported", `<p>A week ago you reported this ${esc(i.incident_type.toLowerCase())} at ${esc(cn)}:</p>
        <p style="background:#f4f7fb;padding:12px 14px;border-radius:10px">${esc(i.ref || "")} · ${ukDate(i.occurred_on)}<br>${esc(i.injury || i.description || "")}</p>
        <p><b>Has the injured person been off work, or unable to do their normal work, for more than 7 days in a row?</b> (Don't count the day of the accident, but do count weekends and days off.)</p>
        <p>If so, it has to be reported to HSE within 15 days of the accident. Please answer in the portal so ${esc(s.name)} can deal with it.</p>`,
        { text: "Answer in the portal", url: `${s.url}/#accidents` }), { replyTo: s.email });
    await sb.from("incidents").update({ riddor_nudged_at: new Date().toISOString() }).eq("id", i.id);
  }

  if (adviserLines.length) await sendEmail([s.email], "Portal reminder summaries sent today", layout("Reminder summaries sent to clients today", adviserLines.join("")));
  return json({ ok: true, summaries: adviserLines.length, people: mine.size });
});

// Level 2 (managers) and Level 3 (directors) who haven't opted out of reminder emails
async function leaderEmails(clientId: string) {
  const { data } = await admin().from("profiles").select("email, access, access_expires, email_reminders").eq("client_id", clientId).eq("role", "client").in("access", ["admin", "download"]);
  const today = new Date(new Date().toDateString());
  return (data ?? []).filter((p) => (!p.access_expires || new Date(p.access_expires) >= today) && p.email_reminders !== false).map((p) => String(p.email).toLowerCase());
}
