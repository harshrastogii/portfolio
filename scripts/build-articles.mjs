/* ============================================================================
   build-articles.mjs
   Converts every Markdown file in articles/posts/*.md into a styled article
   page (using _article.template.html) AND regenerates assets/articles-data.js
   so the homepage teaser, library grid, filters, and related-suggestions all
   update automatically. No database. Runs on `npm run build` (Vercel).

   To publish: drop a .md file in articles/posts/ with frontmatter, commit.
============================================================================ */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import matter from "gray-matter";
import { marked } from "marked";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const POSTS_DIR = join(ROOT, "articles", "posts");
const OUT_DIR = join(ROOT, "articles");
const TEMPLATE = join(ROOT, "articles", "_article.template.html");
const DATA_OUT = join(ROOT, "assets", "articles-data.js");
const SITE = "https://harshrastogi.au"; // <- change if your domain differs

/* ---------------------------------------------------------------------------
   Link-preview cards.

   Every project, article and the About page has its own 1200x630 card, named
   in its og:image tag, so a shared link shows that page's title and finding
   rather than the generic site card. The build only decides what each card
   says: it writes the list to scripts/og-cards.json, and
   scripts/og-cards.py draws them (Pillow and the site's fonts are local
   tools, so Vercel's build needs neither). A card's filename carries a hash
   of its text; until the matching card has been drawn, the page falls back
   to the generic card, so a shared link never shows out-of-date text.
--------------------------------------------------------------------------- */
const OG_DIR = join(ROOT, "assets", "og");
const OG_DESIGN = "v2";              // change when the card design changes, to redraw every card
const ogCards = [];
function ogCard(name, card) {
  const hash = createHash("sha1").update(JSON.stringify([OG_DESIGN, card])).digest("hex").slice(0, 8);
  const file = `${name}-${hash}.jpg`;
  ogCards.push({ file, ...card });
  return existsSync(join(OG_DIR, file))
    ? { url: `${SITE}/assets/og/${file}`, w: "1200", h: "630" }
    : { url: `${SITE}/assets/og-card.jpg`, w: "1200", h: "627" };
}
const longDate = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// reading time: ~220 wpm from the rendered text
function readingMins(html) {
  const words = html.replace(/<[^>]+>/g, " ").trim().split(/\s+/).length;
  return Math.max(1, Math.round(words / 220));
}
function esc(s = "") {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
// gray-matter parses an unquoted YAML date into a Date object; normalize to
// an ISO 'YYYY-MM-DD' string regardless of whether it came in as Date or text.
function toISODate(v) {
  if (v instanceof Date) {
    return new Date(v.getTime() - v.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  return String(v).slice(0, 10);
}

/* ---------------------------------------------------------------------------
   Shared partials.

   The nav and the shared part of the footer used to be copied by hand into
   every page, so one change (a new email address, say) meant four edits and a
   chance to miss one. They now live once in partials/*.html, and every page
   marks where each goes:

     <!-- PARTIAL:nav current="/articles" -->
     ...filled in by the build...
     <!-- /PARTIAL:nav -->

   The build replaces whatever sits between a pair of markers with the named
   partial, so edit partials/, never the copies. Attributes on the opening
   marker fill {{name}} slots in the partial; `current` is special and marks
   the links that point at it with aria-current="page". The markers stay in
   place, which keeps this idempotent like everything else here.

   This runs first: the article template is one of the pages it fills, and
   the template has to be current before any post is rendered through it.
--------------------------------------------------------------------------- */
const PARTIALS_DIR = join(ROOT, "partials");
const PROJECTS_DIR = join(ROOT, "projects");
const PROJECT_POSTS = join(PROJECTS_DIR, "posts");
const PROJECT_TEMPLATE = join(PROJECTS_DIR, "_project.template.html");

const PARTIAL_PAGES = [
  join(ROOT, "index.html"),
  join(ROOT, "about.html"),
  join(ROOT, "apps.html"),
  join(ROOT, "projects", "index.html"),
  join(ROOT, "404.html"),
  join(ROOT, "subscribe.html"),
  join(ROOT, "articles", "index.html"),
  TEMPLATE,
  PROJECT_TEMPLATE,
];

function renderPartial(name, attrString, page) {
  const file = join(PARTIALS_DIR, `${name}.html`);
  if (!existsSync(file)) throw new Error(`${basename(page)}: no partial named "${name}" (looked for partials/${name}.html)`);
  const attrs = {};
  for (const [, k, v] of attrString.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[k] = v;

  let html = readFileSync(file, "utf8").replace(/\{\{([a-z][\w-]*)\}\}/g, (whole, key) => {
    if (!(key in attrs)) throw new Error(`${basename(page)}: partial "${name}" needs ${key}="…" on its marker`);
    return attrs[key];
  });
  if (attrs.current) {
    html = html.replaceAll(`href="${attrs.current}"`, `href="${attrs.current}" aria-current="page"`);
  }
  return html.endsWith("\n") ? html : html + "\n";
}

let partialPages = 0;
for (const page of PARTIAL_PAGES) {
  if (!existsSync(page)) continue;
  const before = readFileSync(page, "utf8");
  const after = before.replace(
    /(<!-- PARTIAL:([\w-]+)((?:\s+[\w-]+="[^"]*")*)\s*-->\n)[\s\S]*?([ \t]*<!-- \/PARTIAL:\2 -->)/g,
    (whole, open, name, attrs, close) => open + renderPartial(name, attrs, page) + close
  );
  if (after !== before) { writeFileSync(page, after); partialPages++; }
}
console.log(`Filled partials in ${partialPages} page(s)`);

/* ---------------------------------------------------------------------------
   Project metadata is read first: articles list related projects under
   "From the work", and project pages list "More work", from the same rows.
--------------------------------------------------------------------------- */
const projects = [];
if (existsSync(PROJECT_POSTS)) {
  for (const file of readdirSync(PROJECT_POSTS).filter((f) => f.endsWith(".md"))) {
    const slug = basename(file, ".md");
    const { data, content } = matter(readFileSync(join(PROJECT_POSTS, file), "utf8"));
    // code is required: every project list (the homepage, "More work",
    // "From the work") shows it, and a blank one leaves a gap in the column
    for (const k of ["title", "dek", "order", "pill", "code"]) {
      if (data[k] === undefined || data[k] === "") throw new Error(`projects/posts/${file}: missing frontmatter "${k}"`);
    }
    projects.push({ slug, data, body: marked.parse(content) });
  }
  projects.sort((a, b) => a.data.order - b.data.order);
}
const projectBySlug = new Map(projects.map((p) => [p.slug, p]));
// apps have a write-up like any project, but are listed on /apps instead
const isApp = (p) => p.data.kind === "app";
const work = projects.filter((p) => !isApp(p));
const apps = projects.filter(isApp);

const pill = (d) => `<span class="pill${d.live ? " is-live" : ""}">${esc(d.pill)}</span>`;
const projectRow = (q) =>
  `        <a class="index__row" href="/projects/${q.slug}">\n` +
  `          <span class="index__num">${esc(q.data.code || "")}</span>\n` +
  `          <span class="index__name">${esc(q.data.title)} ${pill(q.data)}</span>\n` +
  `          <span class="index__note">${esc(q.data.dek)}</span>\n` +
  `          <span class="index__go">Read &rarr;</span>\n` +
  `        </a>`;

if (!existsSync(POSTS_DIR)) { mkdirSync(POSTS_DIR, { recursive: true }); }
const tpl = readFileSync(TEMPLATE, "utf8");

const files = readdirSync(POSTS_DIR).filter((f) => f.endsWith(".md"));
const articles = [];
const articleBodies = new Map();       // slug -> rendered HTML, for the RSS feed

for (const file of files) {
  const slug = basename(file, ".md");
  const raw = readFileSync(join(POSTS_DIR, file), "utf8");
  const { data, content } = matter(raw);

  // required frontmatter
  for (const k of ["title", "dek", "date"]) {
    if (!data[k]) throw new Error(`${file}: missing frontmatter "${k}"`);
  }
  const tags = (data.tags || []).map((t) => String(t).toUpperCase());
  const bodyHtml = marked.parse(content);
  const mins = data.read_mins || readingMins(bodyHtml);
  articleBodies.set(slug, bodyHtml);

  articles.push({
    slug,
    title: data.title,
    dek: data.dek,
    date: toISODate(data.date),
    tags,
    readMins: mins,
    featured: !!data.featured,
  });

  // "From the work": the projects the article names in its frontmatter
  // (projects: [slug, ...]), or the three featured projects if it names none
  const picks = (data.projects || []).map((s) => {
    if (!projectBySlug.has(s)) throw new Error(`${file}: projects lists "${s}", which has no projects/posts/${s}.md`);
    return projectBySlug.get(s);
  });
  const related = (picks.length ? picks : work.slice(0, 3)).map(projectRow).join("\n\n");

  const og = ogCard(`article-${slug}`, { kicker: `Writing · ${longDate(toISODate(data.date))}`, title: data.title, dek: data.dek });

  // fill the template
  const canonical = `${SITE}/articles/${slug}`;
  let page = tpl
    .replace("{{PROJECTS}}", () => related)
    .replaceAll("{{OG_IMAGE}}", og.url)
    .replaceAll("{{OG_W}}", og.w)
    .replaceAll("{{OG_H}}", og.h)
    .replaceAll("{{SLUG}}", esc(slug))
    .replaceAll("{{TITLE}}", esc(data.title))
    .replaceAll("{{DEK}}", esc(data.dek))
    .replaceAll("{{DATE}}", toISODate(data.date))
    .replaceAll("{{CANONICAL}}", canonical)
    .replaceAll("{{BODY}}", bodyHtml);

  writeFileSync(join(OUT_DIR, `${slug}.html`), page);
  console.log(`  ✓ ${slug}.html  (${mins} min)`);
}

// regenerate the data layer the front-end already reads
articles.sort((a, b) => b.date.localeCompare(a.date));
const dataJs =
  `/* AUTO-GENERATED by scripts/build-articles.mjs — do not edit by hand.\n` +
  `   Edit articles in articles/posts/*.md and run \`npm run build\`. */\n` +
  `window.ARTICLES = ${JSON.stringify(articles, null, 2)};\n\n` +
  readFileSync(join(__dirname, "_articleutils.js"), "utf8");

writeFileSync(DATA_OUT, dataJs);
console.log(`\nBuilt ${articles.length} article(s) -> assets/articles-data.js`);

/* ---------------------------------------------------------------------------
   Project pages.

   Every project gets its own page, written in projects/posts/<slug>.md and
   rendered through projects/_project.template.html to projects/<slug>.html
   (served at /projects/<slug>). The lists that link to them are hand-written:
   projects/index.html for projects, apps.html for apps. The build fails if one
   links to a page that does not exist, or leaves one out.

   Frontmatter:
     title, dek, order, code       name, one-line summary, position in the list, "NT·04"
     pill, live                    status label, and whether it is a live tool
     seo_title                     a descriptive <title>; defaults to title
     context                       what it was made for (a unit, a competition)
     award                         optional; a prize it won, shown beside the facts
     built_with                    list, shown under "Built with"
     runs_on                       for an app people install: "macOS, Windows, Linux"
     links                         list of {label, href}; the first is the main button
     note                          a line shown where the buttons would be
     cover                         {src, compact, alt} for the featured films' posters
     topics                        list: ml, spatial, ecology, weather, civic, web (the filters on /projects)
     light                         the heading of the one section shown on ivory, usually the results
    kind                          "app" for something people install: listed on /apps, needs no topics

   Where a figure needs its source kept beside it, put a YAML comment in the
   frontmatter: comments are read by people, not shipped.
--------------------------------------------------------------------------- */
function fill(template, values) {
  // Replacement through a function, so a "$" in the copy is never read as a
  // replacement pattern ("$821" must stay "$821").
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (whole, key) => {
    if (!(key in values)) throw new Error(`template placeholder {{${key}}} has no value`);
    return values[key];
  });
}

/* The section under the heading named by `light`, up to the next heading, goes
   in a wrapper that the stylesheet turns into a full-width ivory band. */
function lightSection(body, heading, slug) {
  if (!heading) return body;
  const parts = body.split(/(?=<h2\b)/);
  const i = parts.findIndex((s) => s.startsWith(`<h2>${marked.parseInline(heading)}</h2>`));
  if (i < 0) throw new Error(`projects/posts/${slug}.md: light names "${heading}", which is not a heading on the page`);
  parts[i] = `<section class="prose__band section--ivory">\n${parts[i].trimEnd()}\n</section>\n`;
  return parts.join("");
}

if (projects.length) {
  const ptpl = readFileSync(PROJECT_TEMPLATE, "utf8");
  const external = (href) => /^https?:\/\//.test(href);

  projects.forEach((p) => {
    const d = p.data;
    const canonical = `${SITE}/projects/${p.slug}`;

    // what it was made for is listed under the title, so the line above the
    // title carries only the project's code
    const metaHtml = `<span>${esc(d.code)}</span>`;

    const links = d.links || [];
    let actions = "";
    if (links.length) {
      actions = '      <div class="project-actions">\n' + links.map((l, j) => {
        const ext = external(l.href);
        return `        <a class="btn ${j ? "btn--ghost" : "btn--solid"} btn--lg" href="${esc(l.href)}"` +
          (ext ? ' target="_blank" rel="noopener"' : "") +
          `>${esc(l.label)} <span class="btn__arrow" aria-hidden="true">${ext ? "&nearr;" : "&rarr;"}</span></a>`;
      }).join("\n") + "\n      </div>";
    }
    if (d.note) actions += `\n      <p class="project-note">${esc(d.note)}</p>`;

    const facts = [["Status", pill(d)]];
    if (d.context) facts.push(["Made for", esc(d.context)]);
    if (d.award) facts.push(["Award", esc(d.award)]);
    if (d.runs_on) facts.push(["Runs on", esc(d.runs_on)]);
    if (d.built_with?.length) facts.push(["Built with", d.built_with.map(esc).join(" &middot; ")]);
    const factsHtml = facts.map(([k, v]) => `        <div><dt>${k}</dt><dd>${v}</dd></div>`).join("\n");

    // the visual under the header: a film poster, a screenshot of the live
    // site, a figure from the paper, or a drawn chart. Only posters with a
    // 4:3 phone edit (compact) change shape on phones; everything else keeps
    // 16:9 so a figure is never cropped.
    let cover = "";
    if (d.cover?.src) {
      cover =
        `    <figure class="project-cover${d.cover.compact ? " project-cover--compact" : ""}">\n` +
        '      <div class="project-cover__frame">\n      <picture>\n' +
        (d.cover.compact ? `        <source media="(max-width: 560px)" srcset="${esc(d.cover.compact)}" />\n` : "") +
        `        <img src="${esc(d.cover.src)}" alt="${esc(d.cover.alt || "")}" width="2560" height="1440" decoding="async" />\n` +
        "      </picture>\n      </div>\n" +
        (d.cover.caption ? `      <figcaption class="project-cover__caption">${esc(d.cover.caption)}</figcaption>\n` : "") +
        "    </figure>\n";
    }

    // the next three projects in list order, wrapping round, so every page
    // leads on to more work and every project is linked from three others.
    // An app leads on to the other apps, then the first projects.
    const at = work.indexOf(p);
    const next = isApp(p) ? [...apps.filter((q) => q !== p), ...work].slice(0, 3) : [1, 2, 3].map((k) => work[(at + k) % work.length]);
    const more = next.map(projectRow).join("\n\n");

    const og = ogCard(`project-${p.slug}`, { kicker: `${isApp(p) ? "App" : "Project"} · ${d.code}`, title: d.title, dek: d.dek });

    const jsonld = {
      "@context": "https://schema.org",
      "@type": d.runs_on ? "SoftwareApplication" : "CreativeWork",
      name: d.title,
      headline: d.seo_title || d.title,
      description: d.dek,
      url: canonical,
      mainEntityOfPage: canonical,
      keywords: (d.built_with || []).join(", ") || undefined,
      ...(d.runs_on ? {
        operatingSystem: d.runs_on,
        applicationCategory: "MultimediaApplication",
        offers: { "@type": "Offer", price: "0", priceCurrency: "AUD" },
      } : {}),
      author: { "@type": "Person", "@id": `${SITE}/#harsh-rastogi`, name: "Harsh Rastogi", url: `${SITE}/` },
      ...(links.find((l) => external(l.href)) ? { sameAs: links.filter((l) => external(l.href)).map((l) => l.href) } : {}),
    };

    const page = fill(ptpl, {
      SLUG: esc(p.slug),
      BACK: isApp(p) ? "/apps" : `/projects#${p.slug}`,
      BACK_LABEL: isApp(p) ? "All apps" : "All projects",
      TITLE: esc(d.title),
      SEO_TITLE: esc(d.seo_title || d.title),
      DEK: esc(d.dek),
      CANONICAL: canonical,
      OG_IMAGE: og.url,
      OG_W: og.w,
      OG_H: og.h,
      JSONLD: JSON.stringify(jsonld, null, 2).replace(/</g, "\\u003c"),
      META: metaHtml,
      ACTIONS: actions,
      FACTS: factsHtml,
      COVER: cover,
      BODY: lightSection(p.body, d.light, p.slug),
      MORE: more,
    });
    writeFileSync(join(PROJECTS_DIR, `${p.slug}.html`), page);
  });
  console.log(`Built ${projects.length} project page(s)`);

  // every /projects/<slug> a hand-written page links to must exist
  for (const file of ["index.html", "about.html", "apps.html", "projects/index.html"]) {
    for (const [, slug] of readFileSync(join(ROOT, file), "utf8").matchAll(/href="\/projects\/([\w-]+)/g)) {
      if (!projectBySlug.has(slug)) throw new Error(`${file} links to /projects/${slug}, which has no projects/posts/${slug}.md`);
    }
  }
  // and every page needs its row or card. A project's "All projects" link
  // returns to /projects#<slug>, so without the row it lands at the top
  for (const [file, list] of [["projects/index.html", work], ["apps.html", apps]]) {
    const html = readFileSync(join(ROOT, file), "utf8");
    for (const p of list) if (!html.includes(`id="${p.slug}"`)) throw new Error(`${file} has no element with id="${p.slug}" for projects/posts/${p.slug}.md`);
  }
}

/* ---------------------------------------------------------------------------
   The project list on /projects, and the short one on the homepage.

   Each project names its topics in frontmatter (topics: [ml, spatial]); a live
   tool also counts as "live". The build stamps them on the project's row in
   projects/index.html as data-topics, and writes the filter buttons, with
   counts, between the PROJECT-FILTERS markers.

   The homepage shows a few of those rows. Its PROJECT-ROWS marker names them,
   and the build copies each one across with its one-line version of the text,
   so a row is only ever written once.
--------------------------------------------------------------------------- */
const TOPICS = [
  ["ml", "Machine learning"],
  ["spatial", "Satellite & spatial"],
  ["ecology", "Ecology & conservation"],
  ["weather", "Weather & fire"],
  ["civic", "Communities & services"],
  ["web", "Client websites"],
  ["live", "Live now"],
];
{
  const LIST = join(PROJECTS_DIR, "index.html");
  const known = new Set(TOPICS.map(([k]) => k));
  let list = readFileSync(LIST, "utf8");
  for (const p of work) {
    const topics = [...(p.data.topics || [])];
    if (!topics.length) throw new Error(`projects/posts/${p.slug}.md: add topics: [...] (one or more of ${[...known].filter((k) => k !== "live").join(", ")})`);
    for (const t of topics) if (!known.has(t) || t === "live") throw new Error(`projects/posts/${p.slug}.md: unknown topic "${t}"`);
    if (p.data.live) topics.push("live");
    list = list.replace(new RegExp(`<a\\b[^>]*\\bid="${p.slug}"[^>]*>`), (open) =>
      open.replace(/\s+data-topics="[^"]*"/, "").replace(`id="${p.slug}"`, `id="${p.slug}" data-topics="${topics.join(" ")}"`));
  }
  const all = [...list.matchAll(/data-topics="([^"]*)"/g)].map((m) => m[1].split(" "));
  const button = (key, label, n, on) =>
    `        <button type="button" class="lib-filter" data-topic="${key}" aria-pressed="${on}">${label}<span class="count">${n}</span></button>`;
  const bar =
    `<!-- PROJECT-FILTERS:START -->\n` +
    `      <div class="work-filters" data-work-filters role="group" aria-label="Filter projects by topic" hidden>\n` +
    [button("", "All", all.length, true), ...TOPICS.map(([k, label]) => button(k, esc(label), all.filter((t) => t.includes(k)).length, false))].join("\n") +
    `\n      </div>\n      <!-- PROJECT-FILTERS:END -->`;
  if (!list.includes("<!-- PROJECT-FILTERS:START -->")) throw new Error("projects/index.html: no <!-- PROJECT-FILTERS:START --> marker");
  list = list.replace(/<!-- PROJECT-FILTERS:START -->[\s\S]*?<!-- PROJECT-FILTERS:END -->/, () => bar);
  if (list !== readFileSync(LIST, "utf8")) writeFileSync(LIST, list);
  console.log(`Project filters: ${all.length} projects across ${TOPICS.length} topics`);

  const HOME = join(ROOT, "index.html");
  const home = readFileSync(HOME, "utf8");
  const marker = /(<!-- PROJECT-ROWS:START ([\w -]+?) -->\n)[\s\S]*?([ \t]*<!-- PROJECT-ROWS:END -->)/;
  if (!marker.test(home)) throw new Error("index.html: no <!-- PROJECT-ROWS:START slug slug --> marker");
  const next = home.replace(marker, (whole, open, slugs, close) => {
    const rows = slugs.trim().split(/\s+/).map((slug) => {
      const row = list.match(new RegExp(`[ \\t]*<a\\b[^>]*\\bid="${slug}"[\\s\\S]*?</a>`));
      if (!row) throw new Error(`index.html: PROJECT-ROWS names "${slug}", which has no row in projects/index.html`);
      return row[0].replace(/\s+id="[^"]*"/, "").replace(/\s+data-topics="[^"]*"/, "").replace(/\n[ \t]*<span class="index__note">.*<\/span>/, "").replace(/\n[ \t]*<img class="index__thumb"[^>]*>/, "");
    });
    return open +
      `      <div class="index index--short" data-reveal>\n${rows.join("\n\n")}\n      </div>\n` +
      `      <a class="btn btn--ghost btn--lg index__all" href="/projects" data-reveal>All ${all.length} projects <span class="btn__arrow" aria-hidden="true">&rarr;</span></a>\n` +
      close;
  });
  if (next !== home) writeFileSync(HOME, next);
}

// cards for the hand-written pages that have their own
for (const [file, name, card, alt] of [
  [join(ROOT, "about.html"), "about", { kicker: "About", title: "Harsh Rastogi", dek: "Data scientist in Darwin: satellite Earth observation, spatial machine learning and ecological monitoring on Northern Territory data.", portrait: "/assets/harsh-rastogi-portrait.webp" }, "About Harsh Rastogi"],
  [join(ROOT, "articles", "index.html"), "writing", { kicker: "Writing", title: "Writing on data, the Territory and machine learning", dek: "Essays by Harsh Rastogi, a data scientist in Darwin." }, "Writing by Harsh Rastogi"],
  [join(PROJECTS_DIR, "index.html"), "projects", { kicker: "Projects", title: "All my projects", dek: "Research, live tools and client work by Harsh Rastogi, a data scientist in Darwin. Most of it is built on Northern Territory data." }, "Projects by Harsh Rastogi"],
  [join(ROOT, "apps.html"), "apps", { kicker: "Apps", title: "Apps I build on the side", dek: "Desktop software Harsh Rastogi makes alongside the data work. Free to download, with the code on GitHub." }, "Apps by Harsh Rastogi"],
]) {
  if (!existsSync(file)) continue;
  const og = ogCard(name, card);
  const before = readFileSync(file, "utf8");
  const after = before
    .replace(/<meta property="og:image" content="[^"]*" \/>/, () => `<meta property="og:image" content="${og.url}" />`)
    .replace(/<meta property="og:image:width" content="\d+" \/>/, `<meta property="og:image:width" content="${og.w}" />`)
    .replace(/<meta property="og:image:height" content="\d+" \/>/, `<meta property="og:image:height" content="${og.h}" />`)
    .replace(/<meta property="og:image:alt" content="[^"]*" \/>/, () => `<meta property="og:image:alt" content="${esc(alt)}" />`);
  if (after !== before) writeFileSync(file, after);
}

ogCards.sort((a, b) => a.file.localeCompare(b.file));
writeFileSync(join(__dirname, "og-cards.json"), JSON.stringify(ogCards, null, 2) + "\n");
const undrawn = ogCards.filter((c) => !existsSync(join(OG_DIR, c.file))).length;
console.log(`Link-preview cards: ${ogCards.length} in use` + (undrawn ? `, ${undrawn} to draw: run python3 scripts/og-cards.py, then build again` : ""));

// sitemap
// lastmod is only written where the build knows it is true. The library and
// each article change when a post is published, so their dates are exact.
// The homepage changes whenever its copy is edited, which the build cannot
// see, and Google stops trusting a sitemap's dates once they prove wrong, so
// the homepage gets none rather than a guess.
const latestDate = articles[0]?.date;
const urls = [
  { loc: `${SITE}/` },
  { loc: `${SITE}/about` },
  { loc: `${SITE}/projects` },
  { loc: `${SITE}/apps` },
  { loc: `${SITE}/articles`, lastmod: latestDate },
  ...articles.map((a) => ({ loc: `${SITE}/articles/${a.slug}`, lastmod: a.date })),
  ...[...work, ...apps].map((p) => ({ loc: `${SITE}/projects/${p.slug}` })),
];
const sm =
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map(({ loc, lastmod }) => `  <url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`).join("\n") +
  `\n</urlset>\n`;
writeFileSync(join(ROOT, "sitemap.xml"), sm);
console.log("Wrote sitemap.xml");

/* ---------------------------------------------------------------------------
   RSS feed.

   /feed.xml lists every article, newest first, with its full text, so a
   reader app shows the whole piece rather than a teaser. Its dates come from
   the posts, never from the clock, so building twice writes the same file.
--------------------------------------------------------------------------- */
const rfc822 = (iso) => new Date(iso + "T00:00:00+09:30").toUTCString();
const cdata = (s) => `<![CDATA[${String(s).replaceAll("]]>", "]]]]><![CDATA[>")}]]>`;
// links inside a post are written for the site (/projects/x); a reader app
// shows them somewhere else, so make them absolute
const absolute = (html) => html.replace(/(href|src)="\/(?!\/)/g, `$1="${SITE}/`);
const feedItems = articles.map((a) => {
  const url = `${SITE}/articles/${a.slug}`;
  return [
    "    <item>",
    `      <title>${esc(a.title)}</title>`,
    `      <link>${url}</link>`,
    `      <guid isPermaLink="true">${url}</guid>`,
    `      <pubDate>${rfc822(a.date)}</pubDate>`,
    `      <dc:creator>Harsh Rastogi</dc:creator>`,
    ...a.tags.map((t) => `      <category>${esc(t.length <= 3 ? t : t.charAt(0) + t.slice(1).toLowerCase())}</category>`),   // AI stays AI
    `      <description>${esc(a.dek)}</description>`,
    `      <content:encoded>${cdata(absolute(articleBodies.get(a.slug)))}</content:encoded>`,
    "    </item>",
  ].join("\n");
});
const feed =
  `<?xml version="1.0" encoding="UTF-8"?>\n` +
  `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">\n` +
  `  <channel>\n` +
  `    <title>Harsh Rastogi · Writing</title>\n` +
  `    <link>${SITE}/articles</link>\n` +
  `    <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml" />\n` +
  `    <description>Essays by Harsh Rastogi, a data scientist in Darwin, on data, the Territory and machine learning.</description>\n` +
  `    <language>en-au</language>\n` +
  (latestDate ? `    <lastBuildDate>${rfc822(latestDate)}</lastBuildDate>\n` : "") +
  `    <image><url>${SITE}/android-chrome-192.png</url><title>Harsh Rastogi · Writing</title><link>${SITE}/articles</link></image>\n` +
  feedItems.join("\n") + "\n" +
  `  </channel>\n</rss>\n`;
writeFileSync(join(ROOT, "feed.xml"), feed);
console.log(`Wrote feed.xml (${articles.length} article(s))`);

/* ---------------------------------------------------------------------------
   Asset versioning.

   Every HTML page references assets/*.css and assets/*.js by a bare path. A
   host that serves those with a long max-age will keep handing visitors the
   copy they cached before the last deploy, so a CSS change can land and go
   unseen. Stamping each reference with a hash of the file's own contents
   makes the URL change exactly when the file does: unchanged assets stay
   cached, changed ones are fetched.

   This runs last, over the article pages the build just wrote as well as the
   hand-written ones, and is idempotent — an existing ?v= stamp is replaced.
--------------------------------------------------------------------------- */
const ASSET_DIR = join(ROOT, "assets");
const assetHashes = new Map();
for (const file of readdirSync(ASSET_DIR)) {
  if (!/\.(css|js)$/.test(file)) continue;
  const hash = createHash("sha1").update(readFileSync(join(ASSET_DIR, file))).digest("hex").slice(0, 8);
  assetHashes.set(file, hash);
}

const pages = [
  join(ROOT, "index.html"),
  join(ROOT, "about.html"),
  join(ROOT, "apps.html"),
  join(ROOT, "projects", "index.html"),
  join(ROOT, "404.html"),
  join(ROOT, "subscribe.html"),
  join(ROOT, "articles", "index.html"),
  ...articles.map((a) => join(OUT_DIR, `${a.slug}.html`)),
  ...projects.map((p) => join(PROJECTS_DIR, `${p.slug}.html`)),
];

let stamped = 0;
for (const page of pages) {
  if (!existsSync(page)) continue;
  const before = readFileSync(page, "utf8");
  const after = before.replace(
    /((?:\.\.\/)?assets\/([\w.-]+\.(?:css|js)))(?:\?v=[a-f0-9]+)?/g,
    (whole, path, file) => (assetHashes.has(file) ? `${path}?v=${assetHashes.get(file)}` : whole)
  );
  if (after !== before) { writeFileSync(page, after); stamped++; }
}
console.log(`Stamped assets in ${stamped} page(s)`);

/* ---------------------------------------------------------------------------
   The library grid is rendered by JavaScript from articles-data.js. With
   scripting off that leaves an empty section, so the library page carries a
   <noscript> list between two markers and the build keeps it in step with the
   posts — a hand-maintained copy would go stale on the next publish.
--------------------------------------------------------------------------- */
const LIB = join(OUT_DIR, "index.html");
if (existsSync(LIB)) {
  const items = articles
    .map((a) => `<li><a class="footer__link" href="/articles/${a.slug}">${esc(a.title)}</a></li>`)
    .join("\n          ");
  const block = `<!-- ARTICLE-LIST:START -->\n        <ul style="list-style:none;display:grid;gap:var(--space-2)">\n          ${items}\n        </ul>\n        <!-- ARTICLE-LIST:END -->`;
  const before = readFileSync(LIB, "utf8");
  const after = before.replace(
    /<!-- ARTICLE-LIST:START -->[\s\S]*?<!-- ARTICLE-LIST:END -->/,
    block
  );
  if (after !== before) {
    writeFileSync(LIB, after);
    console.log(`Refreshed the no-script article list (${articles.length} entries)`);
  }
}
