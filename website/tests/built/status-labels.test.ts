import { describe, expect, it } from 'vitest';
import { STATUS_LABELS } from '../../src/content/status-labels';
import { pages } from './dist';

/* One wording, one home: the glossary is the only page that spells out the three status labels, each
   followed by its definition from src/content/status-labels.ts, word for word, in the visible text of
   its main element. A colon may sit between the label and the definition. Every other page uses the
   labels without defining them; the pages in POINTERS link to the glossary's entry instead. */
const HOME = '/about/glossary/';
const POINTERS = ['/guide/tour/', '/about/cheat-sheet/', '/adoption/evaluate/', '/guide/compose-to-hpc-translation/', '/guide/slurm-and-pbs-templates/', '/guide/apptainer-and-charliecloud/'];
const ENTRY = '/about/glossary/#evidence-vocabulary';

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

  it(`have one wording, on ${HOME}`, () => {
    expect(html(HOME), `${HOME} is not built`).toBeDefined();
    const shown = visible(main(html(HOME)!));
    expect(STATUS_LABELS.filter((entry) => !defined(entry).test(shown)).map(({ label }) => label)).toEqual([]);
  });

  it('are defined on no other page', () => {
    const elsewhere = pages.filter(({ path }) => path !== HOME).flatMap(({ path, html: page }) => {
      const shown = visible(main(page));
      return STATUS_LABELS.filter(({ definition }) => shown.includes(definition)).map(({ label }) => `${path} ${label}`);
    });
    expect(elsewhere).toEqual([]);
  });

  for (const path of POINTERS) {
    it(`point to the glossary entry from ${path}`, () => {
      expect(html(path), `${path} is not built`).toBeDefined();
      expect(main(html(path)!)).toContain(`href="${ENTRY}"`);
    });
  }

  it('have no key on the home page', () => {
    expect(html('/')!).not.toMatch(/class="status-key/);
  });
});
