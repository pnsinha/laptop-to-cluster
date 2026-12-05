import { describe, expect, it } from 'vitest';
import { ACKNOWLEDGMENT_DISCLAIMER, ACKNOWLEDGMENT_STATEMENT } from '../../src/content/acknowledgment';
import { REPOSITORY_URL } from '../../src/content/repository.mjs';
import { pages, text } from './dist';

/* Check 4: the BSSw acknowledgment and the DOE/NSF disclaimer, character for character, on the
   attribution page, the printable cheat sheet and the event pages; every page's footer carries a
   one-line funding note that links the full text. Also the attribution page's license and font credits. */
const FULL = `${ACKNOWLEDGMENT_STATEMENT} ${ACKNOWLEDGMENT_DISCLAIMER}`;
const FUNDING_LINK = '/about/attribution/#funding-acknowledgment';
const page = (path: string): string => {
  const found = pages.find((candidate) => candidate.path === path);
  if (!found) throw new Error(`${path} is not a built page`);
  return found.html;
};

describe('acknowledgment', () => {
  for (const { path, html } of pages) {
    it(`${path} has a footer funding note that links the full text`, () => {
      const footer = /<footer\b[^>]*class="[^"]*\bl2c-footer\b[^"]*"[\s\S]*?<\/footer>/.exec(html)?.[0] ?? '';
      const notes = [...footer.matchAll(/<p class="l2c-footer__funding">([\s\S]*?)<\/p>/g)];
      expect(notes, 'one funding note in the footer').toHaveLength(1);
      expect(notes[0][1]).toContain(`href="${FUNDING_LINK}"`);
    });
    it(`${path} has no partial copy of the acknowledgment`, () => {
      for (const [, inner] of html.matchAll(/<p class="acknowledgment">([\s\S]*?)<\/p>/g)) expect(text(inner)).toBe(FULL);
    });
  }

  it('appears verbatim, once, under Funding acknowledgment on the attribution page', () => {
    const html = page('/about/attribution/');
    const paragraphs = [...html.matchAll(/<p class="acknowledgment">([\s\S]*?)<\/p>/g)];
    expect(paragraphs).toHaveLength(1);
    expect(text(paragraphs[0][1])).toBe(FULL);
    expect(html).toContain('id="funding-acknowledgment"');
    // The acknowledgment is the page's first section, ahead of the roles (Parm, Dec 3 and Dec 4, 2026).
    expect(html.indexOf('id="funding-acknowledgment"')).toBeLessThan(html.indexOf('id="attribution-heading"'));
  });

  for (const path of ['/about/cheat-sheet/', '/events/iguide-forum-2026/', '/events/sc26-2026/']) {
    it(`appears verbatim on ${path}`, () => {
      const section = /<section class="event-acknowledgment"[^>]*>([\s\S]*?)<\/section>/.exec(page(path))?.[1];
      expect(section, 'the acknowledgment section').toBeDefined();
      expect(text(/<p>([\s\S]*?)<\/p>/.exec(section!)![1])).toBe(FULL);
    });
  }
});

/* The attribution page points at license files that exist now; files only v0.1.0 shipped are named as that release's. */
describe('attribution and licenses', () => {
  const html = pages.find(({ path }) => path === '/about/attribution/')!.html;
  it('links the current license files and calls no deleted file authoritative', () => {
    expect(html).toContain(`href="${REPOSITORY_URL}/blob/main/LICENSE"`);
    expect(html).toContain('href="https://creativecommons.org/licenses/by/4.0/"');
    expect(html).toContain(`href="${REPOSITORY_URL}/blob/main/README.md#license"`);
    expect(text(html)).not.toMatch(/authoritative/i);
    expect(html).not.toMatch(/blob\/v0\.1\.0\/licenses\//);
  });
  it('credits the self-hosted fonts', () => {
    expect(text(html)).toContain('The site’s fonts are self-hosted under the SIL Open Font License 1.1: Source Serif 4 (The Source Serif 4 Project Authors); IBM Plex Sans and IBM Plex Mono (IBM Corp.); and a subset of Noto Sans Symbols 2 for the diagram marks (The Noto Project Authors). Each font’s license file is published beside it.');
  });
});
