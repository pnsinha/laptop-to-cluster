import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CANONICAL_ORIGIN, REDIRECT_HOSTS, resolveReleaseVersion } from './publication.mjs';
import { REPOSITORY_URL } from '../src/content/repository.mjs';

/** What a release must show publicly once it is live: the home page and every page the build lists in url-manifest.json answer anonymously. */
export function publicReleasePlan(version, manifest) {
  return {
    version,
    rootTitle: 'Bridging the Laptop-to-Cluster Gap',
    routes: manifest.records.map(({ path }) => path).filter((path) => path !== '/'),
    repositoryTagPath: `/releases/tag/${version}`,
  };
}

/** The content redirects a build ships (public/_redirects, copied to dist): each rule's source, target and status. */
export function contentRedirects(text) {
  return text.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#')).map((line) => {
    const [from, to, status = '301'] = line.split(/\s+/);
    return { from, to, status: Number(status) };
  });
}

async function run() {
  const fallbackUrl = process.env.PAGES_DEV_FALLBACK_URL;
  const repositoryUrl = process.env.REPOSITORY_URL ?? REPOSITORY_URL;
  const releaseRecordPath = process.env.RELEASE_RECORD_PATH;
  const plan = publicReleasePlan(resolveReleaseVersion('.'), JSON.parse(readFileSync('dist/url-manifest.json', 'utf8')));
  const errors = [];
  const check = (condition, source, field, message) => {
    if (!condition) errors.push(`${source}:${field} [PUBLIC-RELEASE] ${message}`);
  };
  async function request(url, options = {}) {
    try {
      return await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), ...options });
    } catch (error) {
      errors.push(`${url}:request [PUBLIC-RELEASE] ${error.message}`);
      return undefined;
    }
  }
  async function requirePublic(url, expectedText) {
    const response = await request(url, { redirect: 'follow' });
    check(response?.status === 200, url, 'status', `expected anonymous HTTP 200, received ${response?.status ?? 'network error'}`);
    const text = response ? await response.text() : '';
    if (expectedText) check(text.includes(expectedText), url, 'content', `missing representative text: ${expectedText}`);
    check(!/type=["']password|\/api\/auth|sign in to continue/i.test(text), url, 'anonymous-access', 'authentication surface is forbidden');
    return text;
  }

  await requirePublic(`${CANONICAL_ORIGIN}/`, plan.rootTitle);
  for (const path of plan.routes) await requirePublic(`${CANONICAL_ORIGIN}${path}`);
  await requirePublic(repositoryUrl, 'laptop-to-cluster');
  await requirePublic(`${repositoryUrl}${plan.repositoryTagPath}`);
  for (const host of REDIRECT_HOSTS) {
    for (const path of ['/?probe=root', `${plan.routes[0] ?? '/'}?probe=redirect`]) {
      const source = `https://${host}${path}`;
      const response = await request(source);
      check(response?.status === 301, source, 'status', `expected one-hop HTTP 301, received ${response?.status ?? 'network error'}`);
      check(response?.headers.get('location') === `${CANONICAL_ORIGIN}${path}`, source, 'location', `expected exact path/query preservation to ${CANONICAL_ORIGIN}${path}, received ${response?.headers.get('location')}`);
    }
  }
  /* A retired page answers with its own redirect: the rule's status, and its target as the location. */
  const redirects = existsSync('dist/_redirects') ? contentRedirects(readFileSync('dist/_redirects', 'utf8')) : [];
  for (const { from, to, status } of redirects) {
    const source = `${CANONICAL_ORIGIN}${from}`;
    const response = await request(source);
    check(response?.status === status, source, 'status', `expected HTTP ${status}, received ${response?.status ?? 'network error'}`);
    const location = response?.headers.get('location');
    check(Boolean(location) && new URL(location, source).href === new URL(to, CANONICAL_ORIGIN).href, source, 'location', `expected ${to}, received ${location}`);
  }
  for (const path of ['/sitemap-0.xml', '/feed.xml', '/url-manifest.json']) {
    const text = await requirePublic(`${CANONICAL_ORIGIN}${path}`);
    check(!/https:\/\/(?:www\.laptop-to-cluster\.org|laptoptocluster\.org|laptop-to-cluster\.pnsinha\.com|[^/\s"'<>]+\.pages\.dev)/i.test(text), path, 'canonical-origin', 'discovery output contains a noncanonical hostname');
  }
  if (!fallbackUrl) errors.push('environment:PAGES_DEV_FALLBACK_URL [PUBLIC-RELEASE] recorded fallback URL is required');
  else {
    const fallback = await requirePublic(new URL('/', fallbackUrl).href, plan.rootTitle);
    check(fallback.includes(`rel="canonical" href="${CANONICAL_ORIGIN}/"`), fallbackUrl, 'canonical', 'fallback content must remain canonical to apex');
  }
  if (!releaseRecordPath) errors.push('environment:RELEASE_RECORD_PATH [PUBLIC-RELEASE] release reconstruction record is required');
  else {
    try {
      const record = JSON.parse(readFileSync(releaseRecordPath, 'utf8'));
      for (const field of ['version', 'repositoryTag', 'urlManifestSha256', 'deployment']) check(Boolean(record[field]), releaseRecordPath, field, 'reconstruction input is missing');
      check(record.version === plan.version, releaseRecordPath, 'version', `the release record is for ${record.version}, not ${plan.version}`);
    } catch (error) {
      errors.push(`${releaseRecordPath}:json [PUBLIC-RELEASE] ${error.message}`);
    }
  }
  if (errors.length) {
    console.error(errors.map((error) => `ERROR: ${error}`).join('\n'));
    process.exit(1);
  }
  console.log('Apex, repository, every built route, hostname and content redirects, fallback, discovery, and anonymous access are valid.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run();
