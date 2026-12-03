import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import starlight from '@astrojs/starlight';
import canonicalPolicy from './plugins/canonical-policy.mjs';
import accessibleTables from './plugins/accessible-tables.mjs';
import noTranslateCode from './plugins/no-translate-code.mjs';
import { satteri } from '@astrojs/markdown-satteri';
import { releaseRefs } from './plugins/release-refs.mjs';
import { CURRENT_RECORD_PATH, CURRENT_PBS_RECORD_PATH } from './src/content/current-record.ts';
import { REPOSITORY_URL } from './src/content/repository.mjs';

const ORIGIN = 'https://laptop-to-cluster.org';
const SOCIAL_CARD = `${ORIGIN}/social-card.png`;
const DESCRIPTION = 'Translate a multi-service Docker Compose stack to a scheduler-managed HPC allocation with Slurm or PBS and Apptainer.';
/* The card's own text, word for word: the image is static, so this changes only when the image is rendered again (DESIGN.md). */
const SOCIAL_CARD_ALT = 'Laptop-to-Cluster Guide. Bridging the Laptop-to-Cluster Gap. Translate a multi-service Docker Compose stack to a scheduler-managed HPC allocation with Slurm or PBS and Apptainer. laptop-to-cluster.org';
const REPOSITORY = REPOSITORY_URL;

/* github-light and github-dark are kept, except for the few colours that fall under 4.5:1 on the
   code surface (--surface in both themes). Those are swapped for a darker or lighter neighbour. */
export const CODE_CONTRAST = {
  light: { '#6A737D': '#57606A', '#22863A': '#116329', '#D73A49': '#B31D28', '#E36209': '#953800' },
  dark: { '#6A737D': '#8B949E' },
};

export const codeContrast = {
  name: 'l2c-code-contrast',
  span(node) {
    const style = node.properties?.style;
    if (typeof style !== 'string') return;
    node.properties.style = style.replace(/--shiki-(light|dark):(#[0-9a-fA-F]{6})\b/g, (match, theme, colour) => {
      const swap = CODE_CONTRAST[theme][colour.toUpperCase()];
      return swap ? `--shiki-${theme}:${swap}` : match;
    });
  },
};

/* Small scripts every page carries. The first opens every closed disclosure in the main
   content before printing and closes it again afterwards, so collapsed material prints. The
   last opens the disclosure that holds a fragment target and scrolls to it, so a link into
   collapsed content lands on visible text in every browser: on load (once the body is parsed,
   since it runs in the head) and on every hashchange. */
const PRINT_DISCLOSURES = "(()=>{let o=[];addEventListener('beforeprint',()=>{o=[...document.querySelectorAll('main details:not([open])')];o.forEach((d)=>{d.open=true})});addEventListener('afterprint',()=>o.forEach((d)=>{d.open=false}))})()";
/* Marks a scripted page (data-l2c-js, which custom.css needs before it honours Starlight's data-theme="dark"), then keeps the theme-color meta in effect on the page's own canvas: the metas follow the OS by their media queries, and a stored choice can set data-theme the other way. */
const THEME_COLOR_SYNC = "(()=>{const r=document.documentElement;r.dataset.l2cJs='';const f=()=>{const t=r.dataset.theme;if(!t)return;document.querySelectorAll('meta[name=theme-color][media]').forEach((e)=>{e.dataset.media||(e.dataset.media=e.media);e.media=e.dataset.media.includes(t)?'all':'not all'})};f();new MutationObserver(f).observe(r,{attributes:true,attributeFilter:['data-theme']})})()";
const OPEN_FRAGMENT_TARGET = "(()=>{const f=()=>{if(!location.hash)return;const t=document.getElementById(decodeURIComponent(location.hash.slice(1)));if(!t)return;let d=t.closest('details'),n=0;while(d){d.open=true;n++;d=d.parentElement&&d.parentElement.closest('details')}if(n)t.scrollIntoView()};addEventListener('hashchange',f);document.readyState==='loading'?addEventListener('DOMContentLoaded',f):f()})()";

/* The only two preloads: the serif roman (headings and prose) and Plex Sans Regular (interface). Keep these paths in step with the @font-face rules in custom.css. */
const PRELOADED_FONTS = [
  '/fonts/source-serif-4-5.3.0/source-serif-4-latin-wght-normal.woff2',
  '/fonts/ibm-plex-sans-1.1.0/IBMPlexSans-Regular-Latin1.woff2',
];

export default defineConfig({
  site: 'https://laptop-to-cluster.org',
  output: 'static',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'never' },
  integrations: [
    starlight({
      title: 'Laptop-to-Cluster Guide',
      description: DESCRIPTION,
      social: [{ icon: 'github', label: 'GitHub repository', href: REPOSITORY }],
      customCss: ['./src/styles/custom.css'],
      editLink: { baseUrl: `${REPOSITORY}/edit/main/website/` },
      routeMiddleware: './src/route-middleware.ts',
      /* Groups follow the reading order: the learning path first, then what center staff need to
         decide (the evaluation guide and the test records), then what a reader needs mid-task, then
         the milestones, then the project record. The pager follows this order; Troubleshooting sets
         its own Previous so the learner's path runs from Evaluate and adopt, not from a test record. */
      sidebar: [
        { label: 'Guide', link: '/resources/' },
        { label: 'Learning path', items: [
          /* Numbered as the pages call themselves ("Module 4"), so a reader sent to a module can find it; the pager shows the same labels. */
          'guide/tour',
          { label: '1. Scheduler as orchestrator', slug: 'guide/scheduler-as-orchestrator' },
          'start',
          { label: '2. Baseline pattern', slug: 'guide/baseline-single-node-pattern' },
          { label: '3. Translate a Compose file', slug: 'guide/compose-to-hpc-translation' },
          { label: '4. Slurm and PBS templates', slug: 'guide/slurm-and-pbs-templates' },
          { label: '5. Apptainer and Charliecloud', slug: 'guide/apptainer-and-charliecloud' },
        ] },
        { label: 'For center staff', items: [
          'adoption/evaluate',
          { label: 'Test record: Anvil (Slurm)', link: CURRENT_RECORD_PATH },
          { label: 'Test record: Polaris (PBS)', link: CURRENT_PBS_RECORD_PATH },
        ] },
        { label: 'While you run it', items: [
          { label: 'Troubleshooting', slug: 'diagnostics' },
          { label: 'Cheat sheet', slug: 'about/cheat-sheet' },
          'about/glossary',
        ] },
        { label: 'Milestones', items: [
          { label: 'Milestone 1', slug: 'milestones/1' },
          { label: 'Milestone 2', slug: 'milestones/2' },
        ] },
        { label: 'Project', collapsed: true, items: [
          { label: 'About the project', slug: 'about/project' },
          { label: 'Talks & papers', slug: 'about/talks-and-papers' },
          { label: 'Attribution and licenses', slug: 'about/attribution' },
          { label: 'Accessibility', slug: 'about/accessibility' },
          { label: 'Support', slug: 'about/support' },
        ] },
      ],
      tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
      pagination: true,
      lastUpdated: false,
      credits: false,
      expressiveCode: false,
      markdown: { headingLinks: false },
      head: [
        { tag: 'link', attrs: { rel: 'alternate', type: 'application/rss+xml', title: 'Laptop-to-Cluster updates', href: `${ORIGIN}/feed.xml` } },
        ...PRELOADED_FONTS.map((href) => ({ tag: 'link', attrs: { rel: 'preload', href, as: 'font', type: 'font/woff2', crossorigin: 'anonymous' } })),
        { tag: 'meta', attrs: { property: 'og:image', content: SOCIAL_CARD } },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
        { tag: 'meta', attrs: { property: 'og:image:alt', content: SOCIAL_CARD_ALT } },
        { tag: 'meta', attrs: { name: 'twitter:image', content: SOCIAL_CARD } },
        { tag: 'meta', attrs: { name: 'twitter:image:alt', content: SOCIAL_CARD_ALT } },
        { tag: 'meta', attrs: { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#fbf9f4' } },
        { tag: 'meta', attrs: { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#131a29' } },
        { tag: 'script', content: THEME_COLOR_SYNC },
        { tag: 'script', content: PRINT_DISCLOSURES },
        { tag: 'script', content: OPEN_FRAGMENT_TARGET },
      ],
      components: {
        Hero: './src/components/starlight/Hero.astro',
        PageTitle: './src/components/starlight/PageTitle.astro',
        Footer: './src/components/starlight/Footer.astro',
        ThemeSelect: './src/components/starlight/ThemeSelect.astro',
      },
    }),
    sitemap(),
    canonicalPolicy(),
    accessibleTables(),
    noTranslateCode(),
  ],
  markdown: {
    processor: satteri({ features: { headingAttributes: true, smartPunctuation: true }, mdastPlugins: [releaseRefs] }),
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
      wrap: false,
      langs: ['bash', 'python', 'sh', 'yaml'],
      transformers: [codeContrast],
    },
  },
});
