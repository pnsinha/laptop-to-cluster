import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ACKNOWLEDGMENT_DISCLAIMER, ACKNOWLEDGMENT_TEXT } from '../../src/content/acknowledgment';
import {
  ACCESS_ACKNOWLEDGMENT_TEMPLATE, ACCESS_ANVIL_ACKNOWLEDGMENT, ACCESS_CITATION, ACCESS_JETSTREAM2_ACKNOWLEDGMENT, ANVIL_CITATION,
  JETSTREAM2_CITATION, RESOURCE_ACKNOWLEDGMENTS,
} from '../../src/content/resource-acknowledgments';
import { applicabilityRecordSchema } from '../../src/content/schema';
import { SYSTEMS, SYSTEM_NAMES } from '../../src/content/systems';
import { FUNDED_READMES, read, root, trackedTextFiles } from './content-helpers';

/* An ACCESS project id is three letters and six digits (an XSEDE one began with TG-); a cluster account
   made for an ACCESS user starts with x-. Neither may appear in anything the repository publishes. */
const ALLOCATION_ID = /\b[A-Z]{3}\d{6}\b|\bTG-[A-Z]{3}\d{6}\b/i;
const ACCESS_ACCOUNT = /\bx-[a-z]{2,}\d\b/;
const anvil = RESOURCE_ACKNOWLEDGMENTS['access-anvil'];
const jetstream2 = RESOURCE_ACKNOWLEDGMENTS['access-jetstream2'];
const records = readdirSync(join(root, 'src/content/applicability')).filter((name) => name.endsWith('.yml'))
  .map((name) => parse(read(`src/content/applicability/${name}`)) as Record<string, any>);
const count = (text: string, part: string) => text.split(part).length - 1;

describe('the ACCESS acknowledgment for Purdue Anvil', () => {
  it('is ACCESS’s template with Anvil named and the allocation number left out; every other character is ACCESS’s', () => {
    expect(ACCESS_ANVIL_ACKNOWLEDGMENT).toBe(ACCESS_ACKNOWLEDGMENT_TEMPLATE
      .replace('[resource-name]', 'Anvil')
      .replace('[resource provider]', 'Purdue University')
      .replace('through allocation [allocation number]', 'through an allocation'));
    expect(anvil.text).toBe(ACCESS_ANVIL_ACKNOWLEDGMENT);
  });
  it('comes with the two citations ACCESS and Purdue ask for, each holding its own DOI link, and says who asks', () => {
    expect(anvil.citations.map(({ text }) => text)).toEqual([ACCESS_CITATION, ANVIL_CITATION]);
    expect(anvil.citations.map(({ url }) => url)).toEqual(['https://doi.org/10.1145/3569951.3597559', 'https://doi.org/10.1145/3491418.3530766']);
    for (const { text, url } of anvil.citations) expect(text).toContain(url);
    expect(anvil.citationsIntro).toBe('ACCESS and Purdue also ask for these citations:');
    expect(anvil.note).toBe('ACCESS, which allocated the time, requires this sentence and a citation of its paper; Purdue asks for a citation of its Anvil paper. The sentence is ACCESS’s, with the allocation number left out.');
    expect(anvil.sources).toEqual([
      { title: 'Acknowledging and Citing ACCESS', url: 'https://access-ci.org/about/acknowledging-access/' },
      { title: 'How to Cite Anvil', url: 'https://www.rcac.purdue.edu/anvil#citation' },
    ]);
  });
  it('names no allocation and leaves no placeholder', () => {
    expect(ACCESS_ANVIL_ACKNOWLEDGMENT).not.toMatch(/[[\]]/);
    expect(ACCESS_ANVIL_ACKNOWLEDGMENT).not.toMatch(ALLOCATION_ID);
    expect(ACCESS_ANVIL_ACKNOWLEDGMENT).toContain('through an allocation from the Advanced Cyberinfrastructure Coordination Ecosystem');
  });
  it('stays apart from the fellowship acknowledgment, which never names ACCESS', () => {
    expect(ACKNOWLEDGMENT_TEXT).not.toContain('ACCESS');
    expect(ACCESS_ANVIL_ACKNOWLEDGMENT).not.toContain('Better Scientific Software');
    expect(read('src/content/acknowledgment.ts')).not.toContain('Advanced Cyberinfrastructure Coordination Ecosystem');
  });
});

describe('the ACCESS acknowledgment for Jetstream2', () => {
  it('is ACCESS’s template with Jetstream2 named and the allocation number left out; every other character is ACCESS’s', () => {
    expect(ACCESS_JETSTREAM2_ACKNOWLEDGMENT).toBe(ACCESS_ACKNOWLEDGMENT_TEMPLATE
      .replace('[resource-name]', 'Jetstream2')
      .replace('[resource provider]', 'Indiana University')
      .replace('through allocation [allocation number]', 'through an allocation'));
    expect(jetstream2.text).toBe(ACCESS_JETSTREAM2_ACKNOWLEDGMENT);
  });
  it('comes with the Jetstream2 and ACCESS citations, each holding its own DOI link, and says who asks', () => {
    expect(jetstream2.citations.map(({ text }) => text)).toEqual([ACCESS_CITATION, JETSTREAM2_CITATION]);
    expect(jetstream2.citations.map(({ url }) => url)).toEqual(['https://doi.org/10.1145/3569951.3597559', 'https://dl.acm.org/doi/10.1145/3437359.3465565']);
    for (const { text, url } of jetstream2.citations) expect(text).toContain(url);
    expect(JETSTREAM2_CITATION).toContain('10.1145/3437359.3465565');
    expect(jetstream2.citationsIntro).toBe('ACCESS and Jetstream2 also ask for these citations:');
    expect(jetstream2.note).toBe('ACCESS, which allocated the time, requires this sentence and a citation of its paper; Jetstream2 asks for a citation of its own paper as well. The sentence is ACCESS’s, with the allocation number left out.');
    expect(jetstream2.sources).toEqual([
      { title: 'Acknowledging and Citing ACCESS', url: 'https://access-ci.org/about/acknowledging-access/' },
      { title: 'How to cite Jetstream, Jetstream2, and related services', url: 'https://jetstream-cloud.org/research/index.html#cite-jetstream' },
    ]);
  });
  it('names no allocation and leaves no placeholder', () => {
    expect(ACCESS_JETSTREAM2_ACKNOWLEDGMENT).not.toMatch(/[[\]]/);
    expect(ACCESS_JETSTREAM2_ACKNOWLEDGMENT).not.toMatch(ALLOCATION_ID);
    expect(ACCESS_JETSTREAM2_ACKNOWLEDGMENT).toContain('through an allocation from the Advanced Cyberinfrastructure Coordination Ecosystem');
  });
  it('the Jetstream2 VM requires it, and no other system claims it', () => {
    expect(SYSTEMS['Jetstream2 OpenPBS VM'].requiredAcknowledgment).toBe('access-jetstream2');
    for (const name of SYSTEM_NAMES.filter((system) => system !== 'Jetstream2 OpenPBS VM')) expect(SYSTEMS[name].requiredAcknowledgment, name).not.toBe('access-jetstream2');
  });
});

describe('resource acknowledgments and the systems that need them', () => {
  it('a record may name exactly the keys that have a text, and every key a system requires has one', () => {
    expect([...applicabilityRecordSchema.shape.resource_acknowledgment.unwrap().options].sort()).toEqual(Object.keys(RESOURCE_ACKNOWLEDGMENTS).sort());
    for (const name of SYSTEM_NAMES) {
      const key = SYSTEMS[name].requiredAcknowledgment;
      if (key) expect(RESOURCE_ACKNOWLEDGMENTS[key], name).toBeDefined();
    }
  });
  it('every entry says who requires it, names its sources, and introduces any citations', () => {
    for (const [key, entry] of Object.entries(RESOURCE_ACKNOWLEDGMENTS)) {
      expect(entry.note, key).toMatch(/requires this sentence/);
      expect(entry.sources.length, key).toBeGreaterThan(0);
      if (entry.citations.length > 0) expect(entry.citationsIntro, key).toMatch(/ask for these citations:$/);
    }
  });
  it('Purdue Anvil requires the ACCESS acknowledgment, and no other system claims it', () => {
    expect(SYSTEMS['Purdue Anvil'].requiredAcknowledgment).toBe('access-anvil');
    for (const name of SYSTEM_NAMES.filter((system) => system !== 'Purdue Anvil')) expect(SYSTEMS[name].requiredAcknowledgment, name).not.toBe('access-anvil');
  });
  it('every system a test record names says which acknowledgment it needs, so the attribution page lists them all', () => {
    expect(records.length).toBeGreaterThan(0);
    for (const record of records) {
      const name = record.environment.public_name as keyof typeof SYSTEMS;
      expect(SYSTEMS[name].requiredAcknowledgment, `${record.id} runs on ${name}: add its acknowledgment to resource-acknowledgments.ts and systems.ts first`).toBeDefined();
    }
  });
  it('every Anvil test record carries it, and a record without it, or with another key, is refused with the value to write', () => {
    const onAnvil = records.filter((record) => record.environment.public_name === 'Purdue Anvil');
    expect(onAnvil.length).toBeGreaterThan(0);
    for (const record of onAnvil) expect(record.resource_acknowledgment, record.id).toBe('access-anvil');
    const { resource_acknowledgment: _key, ...without } = onAnvil[0];
    const issues = (candidate: Record<string, any>) => {
      const result = applicabilityRecordSchema.safeParse(candidate);
      return result.success ? [] : result.error.issues.map(({ message }) => message);
    };
    expect(issues(without).join()).toContain('a run on Purdue Anvil must set resource_acknowledgment: access-anvil (ACCESS acknowledgment for Purdue Anvil)');
    expect(issues({ ...onAnvil[0], resource_acknowledgment: 'alcf' }).join()).toContain('resource_acknowledgment: alcf (Argonne Leadership Computing Facility acknowledgment) does not apply to Purdue Anvil');
    expect(issues(onAnvil[0])).toEqual([]);
  });
});

describe('the READMEs carry the ACCESS acknowledgment', () => {
  for (const path of FUNDED_READMES) {
    it(`${path} gives it and the two citations once each, after the fellowship disclaimer, inside its Acknowledgment section`, () => {
      const text = read(path);
      const start = text.indexOf('\n## Acknowledgment\n');
      expect(start).toBeGreaterThanOrEqual(0);
      const next = text.indexOf('\n## ', start + 1);
      const section = text.slice(start, next < 0 ? undefined : next);
      const disclaimer = section.indexOf(ACKNOWLEDGMENT_DISCLAIMER);
      expect(disclaimer).toBeGreaterThanOrEqual(0);
      expect(count(text, ACCESS_ANVIL_ACKNOWLEDGMENT)).toBe(1);
      expect(section.indexOf(ACCESS_ANVIL_ACKNOWLEDGMENT)).toBeGreaterThan(disclaimer);
      expect(section).toContain(`\n${anvil.citationsIntro}\n`);
      for (const citation of [ACCESS_CITATION, ANVIL_CITATION]) {
        expect(count(text, citation)).toBe(1);
        expect(section.indexOf(citation)).toBeGreaterThan(section.indexOf(ACCESS_ANVIL_ACKNOWLEDGMENT));
      }
    });
  }
});

describe('the repository', () => {
  const files = trackedTextFiles().filter(({ path }) => !path.startsWith('website/tests/') && path !== 'website/src/content/resource-acknowledgments.ts');
  it('holds no copy of the ACCESS or Anvil texts that differs from the source', () => {
    for (const { path, text } of files) {
      expect(count(text, 'Coordination Ecosystem: Services & Support'), path).toBe(count(text, ACCESS_ANVIL_ACKNOWLEDGMENT) + count(text, ACCESS_CITATION));
      expect(count(text, 'Jetstream2 at Indiana University'), path).toBe(0);
      expect(count(text, '3437359.3465565'), path).toBe(0);
      expect(count(text, '3491418.3530766'), path).toBe(count(text, ANVIL_CITATION));
      expect(count(text, '3569951.3597559'), path).toBe(count(text, ACCESS_CITATION));
    }
  });
  it('names no ACCESS allocation and no ACCESS cluster account in any tracked file', () => {
    for (const { path, text } of trackedTextFiles()) {
      expect(ALLOCATION_ID.test(text), path).toBe(false);
      expect(ACCESS_ACCOUNT.test(text), path).toBe(false);
    }
  });
});
