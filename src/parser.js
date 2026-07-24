const cheerio = require('cheerio');

/**
 * Parses raw HTML and extracts audit-relevant fields.
 * Pure function: no network calls, no side effects — takes an HTML string,
 * returns a plain object. This makes it trivial to unit test.
 *
 * @param {string} html - raw HTML markup
 * @returns {{
 *   title: string|null,
 *   metaDescription: string|null,
 *   h1Count: number,
 *   imagesMissingAlt: number,
 *   wordCount: number
 * }}
 */
function parseHtml(html) {
  if (typeof html !== 'string' || html.trim().length === 0) {
    return {
      title: null,
      metaDescription: null,
      h1Count: 0,
      imagesMissingAlt: 0,
      wordCount: 0,
    };
  }

  const $ = cheerio.load(html);

  // Title
  const rawTitle = $('title').first().text().trim();
  const title = rawTitle.length > 0 ? rawTitle : null;

  // Meta description
  const rawDescription = $('meta[name="description"]').attr('content');
  const metaDescription =
    rawDescription && rawDescription.trim().length > 0
      ? rawDescription.trim()
      : null;

  // H1 count
  const h1Count = $('h1').length;

  // Images missing alt text (missing attribute OR empty/whitespace-only value)
  let imagesMissingAlt = 0;
  $('img').each((_, el) => {
    const alt = $(el).attr('alt');
    if (alt === undefined || alt.trim().length === 0) {
      imagesMissingAlt += 1;
    }
  });

  // Word count: strip script/style content, then count whitespace-separated tokens
  // in the visible text of <body> (falls back to whole doc if no body tag).
  const bodyText = ($('body').length ? $('body') : $.root()).clone();
  bodyText.find('script, style, noscript').remove();
  const text = bodyText.text().replace(/\s+/g, ' ').trim();
  const wordCount = text.length === 0 ? 0 : text.split(' ').length;

  return { title, metaDescription, h1Count, imagesMissingAlt, wordCount };
}

module.exports = { parseHtml };
