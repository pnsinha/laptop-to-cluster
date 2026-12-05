import { describe, expect, it } from 'vitest';
import { pages, text } from './dist';

/* Each door on the home page shows the time of the page it opens, as that page's kind line gives it:
   "Module 3 · Reading · about 25 min" shows "About 25 min", and a tail such as "plus any wait for a
   node" stays. Doors.astro reads the time at build time; this reads both back from the built pages,
   with its own reading of a kind line. A page whose kind line has no time fails the build. */
const home = pages.find(({ path }) => path === '/')!.html;
/* A door's line under its name reads "<who it is for> · <time>". */
const doors = [...home.matchAll(/<article class="card door" id="door-([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map(([, id, block]) => ({
  id,
  href: /<a class="door__link" href="([^"]+)"/.exec(block)?.[1] ?? '',
  time: /<p class="door__for">([\s\S]*?)<\/p>/.exec(block)?.[1]?.split(' · ').slice(1).join(' · '),
}));
const kindLine = (href: string) => {
  const path = href.split('#')[0];
  const line = /<p class="content-header__line">([\s\S]*?)<\/p>/.exec(pages.find((page) => page.path === path)?.html ?? '');
  return line ? text(line[1]) : undefined;
};
/* The part of a kind line from "about N min" to the end of its segment, first letter capitalised. */
const timeIn = (line: string) => {
  const time = line.split(' · ').find((part) => /^about \d+ min\b/.test(part));
  return time && `${time[0].toUpperCase()}${time.slice(1)}`;
};

describe('home-page doors', () => {
  it('are the three doors, each with its link', () => {
    expect(doors.map(({ id }) => id)).toEqual(['understand', 'translate', 'evaluate']);
    for (const { id, href } of doors) expect(href, id).toMatch(/^\/[^#]+\/(?:#.+)?$/);
  });

  for (const { id, href, time } of doors) {
    it(`show on the ${id} door the time that ${href} gives in its kind line`, () => {
      const line = kindLine(href);
      expect(line, `${href} has no kind line`).toBeDefined();
      expect(timeIn(line!), `${href} has no "about N min" in its kind line`).toBeDefined();
      expect(time === undefined ? undefined : text(time)).toBe(timeIn(line!));
    });
  }
});
