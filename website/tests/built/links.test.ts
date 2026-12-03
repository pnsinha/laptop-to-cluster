import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pages, text } from './dist';

/* Check 3, links: every same-site link and every fragment resolves in the built site, and the
   disclosures that hide code or entries keep their markup. */
const ids = new Map(pages.map(({ path, html }) => [path, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]))]));
const assets = /^\/(?:_astro|fonts|pagefind)\/|\.(?:pdf|svg|xml|json|txt|css|js|woff2)$/;

describe('internal links', () => {
  for (const { path, html } of pages) {
    it(`resolve from ${path}`, () => {
      const broken: string[] = [];
      for (const [, raw] of html.matchAll(/\shref="([^"]+)"/g)) {
        const href = raw.replace(/^https:\/\/laptop-to-cluster\.org(?=\/)/, '');
        if (!href.startsWith('/') && !href.startsWith('#')) continue;
        const [target, fragment] = href.split('#');
        const page = target === '' ? path : target;
        if (assets.test(page)) continue;
        const known = ids.get(page);
        if (!known) broken.push(href);
        else if (fragment && !known.has(decodeURIComponent(fragment))) broken.push(href);
      }
      expect(broken).toEqual([]);
    });
  }
});

describe('Module 2 code excerpts', () => {
  const html = pages.find(({ path }) => path === '/guide/baseline-single-node-pattern/')!.html;
  const section = /<section class="implementation-reference[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';

  it('each sit in a closed disclosure whose summary names the excerpt', () => {
    const pres = [...section.matchAll(/<pre\b[^>]*>/g)].map((match) => match[0]);
    const disclosed = [...section.matchAll(/<details class="source-excerpt__code">\s*<summary>([\s\S]*?)<\/summary>\s*(<pre\b[^>]*>)/g)];
    expect(pres).toHaveLength(6);
    expect(disclosed.map((match) => match[2])).toEqual(pres);
    for (const pre of pres) expect(pre).toMatch(/^<pre translate="no" tabindex="0" aria-label="[^"]+ source code">$/);
    const summaries = disclosed.map((match) => text(match[1]));
    for (const summary of summaries) expect(summary).toMatch(/^Show the code \(\d+ lines\) ?: .+/);
    expect(new Set(summaries).size).toBe(summaries.length);
  });
});

describe('troubleshooting entries', () => {
  const html = pages.find(({ path }) => path === '/diagnostics/')!.html;
  /* In the order the job makes its checks (slurm/baseline.sbatch; PBS's context check sits beside Slurm's). */
  const ENTRIES = ['bssw-preq-slurm', 'bssw-preq-pbs', 'bssw-preq-apptainer', 'bssw-preq-command', 'bssw-preq-value', 'bssw-preq-image',
    'bssw-preq-input', 'bssw-integrity-input', 'bssw-integrity-image', 'bssw-preq-storage', 'bssw-coordinator-exit',
    'bssw-ready-timeout', 'bssw-worker-exit', 'bssw-verify-result', 'bssw-cleanup-signal', 'bssw-cleanup-child'];
  const SECTIONS = ['signal', 'likely-causes', 'recovery-steps', 'verify-the-recovery', 'escalate'];
  /* Earlier names that older links and job output still use. */
  const ALIASES = { 'bssw-prereq-apptainer': 'bssw-preq-apptainer', 'bssw-readiness-timeout': 'bssw-ready-timeout', 'bssw-storage-unavailable': 'bssw-preq-storage', 'bssw-prereq-slurm': 'bssw-preq-slurm' };
  const entries = new Map([...html.matchAll(/<details class="diagnostic-entry" id="([^"]+)"[^>]*>([\s\S]*?)<\/details>/g)].map((match) => [match[1], match[0]]));

  it('are closed disclosures, one per entry, each summary holding the entry heading: the ID as code, its exit status, then what you see', () => {
    expect([...entries.keys()]).toEqual(ENTRIES);
    for (const [id, block] of entries) {
      expect(block, id).not.toMatch(/^<details[^>]*\sopen/);
      expect(block, id).toMatch(new RegExp(`^<details[^>]*>\\s*<summary>\\s*<h2 id="${id}-heading"><code[^>]*>${id.toUpperCase()}</code> <span class="diagnostic-exit">exit \\d+(?: or \\d+)?</span> [^<]+</h2>\\s*</summary>`));
    }
  });

  it('give each ID the exit status the Slurm and PBS scripts end with for it', () => {
    /* fail "<ID>" <status> in either script, plus the two cleanup IDs, which print and then exit 78 or set rc=79. */
    const scripts = ['slurm/baseline.sbatch', 'pbs/baseline.pbs'].map((name) => readFileSync(new URL(`../../../workflows/baseline-slurm-apptainer/${name}`, import.meta.url), 'utf8')).join('\n');
    const statuses = new Map<string, Set<number>>();
    const add = (diagnostic: string, status: string) => statuses.set(diagnostic, (statuses.get(diagnostic) ?? new Set()).add(Number(status)));
    for (const [, diagnostic, status] of scripts.matchAll(/\bfail "(BSSW-[A-Z-]+)" (\d+)/g)) add(diagnostic, status);
    for (const [, diagnostic, status] of scripts.matchAll(/emit_diagnostic "(BSSW-CLEANUP-[A-Z]+)" [^\n]*\n\s*(?:exit |rc=)(\d+)/g)) add(diagnostic, status);
    const shown = Object.fromEntries([...entries].map(([id, block]) => [id.toUpperCase(), /<span class="diagnostic-exit">exit ([^<]+)<\/span>/.exec(block)![1]]));
    const expected = Object.fromEntries([...statuses].map(([diagnostic, codes]) => [diagnostic, [...codes].sort((a, b) => a - b).join(' or ')]));
    expect(Object.keys(expected).sort()).toEqual(ENTRIES.map((id) => id.toUpperCase()).sort());
    expect(shown).toEqual(expected);
  });

  it('give each entry a visible link to itself, named by its ID, outside the summary', () => {
    for (const [id, block] of entries) {
      const link = `<a href="#${id}">Link to ${id.toUpperCase()}</a>`;
      expect(block, id).toContain(link);
      expect(block.indexOf(link), id).toBeGreaterThan(block.indexOf('</summary>'));
    }
  });

  it('keep every id an older link may target, inside the right entry', () => {
    for (const id of ENTRIES) {
      for (const target of [`${id}-heading`, ...SECTIONS.map((section) => `${id}--${section}`)]) expect(entries.get(id), target).toContain(`id="${target}"`);
    }
    for (const [alias, id] of Object.entries(ALIASES)) expect(entries.get(id), alias).toContain(`id="${alias}"`);
  });
});
