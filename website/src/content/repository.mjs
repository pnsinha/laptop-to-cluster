/* The one place that names the public repository. Plain JavaScript with no imports, so the
   site, the release scripts and the tests can all read it. To move the repository, change
   REPOSITORY_URL, move the old address into REPOSITORY_ALIASES, and run
   `npx vitest run tests/unit/repository-address.test.ts`: it lists every file and line that
   still carries a former owner. */

/** The canonical address of the public repository, without a trailing slash or `.git`.
 * @type {string} */
export const REPOSITORY_URL = 'https://github.com/hpc-native/laptop-to-cluster';

/** Former addresses of the repository that still redirect to it. Empty until the repository moves.
 * Dated records and frozen workflows may keep citing these.
 * @type {string[]} */
export const REPOSITORY_ALIASES = ['https://github.com/pnsinha/laptop-to-cluster'];
