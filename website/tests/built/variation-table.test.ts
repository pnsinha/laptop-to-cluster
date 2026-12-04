import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { CURRENT_PBS_RECORD_ID } from '../../src/content/current-record';
import { SYSTEMS, type SystemName } from '../../src/content/systems';
import { pages, text } from './dist';

/* Check 2 and 3: the "What varies by center" table renders on Module 4 only, from the rows in
   cluster-values.yml; it carries no status word and no evidence badge (badges belong only on the home
   page, Module 2 and the milestone pages); its test-record column prints only the record's own words;
   the published anchors its rows point at still exist; each row's "Why it varies" sentence is on its own
   full-width line under the row, tied to the row's header. */
type Form = { form?: string; note?: string };
const rows = parse(readFileSync(new URL('../../src/content/cluster-values.yml', import.meta.url), 'utf8')) as { id: string; label: string; slurm?: Form; pbs?: Form; both?: Form; anvil_from?: string[]; pbs_from?: string[]; why: { text: string } }[];
const anchors = JSON.parse(readFileSync(new URL('./anchors.json', import.meta.url), 'utf8')) as Record<string, string[]>;
const where = ['/guide/slurm-and-pbs-templates/'];
const tables = pages.flatMap(({ path, html }) => [...html.matchAll(/<div class="vt not-content" data-source-id="([^"]+)"(?: data-pbs-source-id="([^"]+)")?>([\s\S]*?)<\/table><\/div>/g)].map((match) => ({ path, id: match[1], pbsId: match[2], block: match[3] })));
const readRecord = (recordId: string) => parse(readFileSync(new URL(`../../src/content/applicability/${recordId}.yml`, import.meta.url), 'utf8'));
/* The record's own sentence for a pointer such as assumptions.1 or result.checks.0. */
const item = (record: Record<string, any>, ref: string) => (ref.startsWith('result.checks') ? record.result.checks : record[ref.split('.')[0]])[Number(ref.split('.')[1 + (ref.startsWith('result') ? 1 : 0)])];
const month = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
/* Text without spaces or backticks, so a note's `commands` compare with their <code> rendering. */
const squash = (value: string) => value.replace(/[\s`]/g, '');
const shown = (form: Form) => [form.form, form.note].filter((value): value is string => Boolean(value));

describe('What varies by center table', () => {
  it('appears on Module 4, and nowhere else', () => {
    expect(tables.map(({ path }) => path).sort()).toEqual([...where].sort());
  });
  it('shows the PBS test record on Module 4', () => {
    expect(tables.find(({ path }) => path === '/guide/slurm-and-pbs-templates/')?.pbsId).toBe(CURRENT_PBS_RECORD_ID);
  });
  for (const { path, id, pbsId, block } of tables) {
    const record = readRecord(id);
    const pbsRecord = pbsId ? readRecord(pbsId) : undefined;
    describe(path, () => {
      it('has one row per cluster-values row, with both scheduler forms or the one form they share, and its why line', () => {
        for (const row of rows) {
          const tr = new RegExp(`<tr[^>]*data-row="${row.id}"[\\s\\S]*?</tr>`).exec(block)?.[0] ?? '';
          expect(text(tr), row.id).toContain(row.label);
          const forms = row.both ? [row.both] : [row.slurm!, row.pbs!];
          for (const value of forms.flatMap(shown)) expect(squash(text(tr)), row.id).toContain(squash(value));
          expect([...tr.matchAll(/<td\b/g)], row.id).toHaveLength((row.both ? 2 : 3) + (pbsRecord ? 1 : 0));
          if (row.both) expect(tr, row.id).toContain('colspan="2"');
          expect(tr, row.id).toContain(`id="vt-${row.id}"`);
          const why = new RegExp(`<tr[^>]*data-why="${row.id}"[\\s\\S]*?</tr>`).exec(block)?.[0] ?? '';
          expect(why, row.id).toContain(`headers="vt-${row.id}"`);
          expect(why, row.id).toContain(`colspan="${pbsRecord ? 5 : 4}"`);
          expect(text(why), row.id).toContain(text(`Why it varies: ${row.why.text}`));
        }
      });
      it('carries no evidence badge and no status word', () => {
        expect(record.status).toBe('validated');
        expect(block).not.toContain('evidence-badge');
        expect(text(block)).not.toMatch(/\bTested\b|Shim-tested|Designed, not run/);
      });
      it('names the system and links its record on a visible line, without a status, and keeps links out of the header row', () => {
        const header = /<th[^>]*class="vt__anvil"[^>]*>([\s\S]*?)<\/th>/.exec(block)![1];
        const system = SYSTEMS[record.environment.public_name as SystemName].where;
        expect(text(header)).toBe(`${system} From the test record`);
        /* The header row is hidden while the table stacks; a link in it would take keyboard focus out of sight. */
        const thead = /<thead[\s\S]*?<\/thead>/.exec(block)![0];
        expect(thead).not.toMatch(/<a\b|tabindex/);
        const source = /<p class="vt__source">([\s\S]*?)<\/p>/.exec(block)![1];
        const pbsSystem = pbsRecord ? SYSTEMS[pbsRecord.environment.public_name as SystemName].where : '';
        const pbsLine = pbsRecord ? ` ${pbsSystem} column: from the PBS test record, ${month(pbsRecord.validation_date)}.` : '';
        expect(text(source).replace(/ ,/g, ',').replace(/ \./g, '.')).toBe(`${system} column: from the test record, ${month(record.validation_date)}.${pbsLine}`);
        expect(source).toContain(`href="/applicability/${id}/"`);
        if (pbsRecord) {
          expect(source).toContain(`href="/applicability/${pbsId}/"`);
          const pbsHeader = /<th[^>]*class="vt__pbs"[^>]*>([\s\S]*?)<\/th>/.exec(block)![1];
          expect(text(pbsHeader)).toBe(`${pbsSystem} From the PBS test record`);
          expect(block).toContain(`data-label="${pbsSystem} (PBS test record)"`);
        }
        expect(block.indexOf('vt__source')).toBeLessThan(block.indexOf('<table'));
        expect(block).toContain(`data-label="${system} (test record)"`);
      });
      it('labels the generic columns as syntax references', () => {
        expect(text(block).match(/Generic syntax reference/g)).toHaveLength(2);
      });
      it('prints the record’s own words in the record cells and "Not recorded" elsewhere', () => {
        for (const row of rows) {
          const cell = new RegExp(`data-row="${row.id}"[\\s\\S]*?<td[^>]*class="vt__anvil"[^>]*>([\\s\\S]*?)</td>`).exec(block)![1];
          if (!row.anvil_from?.length) { expect(text(cell), row.id).toBe('Not recorded'); continue; }
          expect(text(cell), row.id).toBe(text(row.anvil_from.map((ref) => item(record, ref)).join(' ')));
        }
        if (!pbsRecord) return;
        for (const row of rows) {
          const cell = new RegExp(`data-row="${row.id}"[\\s\\S]*?<td[^>]*class="vt__pbs"[^>]*>([\\s\\S]*?)</td>`).exec(block)![1];
          if (!row.pbs_from?.length) { expect(text(cell), row.id).toBe('Not recorded'); continue; }
          expect(text(cell), row.id).toBe(text(row.pbs_from.map((ref) => item(pbsRecord, ref)).join(' ')));
        }
      });
    });
  }
  it('keeps the published anchors its rows link to', () => {
    const wanted: [string, string][] = [['/guide/baseline-single-node-pattern/', 'what-varies-by-center'], ['/adoption/evaluate/', 'assumptions-about-your-center'], ['/start/', 'record-your-local-values'], ['/start/', 'get-the-container-image']];
    for (const [path, id] of wanted) {
      expect(anchors[path]).toContain(id);
      expect(pages.find((page) => page.path === path)!.html).toContain(`id="${id}"`);
    }
  });
});
