/* Check 3, accessibility: axe (WCAG 2.2 AA rules) on every built page, in the light and the dark theme,
   at a desktop width and a phone width. In the light desktop pass it also checks that each page's
   critical text (tests/accessibility/browser-fixtures.ts) is not hidden in a closed disclosure, that
   a page with headings shows its On this page list, that each home-page door is a link wherever it
   is clicked, and that the cheat sheet prints on one page, Letter and A4. Then two first-screen checks:
   the home page's routes at 1440x900, and Run the example's first command, its Copy button and the copy
   itself at 390x844. Usage:
   tsx scripts/scan-accessibility.ts [website-root]; build first. */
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
        /* 1280px is inside the 72-90rem band, where Starlight's right-hand column is hidden: the
           On this page list must still be reachable, as the dropdown above the page. */
        const tocShown = await page.evaluate(() => {
          if (!document.documentElement.hasAttribute('data-has-toc')) return true;
          return [...document.querySelectorAll('starlight-toc nav, mobile-starlight-toc summary')].some((toc) => {
            const box = toc.getBoundingClientRect();
            return box.width > 0 && box.height > 0 && getComputedStyle(toc).visibility !== 'hidden';
          });
        });
        if (!tocShown) failures.push(`${path}: the page has headings but its On this page list is not shown at ${viewport.width}px`);
        if (path === '/') {
          /* A door is one link stretched over its card: its corners and centre must all reach it. */
          const deadDoors = await page.evaluate(() => [...document.querySelectorAll('.doors .card')].flatMap((card, index) => {
            card.scrollIntoView({ block: 'center' });
            const box = card.getBoundingClientRect();
            const points = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]];
            const dead = points.filter(([x, y]) => !document.elementFromPoint(box.left + box.width * x, box.top + box.height * y)?.closest('a'));
            return dead.length ? [`door ${index + 1}`] : [];
          }));
          for (const door of deadDoors) failures.push(`${path}: ${door} has places a click does not reach its link`);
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

  /* The first screen. At 1440x900 the home page shows its two hero actions (the tour, Run the example)
     and its three doors' links without scrolling. At 390x844 Run the example shows its first command
     and that command's Copy button without scrolling, and the button puts the command on the clipboard. */
  const inView = (box: { top: number; bottom: number; left: number; right: number }, width: number, height: number) => box.top >= 0 && box.left >= 0 && box.bottom <= height && box.right <= width;
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(new URL('/', origin).href, { waitUntil: 'networkidle' });
    const routes = await page.evaluate(() => [...document.querySelectorAll<HTMLAnchorElement>('.hero .actions a, .doors .door__link')]
      .map((link) => { const { top, bottom, left, right } = link.getBoundingClientRect(); return { text: link.textContent!.trim(), box: { top, bottom, left, right } }; }));
    if (routes.length !== 5) failures.push(`/: found ${routes.length} route links; expected the hero's two actions and the three doors' links`);
    for (const route of routes) if (!inView(route.box, 1440, 900)) failures.push(`/: "${route.text}" is not in the first screen at 1440x900 (top ${Math.round(route.box.top)}, bottom ${Math.round(route.box.bottom)})`);
    await context.close();
  }
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await context.newPage();
    await page.goto(new URL('/start/', origin).href, { waitUntil: 'networkidle' });
    const first = await page.evaluate(() => {
      const pre = document.querySelector<HTMLPreElement>('main pre');
      const button = pre?.closest('.code-copy')?.querySelector<HTMLButtonElement>('.code-copy__button');
      const [preBox, buttonBox] = [pre, button].map((element) => (element ? { top: element.getBoundingClientRect().top, bottom: element.getBoundingClientRect().bottom, left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right } : null));
      return { command: (pre?.querySelector('code') ?? pre)?.textContent?.replace(/\n+$/, '') ?? null, pre: preBox, button: buttonBox };
    });
    if (!first.pre || !first.command) failures.push('/start/: no command block in main');
    else if (!inView(first.pre, 390, 844)) failures.push(`/start/: the first command is not in the first screen at 390x844 (top ${Math.round(first.pre.top)}, bottom ${Math.round(first.pre.bottom)})`);
    if (!first.button) failures.push('/start/: the first command has no Copy button');
    else if (!inView(first.button, 390, 844)) failures.push(`/start/: the first command's Copy button is not in the first screen at 390x844 (top ${Math.round(first.button.top)})`);
    else {
      await page.click('main .code-copy__button');
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      if (copied !== first.command) failures.push('/start/: pressing the first Copy button did not copy the first command');
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.error(failures.map((failure) => `ERROR: ${failure}`).join('\n'));
  process.exit(1);
}
console.log(`axe found no violations on ${paths.length} built pages, in the light and the dark theme, at desktop and phone widths; critical text is outside closed disclosures, On this page lists are shown, the home-page doors are whole-card links, the cheat sheet prints on one page, the home page's routes are in the first screen at 1440x900, and Run the example's first command and its working Copy button are in the first screen at 390x844.`);
