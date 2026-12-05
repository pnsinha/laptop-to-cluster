import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { pages, text } from './dist';

/* The Milestone 2 and SC26 pages take their talk facts (titles, dates, venues and links) from
   src/content/talks.yml through TalkFact, so a corrected date or a new DOI is written once. Their
   sources hold none of those facts, and the built pages show them. */
type Talk = { id: string; title: string; venue: string; event_date: string; location?: string; links: { label: string; href: string }[] };
const talks = parse(readFileSync(new URL('../../src/content/talks.yml', import.meta.url), 'utf8')) as Talk[];
const talk = (id: string) => talks.find((entry) => entry.id === id)!;
const source = (path: string) => readFileSync(new URL(`../../src/content/docs/${path}`, import.meta.url), 'utf8');
const main = (path: string) => /<main\b[\s\S]*<\/main>/.exec(pages.find((page) => page.path === path)!.html)![0];
const external = (entry: Talk) => entry.links.map(({ href }) => href).filter((href) => href.startsWith('https://'));
/* A date as the pages write it: 2026-11-17, November 17, 2026. */
const dates = (entry: Talk) => [entry.event_date, new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${entry.event_date}T00:00:00Z`))];

describe('talk facts', () => {
  it('are not written into the Milestone 2 or SC26 page sources', () => {
    for (const path of ['milestones/2.mdx', 'events/sc26-2026.mdx']) {
      const page = source(path);
      for (const entry of talks) {
        for (const date of dates(entry)) expect(page, `${path} ${entry.id}`).not.toContain(date);
        for (const href of external(entry)) expect(page, `${path} ${href}`).not.toContain(href);
      }
      expect(page, path).not.toContain(talk('sc26-research-poster').title);
    }
  });

  it('reach the Milestone 2 dissemination table', () => {
    const table = /id="dissemination"[\s\S]*?<\/table>/.exec(main('/milestones/2/'))![0];
    for (const id of ['iguide-forum-2026-poster', 'usrse26-talk', 'sc26-research-poster']) expect(text(table)).toContain(talk(id).event_date);
    expect(table).toContain(`href="${talk('usrse26-talk').links.find(({ label }) => label === 'Slides on Zenodo')!.href}"`);
    expect(table).toContain(`href="${talk('sc26-research-poster').links.find(({ label }) => label.startsWith('Poster and summary'))!.href}"`);
  });

  it('reach the SC26 page', () => {
    const poster = talk('sc26-research-poster');
    const page = main('/events/sc26-2026/');
    expect(text(page)).toContain(`Poster: ${poster.title}`);
    expect(text(page)).toContain(`Venue: ${poster.venue}, ${poster.location}, November 2026. Presented November 17, 2026.`);
    expect(text(page)).toContain(`Posters Display, Tuesday, November 17, 2026, ${poster.location}`);
    for (const href of external(poster)) expect(page).toContain(`href="${href}"`);
  });
});
