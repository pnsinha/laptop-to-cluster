import { describe, expect, it } from 'vitest';
import { pages } from './dist';

/* The glossary's entries are marked for their styles in custom.css: the article carries the glossary
   class (hairlines between entries, the mark on the entry a link lands on), and every "Compose:" note
   sits in its own span, so it shows on a line of its own. */
const glossary = pages.find(({ path }) => path === '/about/glossary/')!.html;
const main = /<main\b[\s\S]*<\/main>/.exec(glossary)![0];

describe('glossary', () => {
  it('marks its article for the glossary styles', () => {
    expect(main).toContain('<article class="glossary">');
  });
  it('puts every Compose note in its own span, at the end of its definition', () => {
    const notes = main.match(/<em>Compose:<\/em>/g) ?? [];
    expect(notes.length).toBeGreaterThan(0);
    expect(main.match(/<span class="glossary__compose"><em>Compose:<\/em>[^]*?<\/span><\/dd>/g) ?? []).toHaveLength(notes.length);
  });
});
