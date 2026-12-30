#!/usr/bin/env node
// GREEN FAD — Audit SEO automatisé (GF-SEO-001)
// Crawle un site GREEN FAD (local ou production) et vérifie :
//   1. Toutes les URL du sitemap répondent 200 (ou redirection maîtrisée)
//   2. Tous les liens internes pointent vers des pages existantes (aucun 404)
//   3. Chaque page indexable : title, meta description, canonical, h1 unique,
//      lang, robots, og:title/og:description, JSON-LD valides
//   4. robots.txt, rss.xml, sitemap.xml valides ; llms.txt présent
//   5. Doublons de titres / descriptions
//   6. Cohérence de l'identité produits (GF-SEO-004 : canon éditorial — onze
//      produits au catalogue, cinq plateformes en production) sur les pages clés
// Usage : node scripts/seo-audit.mjs http://localhost:8788 [--json out.json] [--full]
import { argv, exit } from "node:process";

const baseArg = argv.find((a) => /^https?:\/\//.test(a)) || "http://localhost:8788";
const BASE = baseArg.replace(/\/$/, "");
const jsonOut = argv.includes("--json") ? argv[argv.indexOf("--json") + 1] : null;
const FULL = argv.includes("--full");

const problems = [];
const pages = new Map(); // path → audit
let fetched = 0;

const SKIP_EXT = /\.(css|js|mjs|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|eot|pdf|mp4|webm|mp3|zip|apk|xml|txt|webmanifest|map)$/i;

async function get(path, { redirect = "follow" } = {}) {
  fetched++;
  const res = await fetch(BASE + path, { redirect, headers: { "user-agent": "GF-SEO-Audit/1.0 (+audit interne)" } });
  return res;
}

function dec(s) {
  return String(s || "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
}
function tag(html, name, attr = null) {
  const re = attr
    ? new RegExp(`<${name}[^>]*${attr}=["']([^"']*)["'][^>]*>`, "i")
    : new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i");
  const m = html.match(re);
  return m ? dec(m[1]).trim() : null;
}
function metaContent(html, name) {
  return tag(html, "meta", name === "description" ? "name" : "name") && (html.match(new RegExp(`<meta[^>]+name="${name}"[^>]+content="([^"]*)"`, "i")) || html.match(new RegExp(`<meta[^>]+content="([^"]*)"[^>]+name="${name}"`, "i")))?.[1] || null;
}

async function auditPage(path, { fromSitemap = false } = {}) {
  if (pages.has(path)) return pages.get(path);
  const info = { path, status: 0, title: null, desc: null, canonical: null, robots: null, h1: 0, jsonLd: 0, jsonLdBad: 0, lang: null, noAltImgs: 0, links: [], hreflang: [], redirect: null, fromSitemap };
  pages.set(path, info);
  try {
    let res = await get(path, { redirect: "manual" });
    // Redirection : on vérifie que la cible résout (1 saut), puis on n'analyse pas la page
    // (ce n'est pas du contenu — le crawl de la cible se fait par ses propres liens).
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location") || "";
      if (loc && !loc.startsWith("http") && !loc.startsWith("//")) {
        const target = loc.split("#")[0];
        const tres = await get(target);
        if (tres.status >= 400) problems.push(`MAJEUR: redirection ${path} → ${target} cassée (HTTP ${tres.status})`);
        info.redirect = target;
        info.status = res.status;
        return info;
      }
      info.status = res.status;
      return info;
    }
    // Suivi automatique pour les autres cas (ex. assets)
    if (res.status >= 400 || res.status === 0) { info.status = res.status; return info; }
    info.status = res.status;
    if (SKIP_EXT.test(path)) { return info; }
    const html = await res.text();
    info.title = tag(html, "title");
    info.desc = metaContent(html, "description");
    info.canonical = (html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) || html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i))?.[1] || null;
    info.robots = metaContent(html, "robots") || "index,follow (défaut)";
    info.lang = html.match(/<html[^>]+lang=["']([^"']+)["']/i)?.[1] || null;
    info.h1 = (html.match(/<h1[\s>]/gi) || []).length;
    info.jsonLd = (html.match(/<script[^>]+application\/ld\+json/gi) || []).length;
    info.jsonLdBad = 0;
    for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      try { JSON.parse(m[1]); } catch { info.jsonLdBad++; }
    }
    info.hreflang = [...html.matchAll(/<link[^>]+hreflang=["']([^"']+)["']/gi)].map((x) => x[1]);
    info.noAltImgs = [...html.matchAll(/<img((?:(?!alt=)[^>])*)>/gi)].length;
    // /cdn-cgi/* : chemins d'infrastructure Cloudflare (ex. obfuscation des emails)
    // injectés à la volée dans le HTML servi — pas des liens du site, hors périmètre.
    info.links = [...html.matchAll(/href=["'](\/[^"'#?]*)["']/g)].map((m) => m[1]).filter((l) => !SKIP_EXT.test(l) && !l.startsWith("/admin") && !l.startsWith("/cdn-cgi/"));
  } catch (e) {
    info.error = String(e.message || e);
  }
  return info;
}

// ---------- 1. Sitemap ----------
let sitemapUrls = [];
const sitemapRes = await get("/sitemap.xml");
if (sitemapRes.status !== 200) problems.push(`CRITIQUE: /sitemap.xml → HTTP ${sitemapRes.status}`);
else {
  const xml = await sitemapRes.text();
  // Le sitemap contient des URL absolues (site_url de la base) — on ne garde que le chemin
  sitemapUrls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => {
    try { return new URL(m[1]).pathname || "/"; } catch { return m[1]; }
  });
  if (!/<urlset/.test(xml)) problems.push("CRITIQUE: sitemap.xml mal formé (pas de <urlset>)");
}

// ---------- 2. Pages du sitemap ----------
for (const u of sitemapUrls) await auditPage(u || "/", { fromSitemap: true });

// ---------- 3. Liens internes depuis chaque page crawlée ----------
let frontier = [...pages.values()].flatMap((p) => p.links || []);
let guard = 0;
while (frontier.length && guard < 4000) {
  const next = [...new Set(frontier)];
  frontier = [];
  for (const l of next) {
    if (pages.has(l)) continue;
    if (guard++ > 4000) break;
    const info = await auditPage(l);
    frontier.push(...(info.links || []));
  }
  frontier = frontier.filter((l) => !pages.has(l));
}

// ---------- 4. Fichiers SEO ----------
const robotsRes = await get("/robots.txt");
if (robotsRes.status !== 200) problems.push("CRITIQUE: /robots.txt absent");
else {
  const r = await robotsRes.text();
  for (const s of ["sitemap.xml", "sitemap-videos.xml", "sitemap-images.xml"]) {
    if (!r.includes(s)) problems.push(`MAJEUR: ${s} non déclaré dans robots.txt`);
  }
  // Analyse par groupes : CRITIQUE seulement si le groupe générique User-agent: *
  // contient Disallow: / (blocage total). Les Disallow: / ciblant des agents
  // précis (ex. bloc « Cloudflare Managed Content ») sont analysés séparément.
  const groups = r.split(/(?=user-agent:)/i).map((g) => g.toLowerCase());
  const generic = groups.find((g) => /user-agent:\s*\*/.test(g));
  if (generic && /disallow:\s*\/\s*$/im.test(generic)) problems.push("CRITIQUE: robots.txt bloque tout le site (Disallow: / dans le groupe User-agent: *)");
  // Crawlers IA : détecter un blocage au niveau de l'edge (Cloudflare) alors que
  // la politique applicative (ce dépôt) les autorise — action fondateur dashboard.
  const AI_AGENTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Perplexity-User", "Google-Extended", "CCBot", "Amazonbot", "Bytespider", "DuckAssistBot", "meta-externalagent"];
  const blockedAI = AI_AGENTS.filter((a) => {
    const grp = groups.find((g) => g.includes(`user-agent: ${a.toLowerCase()}`) || g.includes(`user-agent:${a.toLowerCase()}`));
    if (!grp) return false;
    const hasDisallowAll = /(^|\n)disallow:\s*\/\s*(\n|$)/.test(grp);
    const hasAllowAll = /(^|\n)allow:\s*\/\s*(\n|$)/.test(grp);
    return hasDisallowAll && !hasAllowAll;
  });
  if (blockedAI.length) problems.push(`MAJEUR (ACTION FONDATEUR, pas un défaut de code): ${blockedAI.length} crawlers IA bloqués dans le robots.txt servi (${blockedAI.slice(0, 5).join(", ")}…) — bloc injecté par le réglage Cloudflare « AI bots » du domaine, qui surcharge la politique applicative. Désactivation: dashboard Cloudflare → Security → Bots.`);
}
const llmsRes = await get("/llms.txt");
if (llmsRes.status !== 200) problems.push("MINEUR: /llms.txt absent (compréhension par les moteurs IA)");
const rssRes = await get("/rss.xml");
if (rssRes.status === 200) {
  const rss = await rssRes.text();
  if (!/<language>/i.test(rss)) problems.push("MINEUR: rss.xml sans balise <language>");
} else problems.push(`MINEUR: /rss.xml → HTTP ${rssRes.status}`);

// ---------- 5. Analyse par page ----------
const seenTitles = new Map(), seenDescs = new Map(), seenCanonicals = new Map();
for (const p of pages.values()) {
  const isHtml = !SKIP_EXT.test(p.path);
  if (!isHtml) {
    if (p.status === 404) problems.push(`MAJEUR: fichier référencé introuvable ${p.path} (HTTP 404)`);
    continue;
  }
  if (p.fromSitemap && p.status !== 200) problems.push(`CRITIQUE: URL sitemap ${p.path} → HTTP ${p.status}`);
  if (!p.fromSitemap && p.status === 404) {
    const referrers = [...pages.values()].filter((x) => (x.links || []).includes(p.path)).map((x) => x.path);
    problems.push(`CRITIQUE: lien interne cassé → ${p.path} (404) — pointé depuis: ${[...new Set(referrers)].slice(0, 4).join(", ") || "?"}`);
  }
  if (p.status === 200 && isHtml) {
    if (!p.title) problems.push(`MAJEUR: <title> absent ${p.path}`);
    else {
      if (p.title.length > 65) problems.push(`MINEUR: title > 65 caractères (${p.title.length}) ${p.path}`);
      const tKey = p.title.toLowerCase();
      if (seenTitles.has(tKey) && seenTitles.get(tKey) !== p.path) problems.push(`MAJEUR: title dupliqué « ${p.title.slice(0, 50)} » : ${seenTitles.get(tKey)} et ${p.path}`);
      seenTitles.set(tKey, p.path);
    }
    if (!p.desc) problems.push(`MAJEUR: meta description absente ${p.path}`);
    else {
      if (p.desc.length > 175) problems.push(`MINEUR: description > 175 caractères (${p.desc.length}) ${p.path}`);
      if (p.desc.length < 70) problems.push(`MINEUR: description courte (<70) ${p.path}`);
      const dKey = p.desc.toLowerCase();
      if (seenDescs.has(dKey) && seenDescs.get(dKey) !== p.path) problems.push(`MINEUR: description dupliquée ${p.path} = ${seenDescs.get(dKey)}`);
      seenDescs.set(dKey, p.path);
    }
    if (!p.canonical) problems.push(`MAJEUR: canonical absent ${p.path}`);
    else {
      const c = (() => { try { return new URL(p.canonical).pathname; } catch { return p.canonical.replace(BASE, ""); } })();
      if (c !== p.path) problems.push(`MAJEUR: canonical ≠ URL (${p.canonical} vs ${p.path})`);
      if (seenCanonicals.has(p.canonical) && seenCanonicals.get(p.canonical) !== p.path) problems.push(`MAJEUR: canonical dupliqué ${p.canonical} → ${p.path} et ${seenCanonicals.get(p.canonical)}`);
      seenCanonicals.set(p.canonical, p.path);
    }
    if (p.h1 === 0) problems.push(`MAJEUR: aucun <h1> ${p.path}`);
    if (p.h1 > 1) problems.push(`MAJEUR: ${p.h1} <h1> (un seul attendu) ${p.path}`);
    if (p.lang !== "fr" && !p.path.startsWith("/en")) problems.push(`MINEUR: lang="${p.lang}" inattendu ${p.path}`);
    if (p.jsonLdBad) problems.push(`MAJEUR: ${p.jsonLdBad} JSON-LD invalides ${p.path}`);
    if (p.noAltImgs > 0) problems.push(`MINEUR: ${p.noAltImgs} images sans alt ${p.path}`);
    if (/noindex/i.test(p.robots || "") && p.fromSitemap) problems.push(`MAJEUR: URL sitemap marquée noindex ${p.path}`);
  }
}

// ---------- 5bis. Cohérence identité produits (GF-SEO-004) ----------
// Canon éditorial (source de vérité : table products du seed éditorial) :
// ONZE produits au catalogue, dont CINQ plateformes en production — QRFAD,
// FAD CARD, TILE, CLOUDAf, PAYGFAD (WARIPAY reste au catalogue, « bientôt
// disponible »). Une page clé qui affirme un autre décompte, ou qui omet une
// plateforme en production, rend l'identité de l'entreprise ambiguë pour les
// moteurs de recherche comme pour les moteurs de réponse IA.
const CATALOG_COUNT = 11;
const PRODUCTION_PLATFORMS = [
  { name: "QRFAD", spellings: ["qrfad"] },
  { name: "FAD CARD", spellings: ["fadcard", "fad card"] },
  { name: "TILE", spellings: ["tile"] },
  { name: "CLOUDAf", spellings: ["cloudaf"] },
  { name: "PAYGFAD", spellings: ["paygfad"] },
];
const NUM_WORDS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12 };
const ECOSYSTEM_PAGES = ["/", "/p/entreprise", "/produits"];
const COUNT_PAGES = [...ECOSYSTEM_PAGES, "/realisations", "/ressources", "/faq"];
for (const path of COUNT_PAGES) {
  const res = await get(path);
  if (res.status !== 200) { problems.push(`MINEUR: page canon produits inaccessible ${path} (HTTP ${res.status}) — contrôle GF-SEO-004 non exécuté`); continue; }
  const info = pages.get(path);
  const raw = await res.text();
  const body = dec(raw.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
  const full = `${(info && info.title) || ""} ${(info && info.desc) || ""} ${body}`;
  if (ECOSYSTEM_PAGES.includes(path)) {
    const low = full.toLowerCase();
    const missing = PRODUCTION_PLATFORMS.filter((p) => !p.spellings.some((s) => new RegExp(`\\b${s}\\b`).test(low)));
    if (missing.length) problems.push(`MAJEUR: ${path} omet ${missing.length} plateforme(s) en production (${missing.map((m) => m.name).join(", ")}) — identité produit ambiguë pour les moteurs (GF-SEO-004)`);
  }
  for (const m of full.matchAll(/\b(\d+|onze|dix|neuf|huit|sept|six|cinq|quatre|trois|deux|une?)\s+(produits|plateformes)\b/gi)) {
    const before = full.slice(Math.max(0, m.index - 2), m.index);
    if (/^[dln]['\u2019]$/.test(before)) continue; // « d'une plateforme », « l'une des plateformes » : pas des décomptes
    const n = /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : NUM_WORDS[m[1].toLowerCase()];
    if (!n || n > 20) continue; // « catalogue de 100 produits » (cas d'usage produit) : pas une affirmation d'identité
    const kind = m[2].toLowerCase();
    const expected = kind === "produits" ? CATALOG_COUNT : PRODUCTION_PLATFORMS.length;
    if (n !== expected) problems.push(`MAJEUR: ${path} affirme « ${m[0].trim()} » — le canon éditorial est : ${expected} ${kind} (GF-SEO-004)`);
  }
}

// ---------- Rapport ----------
const ok200 = [...pages.values()].filter((p) => p.status === 200).length;
const counts = problems.reduce((acc, p) => { const k = p.split(":")[0]; acc[k] = (acc[k] || 0) + 1; return acc; }, {});
console.log(`\n══════════ AUDIT SEO ${BASE} ══════════`);
console.log(`Pages/files crawlés : ${pages.size} (200 OK : ${ok200}) — requêtes : ${fetched}`);
console.log(`URLs sitemap : ${sitemapUrls.length}`);
console.log(`Problèmes : ${problems.length} —`, JSON.stringify(counts));
console.log("────────────────────────────────────────");
for (const pr of problems) console.log(pr);
if (FULL) { console.log("── Pages ──"); for (const p of pages.values()) console.log(`${p.status} ${p.path} | h1=${p.h1} ld=${p.jsonLd} | ${(p.title || "").slice(0, 60)}`); }
if (jsonOut) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(jsonOut, JSON.stringify({ base: BASE, date: new Date().toISOString(), sitemapUrls: sitemapUrls.length, crawled: pages.size, problems, pages: [...pages.values()] }, null, 2));
  console.log(`→ rapport JSON : ${jsonOut}`);
}
exit(problems.some((p) => p.startsWith("CRITIQUE")) ? 2 : problems.length ? 1 : 0);
