import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dist, pages } from './dist';

/* Every page carries one canonical link and one set of share tags, and the share image is a real 1200x630 PNG on the site's own origin. */
const ORIGIN = 'https://laptop-to-cluster.org';

const tags = (html: string, pattern: RegExp): string[] => [...html.matchAll(pattern)].map((match) => match[0]);
const meta = (html: string, key: 'property' | 'name', value: string): string[] =>
  tags(html, /<meta\b[^>]*>/g).filter((tag) => new RegExp(`\\b${key}="${value}"`).test(tag))
    .map((tag) => /\bcontent="([^"]*)"/.exec(tag)?.[1] ?? '');

const checked = new Set<string>();
const expectPng = (url: string): void => {
  if (checked.has(url)) return;
  const file = join(dist, new URL(url).pathname);
  expect(existsSync(file)).toBe(true);
  const bytes = readFileSync(file);
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(bytes.readUInt32BE(16)).toBe(1200);
  expect(bytes.readUInt32BE(20)).toBe(630);
  checked.add(url);
};

describe('page metadata', () => {
  it('has pages to check', () => expect(pages.length).toBeGreaterThan(20));

  for (const { path, html } of pages) {
    it(`${path} carries canonical, Open Graph and Twitter tags`, () => {
      const canonical = tags(html, /<link\b[^>]*\brel="canonical"[^>]*>/g);
      expect(canonical).toHaveLength(1);
      const canonicalUrl = /\bhref="([^"]*)"/.exec(canonical[0])?.[1] ?? '';
      expect(canonicalUrl.startsWith(`${ORIGIN}/`)).toBe(true);

      expect(meta(html, 'property', 'og:title')).toHaveLength(1);
      expect(meta(html, 'property', 'og:description')).toHaveLength(1);

      const image = meta(html, 'property', 'og:image');
      expect(image).toHaveLength(1);
      expect(image[0].startsWith(`${ORIGIN}/`)).toBe(true);
      expectPng(image[0]);
      expect(meta(html, 'property', 'og:image:width')).toEqual(['1200']);
      expect(meta(html, 'property', 'og:image:height')).toEqual(['630']);
      expect(meta(html, 'property', 'og:image:alt')).toHaveLength(1);
      expect(meta(html, 'property', 'og:image:alt')[0].length).toBeGreaterThan(0);

      expect(meta(html, 'name', 'twitter:card')).toEqual(['summary_large_image']);
      expect(meta(html, 'name', 'twitter:image')).toEqual(image);
      expect(meta(html, 'name', 'twitter:image:alt')).toHaveLength(1);
      expect(meta(html, 'name', 'twitter:image:alt')).toEqual(meta(html, 'property', 'og:image:alt'));

      expect(/<html\b[^>]*\blang="en"/.test(html)).toBe(true);
    });
  }

  it('serves the share image as a 1200x630 PNG from the built site', () => {
    const url = meta(pages[0].html, 'property', 'og:image')[0];
    checked.delete(url); // check the file itself, even when a page test already has
    expectPng(url);
  });
});
