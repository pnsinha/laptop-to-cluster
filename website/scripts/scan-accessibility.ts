/* Check 3, accessibility: axe (WCAG 2.2 AA rules) on every built page, in the light and the dark theme,
   at a desktop width and a phone width. In the light desktop pass it also checks that each page's
   critical text (tests/accessibility/browser-fixtures.ts) is not hidden in a closed disclosure, and
   that the cheat sheet prints on one page, Letter and A4. Usage: tsx scripts/scan-accessibility.ts
   [website-root]; build first. */
import { createServer } from 'node:http';
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { extname, join, normalize, relative, resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import { accessibilityPages } from '../tests/accessibility/browser-fixtures';

const root = resolve(process.argv[2] ?? '.');
const dist = join(root, 'dist');
if (!existsSync(join(dist, 'index.html'))) throw new Error('dist/index.html is missing: run npm run build first');

const filesUnder = (directory: string): string[] => readdirSync(directory).flatMap((name) => {
  const path = join(directory, name);
  return statSync(path).isDirectory() ? filesUnder(path) : [path];
});
/* dist/about/project/index.html -> /about/project/; dist/404.html -> /404.html */
const paths = filesUnder(dist).filter((file) => file.endsWith('.html')).map((file) => `/${relative(dist, file).replaceAll('\\', '/').replace(/index\.html$/, '')}`).sort();

const mime = new Map([['.html', 'text/html'], ['.css', 'text/css'], ['.js', 'text/javascript'], ['.svg', 'image/svg+xml'], ['.woff2', 'font/woff2']]);
const server = createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  let file = join(dist, normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, ''));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(dist) || !existsSync(file)) {
    response.writeHead(404).end('Not found');
    return;
  }
  response.setHeader('Content-Type', mime.get(extname(file)) ?? 'application/octet-stream');
  createReadStream(file).pipe(response);
});
await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('the page server did not start');
const origin = `http://127.0.0.1:${address.port}`;

const failures: string[] = [];
const VIEWPORTS = [{ name: 'desktop', width: 1280, height: 720 }, { name: 'phone', width: 390, height: 844 }] as const;
/* Fixture paths are written without .html; the 404 page is built as /404.html. */
const critical = new Map(accessibilityPages.filter(({ criticalOutsideDisclosure }) => criticalOutsideDisclosure?.length)
  .map(({ path, criticalOutsideDisclosure }) => [path === '/404' ? '/404.html' : path, criticalOutsideDisclosure!] as const));
for (const path of critical.keys()) if (!paths.includes(path)) failures.push(`${path}: listed in browser-fixtures.ts but not built`);
const printedPages = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of VIEWPORTS) {
    for (const colorScheme of ['light', 'dark'] as const) {
      const context = await browser.newContext({ colorScheme, viewport: { width: viewport.width, height: viewport.height } });
      const page = await context.newPage();
      const where = `${colorScheme}, ${viewport.name}`;
      for (const path of paths) {
        const response = await page.goto(new URL(path, origin).href, { waitUntil: 'networkidle' });
        if (!response?.ok()) {
          failures.push(`${path} (${where}): HTTP ${response?.status()}`);
          continue;
        }
        const theme = await page.evaluate(() => document.documentElement.dataset.theme);
        if (theme !== colorScheme) failures.push(`${path} (${where}): the page rendered the ${theme} theme`);
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        for (const violation of results.violations) {
          for (const node of violation.nodes) failures.push(`${path} (${where}) ${node.target.join(' ')}: [${violation.id}] ${violation.help}`);
        }
        if (colorScheme !== 'light' || viewport.name !== 'desktop') continue;
        const wanted = critical.get(path);
        if (wanted) {
          /* A warning, prerequisite, badge or reporting link must be readable without opening anything. */
          const hidden = await page.evaluate((strings) => {
            const main = document.querySelector('main')!.cloneNode(true) as HTMLElement;
            main.querySelectorAll('details:not([open])').forEach((details) => [...details.children].forEach((child) => { if (child.tagName !== 'SUMMARY') child.remove(); }));
            /* A labelled region counts by its label, such as the badge's "Tested workflow scope". */
            const labels = [...main.querySelectorAll('[aria-label]')].map((element) => element.getAttribute('aria-label')).join(' ');
            const text = `${main.textContent ?? ''} ${labels}`.replace(/\s+/g, ' ');
            return strings.filter((value) => !text.includes(value));
          }, [...wanted]);
          for (const value of hidden) failures.push(`${path}: "${value}" is missing or only inside a closed disclosure`);
        }
        if (path === '/about/cheat-sheet/') {
          await page.emulateMedia({ media: 'print' });
          for (const format of ['Letter', 'A4'] as const) {
            const count = printedPages(await page.pdf({ format, preferCSSPageSize: true }));
            if (count !== 1) failures.push(`${path}: prints on ${count} ${format} pages; the cheat sheet must fit one`);
          }
          await page.emulateMedia({ media: 'screen' });
        }
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.error(failures.map((failure) => `ERROR: ${failure}`).join('\n'));
  process.exit(1);
}
console.log(`axe found no violations on ${paths.length} built pages, in the light and the dark theme, at desktop and phone widths; critical text is outside closed disclosures, and the cheat sheet prints on one page.`);
