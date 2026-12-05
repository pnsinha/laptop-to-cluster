import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { CURRENT_PBS_RECORD_ID, CURRENT_RECORD_ID } from '../../src/content/current-record';
import { SYSTEMS, type SystemName } from '../../src/content/systems';
import { pages, text } from './dist';

/* Check 2 and 3: "What varies by center" renders on Module 4 only, as two tables from the rows in
   cluster-values.yml. The syntax table has every row, with both scheduler forms or the one form they
   share, and each row's "Why it varies" sentence on its own full-width line under it, tied to the
   row's header. The records table prints only the records' own words, for the rows either record
   mentions. Neither carries a status word or an evidence badge (badges belong only on Module 2 and the
   milestone pages), and the published anchors the rows point at still exist. */
type Form = { form?: string; note?: string };
type Row = { id: string; label: string; slurm?: Form; pbs?: Form; both?: Form; anvil_from?: string[]; pbs_from?: string[]; why: { text: string } };
const rows = parse(readFileSync(new URL('../../src/content/cluster-values.yml', import.meta.url), 'utf8')) as Row[];
const anchors = JSON.parse(readFileSync(new URL('./anchors.json', import.meta.url), 'utf8')) as Record<string, string[]>;
const MODULE_4 = '/guide/slurm-and-pbs-templates/';
const blocks = (view: 'syntax' | 'records') => pages.flatMap(({ path, html }) => [...html.matchAll(new RegExp(`<div class="vt vt--${view} not-content"([^>]*)>([\\s\\S]*?)</table></div>`, 'g'))]
  .map((match) => ({ path, attributes: match[1], block: match[2] })));
const syntax = blocks('syntax');
const records = blocks('records');
const readRecord = (recordId: string) => parse(readFileSync(new URL(`../../src/content/applicability/${recordId}.yml`, import.meta.url), 'utf8'));
/* The record's own sentence for a pointer such as assumptions.1 or result.checks.0. */
const item = (record: Record<string, any>, ref: string) => (ref.startsWith('result.checks') ? record.result.checks : record[ref.split('.')[0]])[Number(ref.split('.')[1 + (ref.startsWith('result') ? 1 : 0)])];
const month = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
/* Text without spaces or backticks, so a note's `commands` compare with their <code> rendering. */
const squash = (value: string) => value.replace(/[\s`]/g, '');
const shown = (form: Form) => [form.form, form.note].filter((value): value is string => Boolean(value));
const rowOf = (block: string, attribute: string, id: string) => new RegExp(`<tr[^>]*${attribute}="${id}"[\\s\\S]*?</tr>`).exec(block)?.[0] ?? '';
const STATUS = /\bTested\b|Shim-tested|Designed, not run/;

describe('What varies by center tables', () => {
  it('appear on Module 4, once each, and nowhere else', () => {
    expect(syntax.map(({ path }) => path)).toEqual([MODULE_4]);
    expect(records.map(({ path }) => path)).toEqual([MODULE_4]);
  });

  describe('syntax table', () => {
    const block = syntax[0]?.block ?? '';
    it('has one row per cluster-values row, with both scheduler forms or the one form they share, and its why line', () => {
      for (const row of rows) {
        const tr = rowOf(block, 'data-row', row.id);
        expect(text(tr), row.id).toContain(row.label);
        const forms = row.both ? [row.both] : [row.slurm!, row.pbs!];
        for (const value of forms.flatMap(shown)) expect(squash(text(tr)), row.id).toContain(squash(value));
        expect([...tr.matchAll(/<td\b/g)], row.id).toHaveLength(row.both ? 1 : 2);
        if (row.both) expect(tr, row.id).toContain('colspan="2"');
        expect(tr, row.id).toContain(`id="vt-${row.id}"`);
        const why = rowOf(block, 'data-why', row.id);
        expect(why, row.id).toContain(`headers="vt-${row.id}"`);
        expect(why, row.id).toContain('colspan="3"');
        expect(text(why), row.id).toContain(text(`Why it varies: ${row.why.text}`));
      }
    });
    it('labels its scheduler columns, headers and stacked cells alike, as syntax references', () => {
      expect(text(block).match(/Generic syntax reference/g)).toHaveLength(2);
      for (const label of ['Slurm (syntax)', 'PBS Pro (syntax)', 'Slurm and PBS Pro (syntax)']) expect(block).toContain(`data-label="${label}"`);
    });
    it('carries no evidence badge, no status word and no test-record cell', () => {
      expect(block).not.toContain('evidence-badge');
      expect(text(block)).not.toMatch(STATUS);
      expect(block).not.toMatch(/vt__anvil|vt__pbs|From the test record/);
    });
  });

  describe('records table', () => {
    const { attributes = '', block = '' } = records[0] ?? {};
    const record = readRecord(CURRENT_RECORD_ID);
    const pbsRecord = readRecord(CURRENT_PBS_RECORD_ID);
    const system = SYSTEMS[record.environment.public_name as SystemName].where;
    const pbsSystem = SYSTEMS[pbsRecord.environment.public_name as SystemName].where;
    it('reads the current Slurm and PBS test records', () => {
      expect(attributes).toContain(`data-source-id="${CURRENT_RECORD_ID}"`);
      expect(attributes).toContain(`data-pbs-source-id="${CURRENT_PBS_RECORD_ID}"`);
      expect(record.status).toBe('validated');
      expect(pbsRecord.status).toBe('validated');
    });
    it('names each system and links its record on a visible line above the table, without a status, and keeps links out of the header row', () => {
      expect(text(/<th[^>]*class="vt__anvil"[^>]*>([\s\S]*?)<\/th>/.exec(block)![1])).toBe(`${system} From the test record`);
      expect(text(/<th[^>]*class="vt__pbs"[^>]*>([\s\S]*?)<\/th>/.exec(block)![1])).toBe(`${pbsSystem} From the PBS test record`);
      /* The header row is hidden while the table stacks; a link in it would take keyboard focus out of sight. */
      expect(/<thead[\s\S]*?<\/thead>/.exec(block)![0]).not.toMatch(/<a\b|tabindex/);
      const source = /<p class="vt__source">([\s\S]*?)<\/p>/.exec(block)![1];
      expect(text(source).replace(/ ,/g, ',').replace(/ \./g, '.')).toBe(`${system} column: from the test record, ${month(record.validation_date)}. ${pbsSystem} column: from the PBS test record, ${month(pbsRecord.validation_date)}.`);
      expect(source).toContain(`href="/applicability/${CURRENT_RECORD_ID}/"`);
      expect(source).toContain(`href="/applicability/${CURRENT_PBS_RECORD_ID}/"`);
      expect(block.indexOf('vt__source')).toBeLessThan(block.indexOf('<table'));
      expect(block).toContain(`data-label="${system} (test record)"`);
      expect(block).toContain(`data-label="${pbsSystem} (PBS test record)"`);
    });
    it('prints the records’ own words, "Not recorded" where one record is silent, and leaves out what neither mentions', () => {
      for (const row of rows) {
        const tr = rowOf(block, 'data-row', row.id);
        if (!row.anvil_from?.length && !row.pbs_from?.length) { expect(tr, row.id).toBe(''); continue; }
        expect(text(tr), row.id).toContain(row.label);
        for (const [cls, refs, source] of [['vt__anvil', row.anvil_from, record], ['vt__pbs', row.pbs_from, pbsRecord]] as const) {
          const cell = new RegExp(`<td[^>]*class="${cls}"[^>]*>([\\s\\S]*?)</td>`).exec(tr)![1];
          expect(text(cell), `${row.id} ${cls}`).toBe(refs?.length ? text(refs.map((ref) => item(source, ref)).join(' ')) : 'Not recorded');
        }
      }
    });
    it('carries no evidence badge and no status word', () => {
      expect(block).not.toContain('evidence-badge');
      expect(text(block)).not.toMatch(STATUS);
    });
  });

  it('keeps the published anchors its rows link to', () => {
    const wanted: [string, string][] = [['/guide/slurm-and-pbs-templates/', 'what-varies-by-center'], ['/adoption/evaluate/', 'assumptions-about-your-center'], ['/start/', 'record-your-local-values'], ['/start/', 'get-the-container-image']];
    for (const [path, id] of wanted) {
      expect(anchors[path]).toContain(id);
      expect(pages.find((page) => page.path === path)!.html).toContain(`id="${id}"`);
    }
  });
});
