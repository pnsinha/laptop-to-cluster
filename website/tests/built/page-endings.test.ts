import { describe, expect, it } from 'vitest';
import { pages, text } from './dist';

/* How pages end, so a reader who learns one page can predict the next. Each module (the tour and
   Modules 1 to 5) ends with Key points, then Check your work, Continue learning and Sources and
   scope, in that order. Run the example is a hands-on page whose check is one of its own steps, so
   it ends with the last two. Each reference page ends with Related pages. The other pages (home,
   test records, milestones, events, talks, 404) have shapes of their own and are
   left out on purpose. Section ids stay fixed: anchors.json pins them. */
const MODULES = [
  '/guide/tour/',
  '/guide/scheduler-as-orchestrator/',
  '/guide/baseline-single-node-pattern/',
  '/guide/compose-to-hpc-translation/',
  '/guide/slurm-and-pbs-templates/',
  '/guide/apptainer-and-charliecloud/',
];
const HANDS_ON = ['/start/'];
const REFERENCE = [
  '/about/accessibility/',
  '/about/attribution/',
  '/about/glossary/',
  '/about/project/',
  '/about/support/',
  '/about/cheat-sheet/',
  '/diagnostics/',
];

const MODULE_ENDING = [
  { id: 'key-points', title: 'Key points' },
  { id: 'completion', title: 'Check your work' },
  { id: 'related', title: 'Continue learning' },
  { id: 'sources-scope-heading', title: 'Sources and scope' },
];

const html = (path: string): string => {
  const page = pages.find((candidate) => candidate.path === path);
  if (!page) throw new Error(`${path} is not a built page`);
  return page.html;
};
/* The page's h2 headings in order, with their ids, from its main element. */
const headings = (path: string) => {
  const source = html(path);
  const main = source.slice(source.indexOf('<main'), source.indexOf('</main>'));
  return [...main.matchAll(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/g)].map(([, attributes, inner]) => ({
    id: /\bid="([^"]+)"/.exec(attributes)?.[1],
    title: text(inner).trim(),
  }));
};

describe('page endings', () => {
  for (const path of MODULES) {
    it(`${path} ends with Key points, Check your work, Continue learning and Sources and scope`, () => {
      expect(headings(path).slice(-4)).toEqual(MODULE_ENDING);
    });
  }

  for (const path of HANDS_ON) {
    it(`${path} ends with Continue learning and Sources and scope`, () => {
      expect(headings(path).slice(-2)).toEqual(MODULE_ENDING.slice(-2));
    });
  }

  for (const path of REFERENCE) {
    it(`${path} ends with Related pages`, () => {
      expect(headings(path).slice(-1)).toEqual([{ id: 'related', title: 'Related pages' }]);
    });
  }

  /* Key points is a recap card (section.key-points, styled in custom.css) on every module and on
     Evaluate and adopt; its h2 keeps the key-points id and its place in "On this page". */
  for (const path of [...MODULES, '/adoption/evaluate/']) {
    it(`${path} sets Key points in its card`, () => {
      const source = html(path);
      const main = source.slice(source.indexOf('<main'), source.indexOf('</main>'));
      expect(main).toMatch(/<section class="key-points" aria-labelledby="key-points">\s*<h2 id="key-points">Key points<\/h2>\s*<ul>/);
    });
  }

  it('keeps the workflow package links and the next step inside Continue learning', () => {
    const loose = [...MODULES, ...HANDS_ON].flatMap((path) => headings(path)
      .filter(({ title }) => /^(Workflow package on GitHub|Next step|Complete the decision exercise|Check completion)$/.test(title))
      .map(({ title }) => `${path} ${title}`));
    expect(loose).toEqual([]);
  });
});
