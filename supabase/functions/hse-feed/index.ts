// Latest HSE news for the scrolling strip, chosen for the client's sector.
// HSE's press feed isn't tagged by industry, so stories are matched by subject words,
// then topped up with HSE's own guidance pages for that sector. Cached for an hour.
import { cors, json } from "../_shared/util.ts";

type Item = { title: string; link: string; date?: string; tag: string };
const SECTORS: Record<string, { label: string; words: RegExp; guide: Item[] }> = {
  motor: {
    label: "Motor trade",
    words: /\b(garage|bodyshop|body shop|vehicle repair|vehicle recovery|motor trade|motor vehicle|tyres?|car wash|mechanics?|isocyanates?|paint spray\w*|spray paint\w*|MOT)\b/i,
    guide: [
      { tag: "Guidance", title: "Motor vehicle repair: HSE guidance for garages and bodyshops", link: "https://www.hse.gov.uk/mvr/" },
      { tag: "Guidance", title: "Isocyanates: protecting paint sprayers from occupational asthma", link: "https://www.hse.gov.uk/mvr/bodyshop/isocyanates.htm" },
    ],
  },
  health: {
    label: "Health and care",
    words: /\b(care home|hospice|hospital|nhs|nurse|nurses|nursing home|social care|care worker|patient|healthcare|health care|sharps|bed rail|residential care|domiciliary|people handling|hoist\w*|violence and aggression|legionella|scald\w*)\b/i,
    guide: [
      { tag: "Guidance", title: "Health and social care services: HSE guidance", link: "https://www.hse.gov.uk/healthservices/" },
      { tag: "Guidance", title: "Moving and handling people in health and social care", link: "https://www.hse.gov.uk/healthservices/moving-handling.htm" },
      { tag: "Guidance", title: "Sharps injuries in healthcare", link: "https://www.hse.gov.uk/healthservices/needlesticks/" },
    ],
  },
  construction: {
    label: "Construction",
    words: /\b(construction|building site|contractor|excavat\w*|trench|pipeline|utilit\w*|scaffold\w*|roof\w*|demolition|asbestos|fall from height|work at height|CDM|groundwork\w*|plant)\b/i,
    guide: [
      { tag: "Guidance", title: "Construction: HSE guidance and the CDM regulations", link: "https://www.hse.gov.uk/construction/" },
      { tag: "Guidance", title: "Excavations and buried services", link: "https://www.hse.gov.uk/construction/safetytopics/excavations.htm" },
    ],
  },
  hospitality: {
    label: "Hospitality",
    words: /\b(pub|hotel|restaurant|catering|kitchen|hospitality|bar|brewery|cellar|gas cylinder|food)\b/i,
    guide: [
      { tag: "Guidance", title: "Catering and hospitality: HSE guidance", link: "https://www.hse.gov.uk/catering/" },
    ],
  },
  manufacturing: {
    label: "Manufacturing",
    words: /\b(manufactur\w*|factory|machine\w*|machinery|textile\w*|mill|guarding|conveyor|production line|forklift|lift truck|warehouse|noise)\b/i,
    guide: [
      { tag: "Guidance", title: "Textiles industry: HSE guidance", link: "https://www.hse.gov.uk/textiles/" },
      { tag: "Guidance", title: "Work equipment and machinery safety", link: "https://www.hse.gov.uk/work-equipment-machinery/" },
    ],
  },
  general: {
    label: "HSE news",
    words: /./,
    guide: [{ tag: "Guidance", title: "HSE: health and safety made simple", link: "https://www.hse.gov.uk/simple-health-safety/" }],
  },
};

const fix = (s: string) => s.replace(/&#8217;/g, "’").replace(/&#8216;/g, "‘").replace(/&#8211;/g, "–").replace(/&#8220;|&#8221;/g, '"').replace(/&amp;|&#038;/g, "&");
function parse(xml: string) {
  const out: { title: string; link: string; date: string; text: string }[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const g = (t: string) => (m[1].match(new RegExp(`<${t}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`)) ?? [])[1]?.trim() ?? "";
    const cats = [...m[1].matchAll(/<category>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/category>/g)].map((c) => c[1]).join(" ");
    out.push({ title: fix(g("title")), link: g("link"), date: g("pubDate"), text: fix(`${g("title")} ${cats}`) });
  }
  return out;
}

let cache: { at: number; stories: ReturnType<typeof parse> } | null = null;
async function stories() {
  if (cache && Date.now() - cache.at < 3600_000) return cache.stories;
  const all: ReturnType<typeof parse> = [], seen = new Set<string>();
  for (const page of [1, 2, 3, 4]) {
    try {
      const r = await fetch(`https://press.hse.gov.uk/feed/${page > 1 ? `?paged=${page}` : ""}`, { headers: { "User-Agent": "BluejaiPortal/1.0" } });
      if (!r.ok) break;
      for (const s of parse(await r.text())) if (!seen.has(s.link)) { seen.add(s.link); all.push(s); }
    } catch (_) { break; }
  }
  if (all.length) cache = { at: Date.now(), stories: all };
  return all;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const key = new URL(req.url).searchParams.get("sector") ?? "general";
  const sec = SECTORS[key] ?? SECTORS.general;
  const news: Item[] = (await stories()).filter((s) => sec.words.test(s.text)).slice(0, 6).map((s) => ({ title: s.title, link: s.link, date: s.date, tag: sec.label }));
  return json({ sector: key, items: [...news, ...sec.guide] });
});
