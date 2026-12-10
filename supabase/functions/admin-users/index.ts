// Amie's user management: invite, change access, reset authenticator app, remove
import { admin, caller, callerProblem, cors, json, settings, layout, sendEmail, esc } from "../_shared/util.ts";

// Email with a 6-digit code and a plain link to the portal (no one-time link for scanners to use up)
function codeEmail(s: { url: string; name: string }, name: string, email: string, code: string, intro: string, title = "Your portal code") {
  const url = `${s.url}/?welcome=1&email=${encodeURIComponent(email)}`;
  return layout(title,
    `<p>Hello ${esc(name)},</p><p>${intro}</p>
     <p style="font-size:30px;font-weight:700;letter-spacing:6px;margin:18px 0;font-family:Menlo,Consolas,monospace">${esc(code)}</p>
     <p style="color:#56607a;font-size:13px">The code works once and expires in one hour. If it has expired, open the portal and tap "Send me a new code".</p>`,
    { text: "Open the portal", url });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  // Public: forgotten password. Emails a 6-digit code (never says whether the email has an account).
  const pre = await req.clone().json().catch(() => ({}));
  if (pre.action === "forgot") {
    const email = String(pre.email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Enter a valid email address" }, 400);
    const sbp = admin();
    const { data: prof } = await sbp.from("profiles").select("full_name").eq("email", email).maybeSingle();
    if (prof) {
      const s0 = await settings();
      const { data } = await sbp.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: `${s0.url}/?welcome=1` } });
      const code = data?.properties?.email_otp;
      if (code) await sendEmail([email], "Your portal code", codeEmail(s0, prof.full_name ?? "", email, code, "Use this code to choose a new password for your health and safety portal."), { replyTo: s0.email });
    }
    return json({ ok: true });
  }
  const me = await caller(req);
  if (!me) return json({ error: "Your sign-in could not be checked (" + callerProblem + "). Please sign out and sign in again." }, 401);
  if (me.role !== "adviser") return json({ error: "Only Amie can manage users" }, 403);
  if (me.aal !== "aal2") return json({ error: "Please sign out and sign in again with your authenticator code, then try again." }, 403);
  const sb = admin();
  const s = await settings();
  const b = await req.json().catch(() => ({}));

  try {
    if (b.action === "invite") {
      const email = String(b.email ?? "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Enter a valid email address" }, 400);
      if (!b.client_id) return json({ error: "Choose a client" }, 400);
      const { data: client } = await sb.from("clients").select("name").eq("id", b.client_id).single();
      // Create the login with a one-time link to set their password
      const { data, error } = await sb.auth.admin.generateLink({
        type: "invite", email, options: { redirectTo: `${s.url}/?welcome=1` },
      });
      if (error) {
        const taken = /already|registered|exists/i.test(error.message);
        return json({ error: taken ? "This email already has a portal login. Open them under Users and access and use \"Send password link\" instead." : error.message }, 400);
      }
      const uid = data.user!.id;
      const { error: pe } = await sb.from("profiles").update({
        full_name: b.full_name || email.split("@")[0], job_title: b.job_title || null, role: "client",
        client_id: b.client_id, access: ["admin", "download", "view", "level1"].includes(b.access) ? b.access : "download",
        site_ids: Array.isArray(b.site_ids) && b.site_ids.length ? b.site_ids : null,
        access_expires: b.access_expires || null, email,
      }).eq("id", uid);
      if (pe) return json({ error: pe.message }, 400);
      const emailed = await sendEmail([email], `Your ${client?.name ?? ""} health and safety portal`,
        codeEmail(s, b.full_name || "", email, data.properties!.email_otp,
          `${esc(s.name)} at Bluejai Safety Solutions has given you access to the <b>${esc(client?.name ?? "")}</b> health and safety file. Open the portal, type the code below, then choose your password. You'll then set up an authenticator app (such as Microsoft or Google Authenticator) on your phone, which gives you a code each time you sign in.`,
          "You're invited to your health and safety portal"), { replyTo: s.email });
      await sb.from("activity").insert({ client_id: b.client_id, actor: me.id, actor_name: me.full_name, text: `${me.full_name || "Amie"} invited ${b.full_name || email}` });
      return json({ ok: true, user_id: uid, emailed });
    }

    if (b.action === "resend") {
      const { data: p } = await sb.from("profiles").select("email, full_name, client_id").eq("id", b.user_id).single();
      if (!p) return json({ error: "User not found" }, 404);
      const { data, error } = await sb.auth.admin.generateLink({ type: "recovery", email: p.email, options: { redirectTo: `${s.url}/?welcome=1` } });
      if (error) return json({ error: error.message }, 400);
      const emailed = await sendEmail([p.email], "Your portal code",
        codeEmail(s, p.full_name ?? "", p.email, data.properties!.email_otp, "Use this code to set a new password for the health and safety portal."), { replyTo: s.email });
      return json({ ok: true, emailed });
    }

    if (b.action === "update") {
      const patch: Record<string, unknown> = {};
      for (const k of ["full_name", "job_title", "access", "site_ids", "access_expires"]) if (k in b) patch[k] = b[k] === "" ? null : b[k];
      if (patch.site_ids && !(patch.site_ids as unknown[]).length) patch.site_ids = null;
      const { error } = await sb.from("profiles").update(patch).eq("id", b.user_id).eq("role", "client");
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (b.action === "reset_mfa") {
      const { data } = await sb.auth.admin.mfa.listFactors({ userId: b.user_id });
      for (const f of data?.factors ?? []) await sb.auth.admin.mfa.deleteFactor({ userId: b.user_id, id: f.id });
      return json({ ok: true });
    }

    if (b.action === "remove") {
      const { data: p } = await sb.from("profiles").select("role").eq("id", b.user_id).single();
      if (p?.role === "adviser") return json({ error: "The adviser account can't be removed here" }, 400);
      const { error } = await sb.auth.admin.deleteUser(b.user_id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (b.action === "list_factors") {
      const out: Record<string, boolean> = {};
      for (const id of (b.user_ids ?? []) as string[]) {
        const { data } = await sb.auth.admin.mfa.listFactors({ userId: id });
        out[id] = (data?.factors ?? []).some((f: { status: string }) => f.status === "verified");
      }
      return json({ ok: true, factors: out });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
