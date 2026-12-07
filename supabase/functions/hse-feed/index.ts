// Latest HSE news for the scrolling strip, from HSE's own media centre feeds.
// Motor vehicle repair stories first, then general HSE news. Cached for an hour.
import { cors, json } from "../_shared/util.ts";

let cache: { at: number; items: unknown[] } | null = null;
const FEEDS = ["https://press.hse.gov.uk/tag/motor-vehicle-repair/feed/", "https://press.hse.gov.uk/feed/"];

function parse(xml: string) {
  const out: { title: string; link: string; date: string }[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const g = (t: string) => (m[1].match(new RegExp(`<${t}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`)) ?? [])[1]?.trim() ?? "";
    const title = g("title").replace(/&#8217;/g, "’").replace(/&#8216;/g, "‘").replace(/&#8211;/g, "–").replace(/&amp;/g, "&").replace(/&#038;/g, "&");
    out.push({ title, link: g("link"), date: g("pubDate") });
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (cache && Date.now() - cache.at < 3600_000) return json({ items: cache.items });
  const seen = new Set<string>(); const items: unknown[] = [];
  for (const [i, f] of FEEDS.entries()) {
    try {
      const r = await fetch(f, { headers: { "User-Agent": "BluejaiPortal/1.0" } });
      if (!r.ok) continue;
      for (const it of parse(await r.text()).slice(0, i === 0 ? 4 : 6)) {
        if (seen.has(it.link)) continue; seen.add(it.link);
        items.push({ ...it, tag: i === 0 ? "Motor trade" : "HSE news" });
      }
    } catch (_) { /* ignore a failed feed */ }
  }
  cache = { at: Date.now(), items };
  return json({ items });
});
