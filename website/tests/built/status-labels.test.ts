import { describe, expect, it } from 'vitest';
import { STATUS_LABELS } from '../../src/content/status-labels';
import { pages } from './dist';

/* One wording for the three status labels: every page listed here shows each label followed by its
   definition from src/content/status-labels.ts, word for word, in the visible text of its main
   element. A colon may sit between the label and the definition. A page joins the check by adding
   its path to PAGES. */
const PAGES = ['/', '/guide/tour/', '/about/cheat-sheet/', '/adoption/evaluate/', '/about/glossary/', '/guide/compose-to-hpc-translation/'];

/* Visible text: a tag that starts a block reads as a space, an inline tag (strong, a, code) as
   nothing, so "<strong>Tested</strong>: it ran" reads "Tested: it ran". Entities are decoded. */
const BLOCK = new Set(['address', 'article', 'aside', 'blockquote', 'br', 'dd', 'details', 'div', 'dl', 'dt', 'figcaption', 'figure', 'footer',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul']);
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const visible = (html: string) => html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<\/?([a-zA-Z][\w-]*)[^>]*>/g, (_tag, name: string) => (BLOCK.has(name.toLowerCase()) ? ' ' : ''))
  .replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (entity, decimal?: string, hex?: string, name?: string) => (
    decimal ? String.fromCodePoint(Number(decimal)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : NAMED[name!.toLowerCase()] ?? entity))
  .replace(/\s+/g, ' ').trim();
const main = (html: string) => /<main\b[\s\S]*<\/main>/.exec(html)?.[0] ?? '';
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const defined = ({ label, definition }: { label: string; definition: string }) => new RegExp(`(?<![\\w-])${escape(label)}:? ${escape(definition)}`);
const html = (path: string) => pages.find((page) => page.path === path)?.html;

describe('status labels', () => {
  it('are Tested, Shim-tested and Designed, not run, in that order', () => {
    expect(STATUS_LABELS.map(({ label }) => label)).toEqual(['Tested', 'Shim-tested', 'Designed, not run']);
  });

  for (const path of PAGES) {
    it(`have one wording on ${path}`, () => {
      expect(html(path), `${path} is not built`).toBeDefined();
      const shown = visible(main(html(path)!));
      expect(STATUS_LABELS.filter((entry) => !defined(entry).test(shown)).map(({ label }) => label)).toEqual([]);
    });
  }

  it('have a key on the home page that is the three definitions and nothing else, outside every disclosure', () => {
    const home = html('/')!;
    const key = /<ul class="status-key[^"]*"[^>]*>([\s\S]*?)<\/ul>/.exec(home);
    expect(key, 'the status-label key').not.toBeNull();
    expect(visible(key![1])).toBe(STATUS_LABELS.map(({ label, definition }) => `${label}: ${definition}`).join(' '));
    expect([...key![1].matchAll(/<li><strong>([^<]+)<\/strong>/g)].map((match) => match[1])).toEqual(STATUS_LABELS.map(({ label }) => label));
    const before = home.slice(0, key!.index);
    expect(before.split('<details').length, 'the key sits inside a disclosure').toBe(before.split('</details>').length);
  });
});
