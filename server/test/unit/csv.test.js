import { describe, it, expect } from 'vitest';
import { Readable } from 'node:stream';
import { csvCell, toCsvTransform } from '../../src/controllers/export.js';

describe('CSV export', () => {
  it('escapes formulas, quotes and commas', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('Read, then sleep')).toBe('"Read, then sleep"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(null)).toBe('');
  });
  it('streams documents through the Transform into CSV text', async () => {
    const docs = [
      { habitId: 'a', date: '2026-12-16', source: 'manual', createdAt: new Date('2026-12-16T10:00:00Z') },
      { habitId: 'b', date: '2026-12-17', source: 'github', value: 4, createdAt: new Date('2026-12-17T10:00:00Z') },
    ];
    const chunks = [];
    for await (const c of Readable.from(docs).pipe(toCsvTransform(new Map([['a', 'Read'], ['b', 'GitHub contributions']])))) chunks.push(c);
    const text = Buffer.concat(chunks).toString();
    expect(text.split('\n')[0]).toBe('date,habit,source,value,ticked_at');
    expect(text).toContain('2026-12-16,Read,manual,,2026-12-16T10:00:00.000Z');
    expect(text).toContain('2026-12-17,GitHub contributions,github,4,');
  });
});
