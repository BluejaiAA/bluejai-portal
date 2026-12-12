// Daily reminders. Run once a day by a scheduled job (see the set-up guide).
// Sends each client one summary email, and Amie one summary of everything.
import { admin, clientEmails, cors, env, esc, json, layout, sendEmail, settings, ukDate } from "../_shared/util.ts";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (n: number) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + n); return d; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.headers.get("x-cron-secret") !== env("CRON_SECRET") || !env("CRON_SECRET")) return json({ error: "Not allowed" }, 403);
  const sb = admin();
  const s = await settings();
  const today = iso(addDays(0));
  const hits = [30, 7, 0].map((n) => iso(addDays(n)));   // remind 30 days, 7 days and on the day

  const { data: clients } = await sb.from("clients").select("id, name").eq("active", true).eq("reminders", true);   // only clients Amie has switched reminders on for
  const adviserLines: string[] = [];

  for (const c of clients ?? []) {
    const lines: string[] = [];
    const { data: kd } = await sb.from("key_dates").select("id, title, due_on, last_reminded").eq("client_id", c.id).eq("reminders", true).in("due_on", hits);
    for (const k of kd ?? []) if (k.last_reminded !== today) {
      lines.push(`<li><b>${esc(k.title)}</b> is due ${k.due_on === today ? "<b>today</b>" : `on ${ukDate(k.due_on)}`}</li>`);
      await sb.from("key_dates").update({ last_reminded: today }).eq("id", k.id);
    }
    const { data: docs } = await sb.from("documents").select("title, review_on").eq("client_id", c.id).eq("hidden", false).in("review_on", hits);
    for (const d of docs ?? []) lines.push(`<li><b>${esc(d.title)}</b> is due for review ${d.review_on === today ? "<b>today</b>" : `on ${ukDate(d.review_on)}`}. Amie will update it.</li>`);
    const { data: tr } = await sb.from("training").select("expires_on, staff(name), courses(name)").eq("client_id", c.id).in("expires_on", hits);
    for (const t of tr ?? []) lines.push(`<li><b>${esc((t as any).staff?.name)}</b>: ${esc((t as any).courses?.name)} runs out ${t.expires_on === today ? "<b>today</b>" : `on ${ukDate(t.expires_on!)}`}</li>`);
    const { data: ac } = await sb.from("actions").select("title, owner, due_on").eq("client_id", c.id).neq("status", "done").in("due_on", [iso(addDays(7)), today]);
    for (const a of ac ?? []) lines.push(`<li>Action <b>${esc(a.title)}</b>${a.owner ? ` (${esc(a.owner)})` : ""} is due ${a.due_on === today ? "<b>today</b>" : `on ${ukDate(a.due_on!)}`}</li>`);
    const { data: asks } = await sb.from("asks").select("title, due_on").eq("client_id", c.id).eq("status", "open").eq("due_on", iso(addDays(2)));
    for (const a of asks ?? []) lines.push(`<li>Amie needs <b>${esc(a.title)}</b> by ${ukDate(a.due_on!)}</li>`);

    if (lines.length) {
      await sendEmail(await clientEmails(c.id, false, true), `Health and safety reminders for ${c.name}`,
        layout("Your health and safety reminders", `<p>Here's what is coming up:</p><ul>${lines.join("")}</ul>`, { text: "Open the portal", url: s.url }), { replyTo: s.email });
      adviserLines.push(`<h3 style="font-size:15px;margin:16px 0 4px">${esc(c.name)}</h3><ul>${lines.join("")}</ul>`);
    }
  }
  // each responsible person gets their own actions: due in 7 days, due today, or a week overdue
  const mine = new Map<string, string[]>();
  for (const c of clients ?? []) {
    const { data: ac } = await sb.from("actions").select("title, due_on, assignees").eq("client_id", c.id).neq("status", "done").in("due_on", [iso(addDays(7)), today, iso(addDays(-7))]);
    for (const a of ac ?? []) for (const p of (a.assignees ?? []) as { email?: string }[]) {
      const e = (p.email ?? "").toLowerCase(); if (!e) continue;
      const when = a.due_on === today ? "is due <b>today</b>" : a.due_on! < today ? `was due on ${ukDate(a.due_on!)} and is <b>overdue</b>` : `is due on ${ukDate(a.due_on!)}`;
      mine.set(e, [...(mine.get(e) ?? []), `<li><b>${esc(a.title)}</b> (${esc(c.name)}) ${when}</li>`]);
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

  if (adviserLines.length) await sendEmail([s.email], "Portal reminders sent today", layout("Reminders sent to clients today", adviserLines.join("")));
  return json({ ok: true, clients: adviserLines.length });
});
