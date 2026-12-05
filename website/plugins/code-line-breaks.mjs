/* Inline code never breaks at a hyphen, so a flag such as --cpus-per-task or an ID such as
   BSSW-PREQ-SLURM stays whole. A code of up to MAX characters that holds a hyphen does not wrap at
   all (class code-nobr). A longer one may wrap only after a space, "/", "=" or ",", never inside a
   placeholder such as <job id>: each of its parts that holds a hyphen or a spaced placeholder is kept
   whole, and a <wbr> marks the break after "/", "=" or ",". The text is unchanged, entity for entity.
   Code blocks (<pre><code>), code that already holds markup (the commands that components split
   themselves) and code without a hyphen are left alone. plugins/no-translate-code.mjs runs it on every
   built page, so it covers the code that components render as well as Markdown. MAX keeps a kept-whole
   part inside a 320px screen. Smart punctuation also reaches code written as raw HTML in a page (a
   Sources list, the home page's scope note) and turns a flag's "--" into an en dash; inside code that
   is never meant, so a dash at the start of a word in code goes back to its two hyphens first. */
const MAX = 30;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const UNIT = /&(?:#\d+|#x[0-9a-f]+|[a-z]+);|[\s\S]/giu;
const decode = (unit) => {
  if (unit.length === 1 || !unit.startsWith('&')) return unit;
  const body = unit.slice(1, -1);
  if (/^#x/i.test(body)) return String.fromCodePoint(parseInt(body.slice(2), 16));
  if (body.startsWith('#')) return String.fromCodePoint(Number(body.slice(1)));
  return NAMED[body.toLowerCase()] ?? unit;
};
const BREAK_AFTER = new Set([' ', '/', '=', ',']);

/* The parts of one code's text, as [raw, decoded] pairs, split after a break character outside a placeholder. */
const partsOf = (raw) => {
  const units = raw.match(UNIT) ?? [];
  const chars = units.map(decode);
  const inPlaceholder = new Array(units.length).fill(false);
  for (let start = 0; start < chars.length; start += 1) {
    if (chars[start] !== '<' || !/^[A-Za-z]$/.test(chars[start + 1] ?? '')) continue;
    let end = start + 1;
    while (end < chars.length && chars[end] !== '>' && chars[end] !== '<') end += 1;
    if (chars[end] !== '>') continue;
    for (let index = start; index <= end; index += 1) inPlaceholder[index] = true;
    start = end;
  }
  const parts = [];
  let begin = 0;
  for (let index = 0; index < units.length; index += 1) {
    if (!inPlaceholder[index] && BREAK_AFTER.has(chars[index])) {
      parts.push([units.slice(begin, index + 1).join(''), chars.slice(begin, index + 1).join('')]);
      begin = index + 1;
    }
  }
  if (begin < units.length) parts.push([units.slice(begin).join(''), chars.slice(begin).join('')]);
  return parts;
};
const keepWhole = (decoded) => decoded.includes('-') || /<[A-Za-z][^<>]*\s[^<>]*>/.test(decoded);
const withClass = (attributes) => (/\sclass="/.test(attributes)
  ? attributes.replace(/\sclass="([^"]*)"/, (_match, value) => ` class="${value} code-nobr"`)
  : `${attributes} class="code-nobr"`);

/* "–export" or "a –b" in code (an en dash where a word starts) was "--export" before smart punctuation; a
   dash between digits, as in a range, is left alone. */
const restoreFlagDashes = (raw) => raw.replace(/(^|[\s(\[=,])\u2013(?=[A-Za-z])/g, '$1--');

export const keepHyphensTogether = (html) => html.replace(/(<pre\b[^>]*>\s*)?<code\b([^>]*)>([^<]*)<\/code>/g, (match, pre, attributes, original) => {
  if (pre) return match;
  const raw = restoreFlagDashes(original);
  const text = (raw.match(UNIT) ?? []).map(decode).join('');
  if (!text.includes('-')) return raw === original ? match : `<code${attributes}>${raw}</code>`;
  if ([...text].length <= MAX) return `<code${withClass(attributes)}>${raw}</code>`;
  const inner = partsOf(raw).map(([part, decoded], index, all) => {
    const trailing = /\s+$/.exec(part)?.[0] ?? '';
    const body = trailing ? part.slice(0, -trailing.length) : part;
    const kept = keepWhole(decoded) && [...decoded.trimEnd()].length <= MAX ? `<span class="code-nobr">${body}</span>${trailing}` : part;
    const last = decoded.at(-1);
    return index < all.length - 1 && last !== ' ' && BREAK_AFTER.has(last) ? `${kept}<wbr>` : kept;
  }).join('');
  return `<code${attributes}>${inner}</code>`;
});
