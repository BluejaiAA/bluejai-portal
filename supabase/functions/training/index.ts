// Online training courses: marks the final test on the server, records the attempt,
// issues the certificate and fills in the training matrix. Also emails people
// when courses are ticked onto their login.
//   POST { action: "submit", course_id, answers: number[] }
//   POST { action: "assigned", user_id, course_ids: string[] }
import { admin, caller, callerProblem, cors, esc, json, layout, sendEmail, settings } from "../_shared/util.ts";

const addMonths = (d: Date, m: number) => { const x = new Date(d); x.setMonth(x.getMonth() + m); return x; };
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

function certRef(code: string) {
  const prefix = (code.split("-")[0] || "BJ").replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 6) || "BJ";
  const ymd = isoDate(new Date()).replace(/-/g, "");
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const rnd = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => abc[b % abc.length]).join("");
  return `${prefix}-${ymd}-${rnd}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const me = await caller(req);
  if (!me) return json({ error: "Your sign-in could not be checked (" + callerProblem + "). Please sign out and sign in again." }, 401);
  if (me.aal !== "aal2") return json({ error: "Please sign out and sign in again with your authenticator code, then try again." }, 403);
  const b = await req.json().catch(() => ({}));
  const sb = admin();
  const isAdviser = me.role === "adviser";

  try {
    // ---------------- mark a final test ----------------
    if (b.action === "submit") {
      const { data: course } = await sb.from("elearning").select("*").eq("id", b.course_id).single();
      if (!course) return json({ error: "Course not found" }, 404);
      const { data: key } = await sb.from("elearning_keys").select("*").eq("course_id", course.id).single();
      if (!key || !Array.isArray(key.answers) || !key.answers.length) return json({ error: "This course has no answer key yet. Please tell Amie." }, 400);
      const answers: unknown[] = Array.isArray(b.answers) ? b.answers : [];
      if (answers.length !== key.answers.length || answers.some((a) => a === null || a === undefined || a === "")) {
        return json({ error: "Please answer every question first." }, 400);
      }
      const results = key.answers.map((k: { a: number; e?: string }, i: number) => ({ ok: Number(answers[i]) === Number(k.a), e: k.e ?? "" }));
      const score = results.filter((r: { ok: boolean }) => r.ok).length, total = results.length;
      const passMark = course.pass_mark || Math.ceil(total * 0.8);
      const passed = score >= passMark;

      // Amie previewing: mark it but record nothing
      if (isAdviser) {
        return json({ ok: true, preview: true, score, total, pass_mark: passMark, passed,
          results: results.map((r: { ok: boolean; e: string }, i: number) => ({ ...r, a: key.answers[i].a })) });
      }

      // A learner: the course must be on their login and every module finished
      const { data: asg } = await sb.from("elearning_assignments").select("id, client_id").eq("user_id", me.id).eq("course_id", course.id).maybeSingle();
      if (!asg || asg.client_id !== me.client_id || course.status !== "published") return json({ error: "This course isn't on your login. Ask your manager to add it." }, 403);
      const mods = Array.isArray(course.content?.modules) ? course.content.modules.length : 0;
      const { data: prog } = await sb.from("elearning_progress").select("modules").eq("user_id", me.id).eq("course_id", course.id).maybeSingle();
      const m = (prog?.modules ?? {}) as Record<string, { watched?: boolean; game?: boolean }>;
      const done = Array.from({ length: mods }, (_, i) => m[String(i)]?.watched && (m[String(i)]?.game || !course.content.modules[i]?.game)).every(Boolean);
      if (!done) return json({ error: "Please finish every module before the final test." }, 400);

      await sb.from("elearning_attempts").insert({ client_id: me.client_id, user_id: me.id, course_id: course.id, version: course.version, score, total, passed });

      let certificate = null;
      if (passed) {
        const { data: cl } = await sb.from("clients").select("name").eq("id", me.client_id).single();
        const today = new Date(), refresher = addMonths(today, course.refresher_months || 12);
        const { data: prof } = await sb.from("profiles").select("full_name, email, job_title, site_ids").eq("id", me.id).single();
        const name = (prof?.full_name || me.full_name || me.email).trim();
        const row = { ref: certRef(course.code), client_id: me.client_id, user_id: me.id, course_id: course.id, course_title: course.title, course_code: course.code,
          version: course.version, learner_name: name, client_name: cl?.name ?? null, score, total, pass_mark: passMark,
          passed_on: isoDate(today), refresher_on: isoDate(refresher) };
        const { data: cert, error: ce } = await sb.from("elearning_certificates").insert(row).select().single();
        if (ce) throw ce;
        certificate = cert;

        // Fill in the training matrix: find (or add) the person and the course column
        try {
          const email = (prof?.email || me.email || "").toLowerCase();
          const { data: staffRows } = await sb.from("staff").select("id, email, name").eq("client_id", me.client_id);
          let st = (staffRows ?? []).find((s) => email && (s.email ?? "").toLowerCase() === email)
            ?? (staffRows ?? []).find((s) => s.name.trim().toLowerCase() === name.toLowerCase());
          if (!st) {
            const { data: ns } = await sb.from("staff").insert({ client_id: me.client_id, name, email: email || null, job_role: prof?.job_title ?? null,
              site_id: prof?.site_ids?.length === 1 ? prof.site_ids[0] : null }).select("id, email, name").single();
            st = ns!;
          }
          const colName = course.matrix_name || course.title;
          const { data: cols } = await sb.from("courses").select("id, client_id, name").or(`client_id.is.null,client_id.eq.${me.client_id}`);
          let col = (cols ?? []).find((c) => c.name.trim().toLowerCase() === colName.trim().toLowerCase());
          if (!col) col = (await sb.from("courses").insert({ client_id: me.client_id, name: colName, sort: 40 }).select("id, client_id, name").single()).data!;
          await sb.from("training").upsert({ client_id: me.client_id, staff_id: st.id, course_id: col.id, completed_on: row.passed_on, expires_on: row.refresher_on },
            { onConflict: "staff_id,course_id" });
          await sb.from("activity").insert({ client_id: me.client_id, actor: me.id, actor_name: name, text: `${name} passed ${course.title} (${score}/${total})` });
        } catch (e) { console.log("matrix update failed", e); }
      }
      return json({ ok: true, score, total, pass_mark: passMark, passed, certificate,
        // Wrong answers show their explanation; the right option is shown only after a pass
        results: results.map((r: { ok: boolean; e: string }, i: number) => passed ? { ...r, a: key.answers[i].a } : r) });
    }

    // ---------------- email someone about new courses ----------------
    if (b.action === "assigned") {
      const { data: who } = await sb.from("profiles").select("id, email, full_name, client_id").eq("id", b.user_id).single();
      if (!who) return json({ error: "Not found" }, 404);
      const canManage = isAdviser || (me.client_id === who.client_id && me.access === "admin");
      if (!canManage) return json({ error: "Not allowed" }, 403);
      const ids: string[] = Array.isArray(b.course_ids) ? b.course_ids.slice(0, 50) : [];
      const { data: asg } = await sb.from("elearning_assignments").select("course_id, due_on, elearning(title, duration_minutes)").eq("user_id", who.id).in("course_id", ids);
      if (!asg?.length || !who.email) return json({ ok: true, sent: 0 });
      const s = await settings();
      const list = asg.map((a: any) => `<li><b>${esc(a.elearning?.title)}</b>${a.elearning?.duration_minutes ? `, about ${a.elearning.duration_minutes} minutes` : ""}${a.due_on ? `, please finish by ${new Date(a.due_on).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}` : ""}</li>`).join("");
      const ok = await sendEmail([who.email], asg.length === 1 ? `New training for you: ${(asg[0] as any).elearning?.title}` : `You have ${asg.length} new training courses`,
        layout("You have new training", `<p>Hello ${esc((who.full_name || "").split(" ")[0] || "there")},</p><p>${asg.length === 1 ? "A course has" : "Some courses have"} been added to your health and safety portal:</p><ul>${list}</ul><p>Sign in and open <b>My training</b>. Each course has short videos and games, then a final test. Your certificate is ready as soon as you pass.</p>`,
          { text: "Open my training", url: `${s.url}/#mytraining` }), { replyTo: s.email });
      return json({ ok: true, sent: ok ? 1 : 0 });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.log("training error", e);
    return json({ error: (e as Error)?.message ?? "Something went wrong" }, 500);
  }
});
