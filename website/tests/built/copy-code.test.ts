import { describe, expect, it } from 'vitest';
import { pages } from './dist';

/* The Copy buttons are added in the browser by src/scripts/copy-code.ts, which the page footer
   loads. Every page whose text has a code block must ship that script; the browser scan checks the
   buttons themselves. */
describe('Copy buttons for code blocks', () => {
  it('copy text that page translation leaves alone: every pre and code element says translate="no"', () => {
    for (const { path, html } of pages) {
      const tags = [...html.matchAll(/<(?:pre|code)(?=[\s>])[^>]*>/g)].map((match) => match[0]);
      for (const tag of tags) expect(tag, path).toContain('translate="no"');
    }
  });

  it('ship with every page that has a code block in its text', () => {
    const withCode = pages.filter(({ html }) => /<div class="sl-markdown-content">[\s\S]*<pre\b/.test(html));
    expect(withCode.length).toBeGreaterThan(5);
    for (const { path, html } of withCode) expect(html, path).toContain('code-copy__button');
  });
});
