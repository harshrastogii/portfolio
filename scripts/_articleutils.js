/* ----------------------------------------------------------------------------
   Shared helpers (appended by the build). Pure functions — safe anywhere.
---------------------------------------------------------------------------- */
window.ArticleUtils = {
  // ISO dates sort as plain strings; localeCompare would start up the
  // browser's collation tables just to order three dates.
  sorted() {
    return [...window.ARTICLES].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  },
  bySlug(slug) {
    return window.ARTICLES.find((a) => a.slug === slug) || null;
  },
  allTags() {
    const seen = [];
    window.ArticleUtils.sorted().forEach((a) =>
      a.tags.forEach((t) => { if (!seen.includes(t)) seen.push(t); })
    );
    return ["ALL", ...seen];
  },
  related(slug, limit = 2) {
    const self = window.ArticleUtils.bySlug(slug);
    if (!self) return [];
    return window.ArticleUtils.sorted()
      .filter((a) => a.slug !== slug)
      .map((a) => ({ a, score: a.tags.filter((t) => self.tags.includes(t)).length }))
      .sort((x, y) => y.score - x.score)
      .slice(0, limit)
      .map((x) => x.a);
  },
  // "2026-06-23" -> "23 June 2026", the same as toLocaleDateString("en-AU",
  // {day: "numeric", month: "short", year: "numeric"}) without starting the
  // browser's locale machinery on the homepage's first paint.
  prettyDate(iso) {
    const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "June", "July", "Aug", "Sept", "Oct", "Nov", "Dec"];
    return `${d} ${months[m - 1]} ${y}`;
  },
  readingTime(article, wordCount) {
    if (article && article.readMins) return article.readMins;
    if (!wordCount) return null;
    return Math.max(1, Math.round(wordCount / 220));
  },
};
