import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { provenanceIntegrityErrors, sameRepository } from '../../scripts/evidence';
import { REPOSITORY_ALIASES, REPOSITORY_URL } from '../../src/content/repository.mjs';

/* The repository address lives in src/content/repository.mjs. When the repository moves, change
   REPOSITORY_URL there and the scan below lists every file and line that still names the old owner. */
const ROOT = resolve(process.cwd(), '..');
const ownerOf = (url: string) => new URL(url).pathname.split('/')[1].toLowerCase();

describe('sameRepository', () => {
  const canonical = 'https://github.com/new-owner/laptop-to-cluster';
  const former = 'https://github.com/old-owner/laptop-to-cluster';
  it('matches the canonical address and every alias, ignoring case, a trailing slash and .git', () => {
    for (const value of [canonical, `${canonical}/`, `${canonical}.git`, 'HTTPS://GitHub.com/New-Owner/Laptop-To-Cluster', former, `${former}.git`, `${former}/`]) {
      expect(sameRepository(value, [canonical, former]), value).toBe(true);
    }
  });
  it('rejects an unlisted address', () => {
    expect(sameRepository('https://github.com/someone-else/laptop-to-cluster', [canonical, former])).toBe(false);
    expect(sameRepository(former, [canonical])).toBe(false);
  });
  it('uses the shared constant and aliases by default', () => {
    expect(sameRepository(REPOSITORY_URL)).toBe(true);
    for (const alias of REPOSITORY_ALIASES) expect(sameRepository(alias)).toBe(true);
  });
});

describe('provenance entries that cite another repository', () => {
  it('say they were skipped instead of passing silently', () => {
    const record = { id: 'r1', provenance: [{ reference: { repository: 'https://github.com/someone-else/laptop-to-cluster', release: 'v0.0.0', path: 'x', integrity: 'sha256:0' } }] };
    const warnings: string[] = [];
    const errors = provenanceIntegrityErrors(record as never, { root: ROOT, ci: true, warn: (message) => warnings.push(message), addresses: [REPOSITORY_URL] });
    expect(errors).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/r1\.provenance\.0.*someone-else.*skipped/);
  });
});

function* files(directory: string): Generator<string> {
  for (const name of readdirSync(directory)) {
    if (name === 'node_modules' || name === 'dist' || name === '.astro' || name === '.git') continue;
    const path = join(directory, name);
    if (statSync(path).isDirectory()) yield* files(path); else yield path;
  }
}

describe('repository address consistency', () => {
  it('uses the owner in REPOSITORY_URL everywhere the repository is linked', () => {
    const current = ownerOf(REPOSITORY_URL);
    const allowed = new Set([current, ...REPOSITORY_ALIASES.map(ownerOf)]);
    const self = join('website', 'tests', 'unit', 'repository-address.test.ts');
    const paths = [join(ROOT, 'README.md'), ...['website/src', 'website/scripts', 'website/tests', '.github'].flatMap((directory) => [...files(join(ROOT, directory))])];
    const stale: string[] = [];
    for (const path of paths) {
      const name = relative(ROOT, path).split(sep).join('/');
      if (name === self.split(sep).join('/')) continue;
      /* The frozen publication workflow and the dated applicability records keep the address they were written under,
         and the module that defines the address lists the former ones as aliases. */
      const frozen = name === '.github/workflows/publication.yml' || name.startsWith('website/src/content/applicability/')
        || name === 'website/src/content/repository.mjs';
      readFileSync(path, 'utf8').split('\n').forEach((line, index) => {
        const owners = [...line.matchAll(/github\.com\/([A-Za-z0-9-]+)\/laptop-to-cluster/gi)].map((match) => match[1].toLowerCase());
        const wrong = owners.filter((owner) => !(frozen ? allowed : new Set([current])).has(owner));
        if (wrong.length > 0) stale.push(`${name}:${index + 1}  ${[...new Set(wrong)].map((owner) => `github.com/${owner}/laptop-to-cluster`).join(', ')}`);
      });
    }
    expect(stale, `These addresses do not use ${REPOSITORY_URL}; rewrite them (${stale.length}):\n${stale.join('\n')}\n`).toEqual([]);
  });
});
