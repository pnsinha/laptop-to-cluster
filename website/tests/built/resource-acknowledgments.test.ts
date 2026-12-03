import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALCF_ACKNOWLEDGMENT, ACCESS_ANVIL_ACKNOWLEDGMENT, ACCESS_CITATION, ANVIL_CITATION, RESOURCE_ACKNOWLEDGMENTS } from '../../src/content/resource-acknowledgments';
import { dist, pages, text } from './dist';

/* The acknowledgments computing resources ask for, as the built site shows them: on the attribution page
   and on each record page whose system needs one, never in the footer, and never with an allocation id. */
const anvil = RESOURCE_ACKNOWLEDGMENTS['access-anvil'];
const page = (path: string): string => pages.find((candidate) => candidate.path === path)?.html ?? '';
const main = (html: string): string => /<main[\s\S]*<\/main>/.exec(html)?.[0] ?? '';
/* text() turns every tag into a space; a DOI link sits inside a citation, so drop link tags first to read the citation as printed. */
const prose = (html: string): string => text(html.replace(/<\/?a\b[^>]*>/g, ''));
const count = (haystack: string, part: string) => haystack.split(part).length - 1;
const NOTE = `${anvil.note} It is separate from the fellowship acknowledgment in the page footer.`;

/** The block ProviderAcknowledgment renders, read in order: sentence, note, citations, sources. */
function block(html: string) {
  const start = html.indexOf('<p class="resource-acknowledgment" data-resource-acknowledgment="access-anvil">');
  expect(start, 'the acknowledgment paragraph').toBeGreaterThanOrEqual(0);
  const rest = html.slice(start);
  const sentence = /^<p[^>]*>([\s\S]*?)<\/p>/.exec(rest)?.[1] ?? '';
  const note = /<p class="provenance-note">([\s\S]*?)<\/p>/.exec(rest)?.[1] ?? '';
  const intro = /<p class="resource-citations-intro">([\s\S]*?)<\/p>/.exec(rest)?.[1] ?? '';
  const list = /<ul class="resource-citations">([\s\S]*?)<\/ul>/.exec(rest)?.[1] ?? '';
  const sources = /<p class="provenance-note resource-sources">([\s\S]*?)<\/p>/.exec(rest)?.[1] ?? '';
  const order = ['class="provenance-note"', 'class="resource-citations-intro"', 'class="resource-citations"', 'class="provenance-note resource-sources"'].map((marker) => rest.indexOf(marker));
  return { sentence, note, intro, citations: [...list.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, item]) => prose(item)), sources, order };
}

function expectAnvilBlock(html: string, label: string) {
  const parts = block(html);
  expect(prose(parts.sentence)).toBe(`${label}${ACCESS_ANVIL_ACKNOWLEDGMENT}`);
  expect(text(parts.note)).toBe(NOTE);
  expect(text(parts.intro)).toBe(anvil.citationsIntro);
  expect(parts.citations).toEqual([ACCESS_CITATION, ANVIL_CITATION]);
  expect(prose(parts.sources)).toBe('Wording from Acknowledging and Citing ACCESS and How to Cite Anvil.');
  expect(parts.sources).toContain('<a href="https://access-ci.org/about/acknowledging-access/">Acknowledging and Citing ACCESS</a>');
  expect(parts.sources).toContain('<a href="https://www.rcac.purdue.edu/anvil#citation">How to Cite Anvil</a>');
  expect(parts.order.every((at, index) => at > 0 && (index === 0 || at > parts.order[index - 1])), `order ${parts.order}`).toBe(true);
}

describe('resource acknowledgments in the built site', () => {
  it('the ALCF acknowledgment appears only where it is required: the Polaris test record and the attribution list', () => {
    const where = pages.filter(({ html }) => text(main(html)).includes(ALCF_ACKNOWLEDGMENT)).map(({ path }) => path).sort();
    expect(where).toEqual(['/about/attribution/', '/applicability/m2-baseline-polaris-2026-12/']);
    const record = text(main(page('/applicability/m2-baseline-polaris-2026-12/')));
    expect(count(record, ALCF_ACKNOWLEDGMENT)).toBe(1);
  });

  it('the attribution page gives the ACCESS acknowledgment for Purdue Anvil once, with its note, citations and sources', () => {
    const html = page('/about/attribution/');
    expect(html).toContain('id="computing-resources"');
    expect(count(text(main(html)), ACCESS_ANVIL_ACKNOWLEDGMENT)).toBe(1);
    expectAnvilBlock(html, 'Purdue Anvil: ');
  });

  for (const id of ['m1-baseline-anvil', 'm2-baseline-anvil-2026-10']) {
    it(`the ${id} record page prints the same block under Resource acknowledgment`, () => {
      const html = page(`/applicability/${id}/`);
      const heading = html.indexOf('<h2 id="resource-acknowledgment">Resource acknowledgment</h2>');
      expect(heading).toBeGreaterThanOrEqual(0);
      expectAnvilBlock(html.slice(heading), '');
      /* The note about an older README belongs to Provenance, above this section. */
      const readme = html.indexOf('This README predates the test run');
      if (readme >= 0) expect(readme).toBeLessThan(heading);
    });
  }

  it('every built page has one footer, and no footer carries a resource acknowledgment or citation', () => {
    for (const { path, html } of pages) {
      const footers = [...html.matchAll(/<footer class="l2c-footer[^"]*"[^>]*>([\s\S]*?)<\/footer>/g)];
      expect(footers.length, path).toBe(1);
      const footer = text(footers[0][1]);
      for (const part of ['ACCESS', 'Coordination Ecosystem', 'Rosen Center', '3569951.3597559', '3491418.3530766', ALCF_ACKNOWLEDGMENT]) expect(footer, `${path}: ${part}`).not.toContain(part);
    }
  });

  it('every page shows the ACCESS and Anvil texts only as exact copies', () => {
    for (const { path, html } of pages) {
      const words = prose(html);
      expect(count(words, 'Coordination Ecosystem: Services & Support'), path).toBe(count(words, ACCESS_ANVIL_ACKNOWLEDGMENT) + count(words, ACCESS_CITATION));
      expect(count(words, 'Elizabett Hillery'), path).toBe(count(words, ANVIL_CITATION));
    }
  });

  it('no built text file shows an ACCESS allocation id or cluster account, in text or attributes', () => {
    const files = ['feed.xml', 'url-manifest.json', ...pages.map(({ path }) => (path.endsWith('/') ? `${path}index.html` : path).slice(1))];
    expect(files.length).toBeGreaterThan(20);
    for (const name of files) {
      const raw = readFileSync(join(dist, name), 'utf8');
      expect(/\b[A-Z]{3}\d{6}\b|\bTG-[A-Z]{3}\d{6}\b/i.test(raw), name).toBe(false);
      expect(/\bx-[a-z]{2,}\d\b/.test(raw), name).toBe(false);
    }
  });
});
