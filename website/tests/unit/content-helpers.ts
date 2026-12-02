import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../..', import.meta.url));

/** The repository root: where workflows/, evidence/, .github/ and README.md live. */
export const repoRoot = resolve(root, '..');
const REPO_LEVEL = /^(?:workflows|evidence|\.github)\/|^(?:README\.md|LICENSE)$/;

/** Read a file by path relative to website/, or to the repository root for workflows/, evidence/, .github/ and README.md. */
export const read = (relativePath: string): string => readFileSync(resolve(REPO_LEVEL.test(relativePath) ? repoRoot : root, relativePath), 'utf8');

/** The READMEs that carry the fellowship acknowledgment and, after it, the ACCESS acknowledgment for Anvil. */
export const FUNDED_READMES = ['README.md', 'evidence/README.md', 'workflows/baseline-slurm-apptainer/README.md', 'workflows/layered-install-trees/README.md'];

/** Every file git tracks, relative to the repository root, with its text; binary files (a NUL byte) are left out. */
export const trackedTextFiles = (): Array<{ path: string; text: string }> => execFileSync('git', ['-C', repoRoot, 'ls-files', '-z'], { encoding: 'utf8' })
  .split('\0').filter(Boolean)
  .map((path) => ({ path, bytes: readFileSync(resolve(repoRoot, path)) }))
  .filter(({ bytes }) => !bytes.subarray(0, 8192).includes(0))
  .map(({ path, bytes }) => ({ path, text: bytes.toString('utf8') }));
