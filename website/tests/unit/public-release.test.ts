import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contentRedirects } from '../../scripts/check-public-release.mjs';

/* After a release is live, scripts/check-public-release.mjs requests every rule in the build's
   _redirects and expects its status and target. These hold the rule parser to the file's format and
   to the redirects the site ships. */
describe('content redirects checked after a release', () => {
  it('reads each rule as source, target and status, skipping comments and blank lines', () => {
    expect(contentRedirects('# a note\n/a /b/ 301\n\n  /c/   /d/  \n')).toEqual([{ from: '/a', to: '/b/', status: 301 }, { from: '/c/', to: '/d/', status: 301 }]);
  });
  it('covers the redirects the site ships', () => {
    expect(contentRedirects(readFileSync('public/_redirects', 'utf8'))).toEqual([
      { from: '/resources', to: '/guide/tour/', status: 301 },
      { from: '/resources/', to: '/guide/tour/', status: 301 },
    ]);
  });
});
