// Staff read-and-sign links (no login needed). The link carries a private one-off token.
// GET ?t=TOKEN -> document title and a short-lived link to read it
// POST { t }   -> record the signature
import { admin, cors, json } from "../_shared/util.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = admin();
  const t = req.method === "GET" ? new URL(req.url).searchParams.get("t") : (await req.json().catch(() => ({}))).t;
  if (!t || !/^[a-f0-9]{20,64}$/.test(t)) return json({ ok: false }, 400);
  const { data: p } = await sb.from("signoff_people")
    .select("id, name, signed_at, signoffs(client_id, documents(title, storage_path, file_type), clients(name))")
    .eq("token", t).single();
  if (!p) return json({ ok: false }, 404);
  const so = (p as any).signoffs;
  if (req.method === "POST") {
    if (!p.signed_at) {
      await sb.from("signoff_people").update({ signed_at: new Date().toISOString() }).eq("id", p.id);
      await sb.from("activity").insert({ client_id: so.client_id, actor_name: p.name, text: `${p.name} read and signed ${so.documents?.title}` });
    }
    return json({ ok: true, signed: true });
  }
  let url = null;
  if (so.documents?.storage_path) {
    const { data } = await sb.storage.from("documents").createSignedUrl(so.documents.storage_path, 3600);
    url = data?.signedUrl ?? null;
  }
  return json({ ok: true, name: p.name, title: so.documents?.title, client: so.clients?.name, file_type: so.documents?.file_type, url, signed: !!p.signed_at });
});
