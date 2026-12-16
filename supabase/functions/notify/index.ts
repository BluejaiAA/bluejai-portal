// Emails sent when something happens in the portal.
// The app calls this after saving: { type, id }
import { admin, caller, clientEmails, cors, esc, json, layout, sendEmail, settings, ukDate, ukTime } from "../_shared/util.ts";

const mapsUrl = (addr: string) => `https://maps.apple.com/?q=${encodeURIComponent(addr)}`;   // Apple Maps, Amie's copy only

function ics(v: { id: string; starts_at: string; ends_at: string; visit_type: string; location: string | null; agenda: { item: string }[] },
  client: string, organiser: { name: string; email: string }, attendees: string[], method = "REQUEST", directions = false) {
  const f = (d: string) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const map = directions && v.location ? mapsUrl(v.location) : "";
  const desc = `Health and safety visit with ${organiser.name}.` + (map ? `\\n\\nDirections: ${map}` : "") + `\\n\\nAgenda:\\n` + v.agenda.map((a, i) => `${i + 1}. ${a.item}`).join("\\n");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Bluejai//Portal//EN", `METHOD:${method}`, "BEGIN:VEVENT",
    `UID:visit-${v.id}@bluejai.co.uk`, `DTSTAMP:${f(new Date().toISOString())}`, `DTSTART:${f(v.starts_at)}`, `DTEND:${f(v.ends_at)}`,
    `SUMMARY:${v.visit_type} with Bluejai Safety Solutions (${client})`, `LOCATION:${(v.location ?? "").replace(/,/g, "\\,")}`,
    `DESCRIPTION:${desc.replace(/[,;]/g, (m) => "\\" + m)}`, ...(map ? [`URL:${map}`] : []), `ORGANIZER;CN=${organiser.name}:mailto:${organiser.email}`,
    ...attendees.filter((a) => a.toLowerCase() !== organiser.email.toLowerCase()).map((a) => `ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${a}`),
    `LAST-MODIFIED:${f(new Date().toISOString())}`,
    `STATUS:${method === "CANCEL" ? "CANCELLED" : "CONFIRMED"}`, "SEQUENCE:" + Math.floor(Date.now() / 60000), "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const me = await caller(req);
  if (!me || me.aal !== "aal2") return json({ error: "Not signed in" }, 401);
  const body = await req.json().catch(() => ({})); const { type, id } = body;
  const sb = admin();
  const s = await settings();
  const isAdviser = me.role === "adviser";
  const allowed = (clientId: string) => isAdviser || me.client_id === clientId;
  const clientName = async (cid: string) => (await sb.from("clients").select("name").eq("id", cid).single()).data?.name ?? "";

  try {
    switch (type) {
      case "request": {   // client -> Amie
        const { data: r } = await sb.from("requests").select("*").eq("id", id).single();
        if (!r || !allowed(r.client_id)) return json({ error: "Not found" }, 404);
        const cn = await clientName(r.client_id);
        if (!isAdviser) {
          await sendEmail([s.email], `New request from ${cn}: ${r.about}`,
            layout(`New request from ${cn}`, `<p><b>${esc(me.full_name)}</b> (${esc(me.email)}) sent a request about <b>${esc(r.about)}</b>:</p><blockquote style="margin:0;padding:10px 14px;background:#f4f7fb;border-radius:10px">${esc(r.message).replace(/\n/g, "<br>")}</blockquote>`,
              { text: "Open in the portal", url: `${s.url}/#requests` }), { replyTo: me.email });
        }
        return json({ ok: true });
      }
      case "request_reply": {   // Amie -> person who asked
        if (!isAdviser) return json({ error: "Not allowed" }, 403);
        const { data: r } = await sb.from("requests").select("*, profiles:created_by(email, full_name)").eq("id", id).single();
        const to = (r as any)?.profiles?.email;
        if (to) await sendEmail([to], `Update on your request: ${r.about}`,
          layout("Your request has been updated", `<p>${esc(s.name)} has updated your request about <b>${esc(r.about)}</b>. It is now <b>${r.status === "done" ? "done" : r.status === "progress" ? "in hand" : "new"}</b>.</p>${r.reply ? `<blockquote style="margin:0;padding:10px 14px;background:#f4f7fb;border-radius:10px">${esc(r.reply)}</blockquote>` : ""}`,
            { text: "View in the portal", url: `${s.url}/#requests` }), { replyTo: s.email });
        return json({ ok: true });
      }
      case "upload": {   // client -> Amie
        const { data: d } = await sb.from("documents").select("*").eq("id", id).single();
        if (!d || !allowed(d.client_id)) return json({ error: "Not found" }, 404);
        const cn = await clientName(d.client_id);
        await sendEmail([s.email], `${cn} sent you a document: ${d.title}`,
          layout(`New upload from ${cn}`, `<p><b>${esc(me.full_name)}</b> uploaded <b>${esc(d.title)}</b>${d.summary ? `:<br>${esc(d.summary)}` : "."}</p>`,
            { text: "Review and file it", url: `${s.url}/#f-up` }), { replyTo: me.email });
        return json({ ok: true });
      }
      case "action": {   // tell newly allocated responsible people about an action
        const { data: a } = await sb.from("actions").select("*, sites(name)").eq("id", id).single();
        if (!a || !allowed(a.client_id) || a.status === "done") return json({ ok: true, sent: 0 });
        const want: string[] = Array.isArray(body.emails) ? body.emails : [];
        const ok = (a.assignees ?? []).map((x: { email?: string }) => (x.email ?? "").toLowerCase()).filter(Boolean);
        const to = [...new Set(want.map((e) => String(e).toLowerCase()).filter((e) => ok.includes(e)))];
        if (!to.length) return json({ ok: true, sent: 0 });
        const cn = await clientName(a.client_id);
        await sendEmail(to, `Action for you: ${a.title}`,
          layout("You've been given a health and safety action", `<p>${esc(me.full_name || "Someone")} at ${esc(cn)} has made you responsible for this action:</p>
            <p style="background:#f4f7fb;padding:12px 14px;border-radius:10px;font-size:16px"><b>${esc(a.title)}</b></p>
            <p>${a.due_on ? `<b>Due:</b> ${ukDate(a.due_on)}<br>` : ""}${a.priority ? `<b>Priority:</b> ${esc(a.priority)}<br>` : ""}${(a as any).sites?.name ? `<b>Site:</b> ${esc((a as any).sites.name)}<br>` : ""}${a.source ? `<b>From:</b> ${esc(a.source)}` : ""}</p>
            <p>When it's done, mark it done in the portal, or tell your manager.</p>`,
            { text: "Open the action tracker", url: `${s.url}/#actions` }), { replyTo: me.email || s.email });
        return json({ ok: true, sent: to.length });
      }
      case "mot": {   // a Safety MOT has been sent: the report to the people Amie chose, and each responsible person their actions
        if (!isAdviser) return json({ error: "Not allowed" }, 403);
        const { data: m } = await sb.from("safety_mots").select("id, client_id, site_id, mot_date, score, document_id, status, sites(name)").eq("id", id).single();
        if (!m || m.status !== "sent") return json({ error: "Not found" }, 404);
        const cn = await clientName(m.client_id), when = ukDate(m.mot_date), site = (m as any).sites?.name;
        const low = (x: unknown) => String(x ?? "").trim().toLowerCase();
        const today = new Date(new Date().toDateString());
        // only people with a current login at this client can be sent the report link
        const { data: ps } = await sb.from("profiles").select("email, full_name, access, access_expires, site_ids").eq("client_id", m.client_id).eq("role", "client");
        const want = (Array.isArray(body.report_to) ? body.report_to : []).map(low);
        const people = new Map<string, { name: string; report: boolean; director: boolean; login: boolean; acts: any[] }>();
        for (const p of ps ?? []) {
          if (!p.email || (p.access_expires && new Date(p.access_expires) < today)) continue;
          const e = low(p.email), canSee = p.access !== "level1" && (!m.site_id || !p.site_ids?.length || p.site_ids.includes(m.site_id));
          if (want.includes(e) && canSee) people.set(e, { name: p.full_name ?? "", report: true, director: p.access === "admin", login: true, acts: [] });
        }
        const { data: acts } = await sb.from("actions").select("title, due_on, priority, assignees").eq("mot_id", m.id).neq("status", "done").order("due_on");
        const logins = new Set((ps ?? []).filter((p) => p.access !== "level1").map((p) => low(p.email)));
        for (const a of acts ?? []) for (const w of (a.assignees ?? []) as { name?: string; email?: string }[]) {
          const e = low(w.email);
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e === low(s.email)) continue;
          if (!people.has(e)) people.set(e, { name: w.name ?? "", report: false, director: false, login: logins.has(e), acts: [] });
          people.get(e)!.acts.push(a);
        }
        const none = (acts ?? []).filter((a) => !(a.assignees ?? []).length).length, total = (acts ?? []).length;
        const n = (x: number, w: string) => `${x} ${w}${x === 1 ? "" : "s"}`;
        let sent = 0, failed = 0;
        for (const [e, p] of people) {
          if (sent + failed) await new Promise((r) => setTimeout(r, 600));   // stay under the email service's limit
          const mine = p.acts.length ? `<p style="margin:18px 0 6px"><b>Your actions</b></p>${p.acts.map((a) => `<p style="background:#f4f7fb;padding:12px 14px;border-radius:10px;margin:0 0 8px"><b>${esc(a.title)}</b><br>${a.due_on ? `Due ${ukDate(a.due_on)} · ` : ""}${esc(a.priority ?? "Medium")} priority</p>`).join("")}<p>${p.login ? "When one is done, mark it done in the portal." : "When one is done, please tell your manager so they can mark it done."}</p>` : "";
          const ok = p.report
            ? await sendEmail([e], `Your Safety MOT report is ready: ${cn}`, layout("Your Safety MOT report is ready", `<p>Hello ${esc(p.name)},</p><p>Thank you for your time on the Safety MOT at ${esc(cn)}${site ? ` (${esc(site)})` : ""} on ${when}. The report is now in your health and safety file${total ? `, and ${n(total, "action")} ${total === 1 ? "is" : "are"} on your action tracker` : ""}.</p>${p.director && none ? `<p style="background:#fff6e0;padding:12px 14px;border-radius:10px"><b>${n(none, "action")} ${none === 1 ? "needs" : "need"} someone responsible.</b> Open Safety MOT in the portal and tap <b>Choose</b>. They'll be emailed straight away.</p>` : ""}${mine}<p>If anything isn't clear, just reply to this email.</p><p>${esc(s.name)}</p>`, { text: "Open the report", url: `${s.url}/#doc-${m.document_id}` }), { replyTo: s.email })
            : await sendEmail([e], `${n(p.acts.length, "health and safety action")} for you: ${cn}`, layout("Your health and safety actions", `<p>Hello ${esc(p.name)},</p><p>Following the Safety MOT at ${esc(cn)}${site ? ` (${esc(site)})` : ""} on ${when}, you're responsible for ${n(p.acts.length, "action")}.</p>${mine}`, p.login ? { text: "Open the action tracker", url: `${s.url}/#actions` } : undefined), { replyTo: s.email });
          if (ok) sent++; else failed++;
        }
        if (sent || !people.size) await sb.from("safety_mots").update({ emailed_at: new Date().toISOString() }).eq("id", m.id);
        return json({ ok: true, sent, failed });
      }
      case "riddor": {   // the 7-day check says it may need reporting -> Amie
        const { data: i } = await sb.from("incidents").select("*, sites(name)").eq("id", id).single();
        if (!i || !allowed(i.client_id) || i.riddor_check !== "yes") return json({ ok: true });
        const cn = await clientName(i.client_id);
        const by = new Date(i.occurred_on); by.setDate(by.getDate() + 15);
        await sendEmail([s.email], `URGENT, RIDDOR over-7-day injury: ${cn}`,
          layout(`Over-7-day injury at ${cn}`, `<p style="background:#ffe1e1;color:#8a1c1c;padding:10px 14px;border-radius:10px"><b>${esc(me.full_name || "The reporter")} has confirmed the injured person has been off, or unable to do their normal work, for more than 7 days.</b> This needs reporting to HSE within 15 days of the accident, so by <b>${ukDate(by.toISOString().slice(0, 10))}</b>.</p>
            <p><b>Report:</b> ${esc(i.ref || "")} ${esc(i.incident_type)}<br><b>When:</b> ${ukDate(i.occurred_on)}<br><b>Where:</b> ${esc(i.location)}${(i as any).sites?.name ? ` (${esc((i as any).sites.name)})` : ""}<br><b>Injury:</b> ${esc(i.injury)}</p><p>${esc(i.description).replace(/\n/g, "<br>")}</p>`,
            { text: "Open in the portal", url: `${s.url}/#accidents` }), { replyTo: me.email });
        return json({ ok: true });
      }
      case "incident": {   // client -> Amie (urgent if RIDDOR)
        const { data: i } = await sb.from("incidents").select("*").eq("id", id).single();
        if (!i || !allowed(i.client_id)) return json({ error: "Not found" }, 404);
        const cn = await clientName(i.client_id);
        await sendEmail([s.email], `${i.riddor ? "URGENT, possible RIDDOR: " : ""}${i.incident_type} reported at ${cn}`,
          layout(`${i.incident_type} reported at ${cn}`, `${i.riddor ? `<p style="background:#ffe1e1;color:#8a1c1c;padding:10px 14px;border-radius:10px"><b>This may be reportable under RIDDOR.</b> Check the reporting deadline.</p>` : ""}
            <p><b>When:</b> ${ukDate(i.occurred_on)}<br><b>Where:</b> ${esc(i.location)}<br><b>Injury:</b> ${esc(i.injury)}<br><b>Reported by:</b> ${esc(me.full_name)} (${esc(me.email)})</p><p>${esc(i.description).replace(/\n/g, "<br>")}</p>`,
            { text: "Open in the portal", url: `${s.url}/#accidents` }), { replyTo: me.email });
        return json({ ok: true });
      }
      case "document": {   // Amie published a document -> client users
        if (!isAdviser) return json({ error: "Not allowed" }, 403);
        const { data: d } = await sb.from("documents").select("*").eq("id", id).single();
        if (!d) return json({ error: "Not found" }, 404);
        const to = await clientEmails(d.client_id);
        await sendEmail(to, `New document ready: ${d.title}`,
          layout("A new document is ready", `<p>${esc(s.name)} has published <b>${esc(d.title)}</b> (${esc(d.ref ?? "")}, version ${esc(d.version ?? "")}) in your health and safety file.</p>`,
            { text: "Open the document", url: `${s.url}/#doc-${d.id}` }), { replyTo: s.email });
        return json({ ok: true, sent: to.length });
      }
      case "ask": {   // Amie asked the client for a document
        if (!isAdviser) return json({ error: "Not allowed" }, 403);
        const { data: a } = await sb.from("asks").select("*").eq("id", id).single();
        if (!a) return json({ error: "Not found" }, 404);
        await sendEmail(await clientEmails(a.client_id), `Amie has asked for: ${a.title}`,
          layout("A document is needed", `<p>${esc(s.name)} has asked you to upload <b>${esc(a.title)}</b>${a.due_on ? ` by <b>${ukDate(a.due_on)}</b>` : ""}.</p>${a.reason ? `<p>${esc(a.reason)}</p>` : ""}`,
            { text: "Upload it now", url: `${s.url}/#f-up` }), { replyTo: s.email });
        return json({ ok: true });
      }
      case "visit": case "visit_update": case "visit_cancel": {   // calendar invite to client users and Amie
        if (!isAdviser) return json({ error: "Not allowed" }, 403);
        const { data: v } = await sb.from("visits").select("*").eq("id", id).single();
        if (!v) return json({ error: "Not found" }, 404);
        // never email an invite with a finish at or before the start (Outlook rejects it), unless it is a cancellation
        if (type !== "visit_cancel" && !(new Date(v.ends_at).getTime() > new Date(v.starts_at).getTime())) return json({ error: "The finish time is before the start. Fix the visit times and send again." }, 400);
        const cn = await clientName(v.client_id);
        // the people chosen for this visit; older visits (no list) go to every client user as before
        const picked = Array.isArray(v.invitees) ? [...new Set((v.invitees as { email?: string }[]).map(x => String(x?.email ?? "").trim().toLowerCase()).filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e !== String(s.email).toLowerCase()))] : null;
        const to = picked ?? await clientEmails(v.client_id);
        const method = type === "visit_cancel" ? "CANCEL" : "REQUEST";
        const cal = ics(v, cn, { name: s.name, email: s.email }, [...to, s.email], method);
        const att = [{ filename: "visit.ics", content: btoa(unescape(encodeURIComponent(cal))), content_type: `text/calendar; method=${method}` }];
        const when = `${ukDate(v.starts_at)}, ${ukTime(v.starts_at)} to ${ukTime(v.ends_at)}`;
        const body = method === "CANCEL" ? `<p>The ${esc(v.visit_type)} on <b>${when}</b> has been cancelled. ${esc(s.name)} will be in touch to rearrange.</p>`
          : `<p>Your next visit with ${esc(s.name)} is booked for <b>${when}</b>.</p><p><b>What we'll cover</b></p><ol>${(v.agenda ?? []).map((a: { item: string; who?: string }) => `<li>${esc(a.item)}${a.who ? ` <span style="color:#56607a">(${esc(a.who)})</span>` : ""}</li>`).join("")}</ol><p>The calendar invite is attached. Accept it to add the visit to your diary.</p>`;
        const upd = type === "visit_update" && method !== "CANCEL";
        const body2 = upd ? `<p style="background:#eef4ff;padding:10px 12px;border-radius:10px"><b>This is an update.</b> It replaces the invite sent earlier, so your calendar should move the existing appointment rather than add a new one. If you do end up with two, delete the older one.</p>` + body : body;
        const subj = `${method === "CANCEL" ? "Cancelled: " : upd ? "Updated: " : ""}${v.visit_type} with Bluejai, ${when}`;
        const title = method === "CANCEL" ? "Visit cancelled" : upd ? `${v.visit_type} updated` : `${v.visit_type} booked`;
        const btn = { text: "See the visit", url: `${s.url}/#visits` };
        // clients: the invite as before. Amie: her own copy, with Apple Maps directions
        if (to.length) await sendEmail(to, subj, layout(title, body2, btn), { replyTo: s.email, attachments: att });
        const mine = ics(v, cn, { name: s.name, email: s.email }, [...to, s.email], method, true);
        const where = method !== "CANCEL" && v.location ? `<p><b>Where:</b> ${esc(v.location)} &middot; <a href="${mapsUrl(v.location)}" style="color:#1F6FB2">Open in Apple Maps</a></p>` : "";
        await sendEmail([s.email], subj, layout(title, where + body2, btn),
          { replyTo: s.email, attachments: [{ filename: "visit.ics", content: btoa(unescape(encodeURIComponent(mine))), content_type: `text/calendar; method=${method}` }] });
        return json({ ok: true });
      }
      case "signoff": {   // send read-and-sign links to staff
        const { data: so } = await sb.from("signoffs").select("*, documents(title)").eq("id", id).single();
        if (!so || !(isAdviser || (me.client_id === so.client_id && me.access === "admin"))) return json({ error: "Not allowed" }, 403);
        const cn = await clientName(so.client_id);
        const { data: people } = await sb.from("signoff_people").select("id, name, token, signed_at, staff(email), profiles:user_id(email)").eq("signoff_id", id);
        let n = 0;
        for (const p of people ?? []) {
          if (p.signed_at) continue;
          const em = (p as any).staff?.email || (p as any).profiles?.email;
          if (!em) continue;
          const ok = await sendEmail([em], `Please read and sign: ${(so as any).documents?.title}`,
            layout("Please read and sign", `<p>Hello ${esc(p.name)},</p><p>${esc(cn)} has asked you to read <b>${esc((so as any).documents?.title)}</b> and confirm you understand it.</p><p>It only takes a minute and works on your phone.</p>`,
              { text: "Read and sign", url: `${s.url}/#sign-${p.token}` }));
          if (ok) { n++; await sb.from("signoff_people").update({ reminded_at: new Date().toISOString() }).eq("id", p.id); }
        }
        return json({ ok: true, sent: n });
      }
      case "starter": {   // things allocated to a person: documents to read and sign, courses to complete
        const uid = String(body.user_id ?? "");
        const { data: who } = await sb.from("profiles").select("email, full_name, client_id").eq("id", uid).single();
        if (!who || !(isAdviser || (me.client_id === who.client_id && me.access === "admin"))) return json({ error: "Not allowed" }, 403);
        const cn = await clientName(who.client_id);
        const sids = (body.signoff_ids ?? []) as string[];
        const { data: sp } = sids.length ? await sb.from("signoff_people").select("token, signoffs(documents(title))").in("signoff_id", sids).eq("user_id", uid) : { data: [] };
        const codes = (body.courses ?? []) as string[];
        const due = body.due ? ukDate(String(body.due)) : "";
        const docList = (sp ?? []).map((p: any) => `<li style="margin:0 0 8px"><b>${esc(p.signoffs?.documents?.title ?? "Document")}</b><br><a href="${s.url}/#sign-${p.token}">Read and sign</a></li>`).join("");
        const courseList = codes.map((c) => `<li style="margin:0 0 6px">${esc(String((body.course_titles ?? {})[c] ?? c))}</li>`).join("");
        if (!docList && !courseList) return json({ ok: true, sent: 0 });
        const ok = await sendEmail([who.email], `What to do next in the ${cn} health and safety portal`,
          layout("Your health and safety to-do list", `<p>Hello ${esc(who.full_name ?? "")},</p><p>${esc(me.full_name || s.name)} has asked you to do the following${due ? `, by <b>${esc(due)}</b>` : ""}.</p>
            ${docList ? `<p style="margin:18px 0 6px"><b>Read and sign</b></p><ul style="padding-left:18px">${docList}</ul>` : ""}
            ${courseList ? `<p style="margin:18px 0 6px"><b>Online training</b> (in the portal under Training courses)</p><ul style="padding-left:18px">${courseList}</ul>` : ""}
            <p>Everything is also on your home page when you sign in.</p>`, { text: "Open the portal", url: s.url }), { replyTo: s.email });
        return json({ ok: true, sent: ok ? 1 : 0 });
      }
      case "precheck_fail": {   // a pre-use check with a fail -> that machine's contacts (Level 2/3), with notes and photos
        const { data: c } = await sb.from("prechecks").select("*").eq("id", id).single();
        if (!c || !allowed(c.client_id) || c.result !== "fail" || (!isAdviser && c.user_id !== me.id)) return json({ error: "Not found" }, 404);
        const { data: m } = await sb.from("equipment").select("name, ref, location, contacts, site_id, sites(name)").eq("id", c.equipment_id).single();
        const ids = (m?.contacts ?? []) as string[];
        if (!ids.length) return json({ ok: true, sent: 0 });
        const today = new Date(new Date().toDateString());
        const { data: ps } = await sb.from("profiles").select("email, access, access_expires").in("id", ids).eq("client_id", c.client_id);
        const to = (ps ?? []).filter((p) => ["admin", "download"].includes(String(p.access)) && (!p.access_expires || new Date(p.access_expires) >= today) && p.email).map((p) => String(p.email));
        if (!to.length) return json({ ok: true, sent: 0 });
        const fails = (c.answers as { text: string; ok: boolean; note?: string; photo?: string }[]).filter((a) => !a.ok);
        const rows: string[] = [];
        for (const f of fails) {
          let link = "";
          if (f.photo) { const { data: u } = await sb.storage.from("prechecks").createSignedUrl(f.photo, 60 * 60 * 24 * 7); if (u?.signedUrl) link = ` <a href="${u.signedUrl}" style="color:#1F6FB2">See the photo</a>`; }
          rows.push(`<li style="margin-bottom:8px"><b>${esc(f.text)}</b><br>${esc(f.note ?? "")}${link}</li>`);
        }
        const nm = `${m?.name ?? "Machine"}${m?.ref ? ` (${m.ref})` : ""}`, site = (m as any)?.sites?.name;
        await sendEmail(to, `Pre-use check failed: ${nm}`,
          layout("Pre-use check failed", `<p><b>${esc(c.user_name)}</b> found a problem on the <b>${esc(nm)}</b>${site ? ` at ${esc(site)}` : ""} during the pre-use check at ${ukTime(c.checked_at)} on ${ukDate(c.checked_at)} (${esc(c.shift_name)}).</p><p><b>What failed</b></p><ul>${rows.join("")}</ul><p style="color:#56607a">The machine has not been marked out of use. Please decide whether it is safe to use, and make sure it is checked again before it is used. Photo links work for 7 days.</p>`,
            { text: "Open the machine", url: `${s.url}/#m/${c.equipment_id}` }), { replyTo: s.email });
        return json({ ok: true, sent: to.length });
      }
      case "training": {   // training logged by someone at the client -> that client's directors (Level 3)
        const { data: t } = await sb.from("training").select("*, staff(name), courses(name)").eq("id", id).single();
        if (!t || !allowed(t.client_id)) return json({ error: "Not found" }, 404);
        const { data: ds } = await sb.from("profiles").select("email, access_expires").eq("client_id", t.client_id).eq("role", "client").eq("access", "admin");
        const today = new Date(new Date().toDateString());
        const to = (ds ?? []).filter((p) => (!p.access_expires || new Date(p.access_expires) >= today) && p.email && String(p.email).toLowerCase() !== String(me.email).toLowerCase()).map((p) => String(p.email));
        if (!to.length) return json({ ok: true, sent: 0 });
        const cn = await clientName(t.client_id);
        const who = (t as any).staff?.name ?? "Someone", course = (t as any).courses?.name ?? "Training";
        await sendEmail(to, `Training added to the matrix: ${who}, ${course}`,
          layout("Training added to your matrix", `<p>${esc(me.full_name || me.email)} has added training to the ${esc(cn)} training matrix:</p>
            <p style="background:#f4f7fb;padding:12px 14px;border-radius:10px"><b>${esc(who)}</b>: ${esc(course)}<br>${t.provider ? `<b>Provider:</b> ${esc(t.provider)}<br>` : ""}${t.completed_on ? `<b>Completed:</b> ${ukDate(t.completed_on)}<br>` : ""}${t.expires_on ? `<b>Runs out:</b> ${ukDate(t.expires_on)}<br>` : ""}<b>Certificate:</b> ${t.cert_path ? "uploaded" : "not uploaded"}${t.notes ? `<br><b>Notes:</b> ${esc(t.notes)}` : ""}</p>`,
            { text: "Open the training matrix", url: `${s.url}/#training` }), { replyTo: me.email || s.email });
        return json({ ok: true, sent: to.length });
      }
      case "contractor_link": {   // ask a contractor for their paperwork
        const { data: c } = await sb.from("contractors").select("*").eq("id", id).single();
        if (!c || !allowed(c.client_id) || !c.email) return json({ error: "No email for this contractor" }, 400);
        const cn = await clientName(c.client_id);
        await sendEmail([c.email], `${cn}: paperwork needed before you start`,
          layout("Paperwork needed before you start", `<p>Before you start work at <b>${esc(cn)}</b>${c.work ? ` (${esc(c.work)})` : ""}, please email your <b>risk assessment and method statement (RAMS)</b> and your <b>public liability insurance certificate</b> to ${esc(s.email)}.</p><p>You'll also be given a short site induction when you arrive.</p>`), { replyTo: s.email });
        return json({ ok: true });
      }
      default:
        return json({ error: "Unknown type" }, 400);
    }
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
