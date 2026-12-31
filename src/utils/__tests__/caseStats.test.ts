import { describe, expect, it } from 'vitest';
import { statsRangeSince, summarizeCaseEvents } from '../caseStats';
import type { CaseEventRecord } from '../events';

const NOW = Date.parse('2026-12-30T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

function event(
  caseId: string,
  type: CaseEventRecord['event'],
  channel?: string,
  daysAgo = 0
): CaseEventRecord {
  return {
    case_id: caseId,
    event: type,
    channel: channel ?? null,
    created_at: new Date(NOW - daysAgo * DAY).toISOString(),
  };
}

const SAMPLE_EVENTS: CaseEventRecord[] = [
  event('001', 'view'),
  event('001', 'view'),
  event('002', 'view'),
  event('001', 'qr_scan', 'qr-case-001'),
  event('003', 'qr_scan', 'qr-case-003'),
  event('003', 'qr_scan', 'qr-case-003', 10),
  event('001', 'contact', 'whatsapp'),
  event('001', 'contact', 'whatsapp'),
  event('002', 'contact', 'call'),
  event('001', 'contact', 'vcard', 20),
];

describe('summarizeCaseEvents', () => {
  it('aggregates views, QR scans and contact channels with descending counts', () => {
    const summary = summarizeCaseEvents(SAMPLE_EVENTS);
    expect(summary.total).toBe(SAMPLE_EVENTS.length);
    expect(summary.views).toEqual([
      { key: '001', count: 2 },
      { key: '002', count: 1 },
    ]);
    expect(summary.scans).toEqual([
      { key: '003', count: 2 },
      { key: '001', count: 1 },
    ]);
    expect(summary.contacts).toEqual([
      { key: 'whatsapp', count: 2 },
      { key: 'call', count: 1 },
      { key: 'vcard', count: 1 },
    ]);
  });

  it('filters events by range and ignores rows with invalid timestamps', () => {
    const summary = summarizeCaseEvents(SAMPLE_EVENTS, statsRangeSince('7d', NOW));
    expect(summary.total).toBe(8);
    // The 10-day-old scan and the 20-day-old vCard tap are excluded
    expect(summary.scans).toEqual([
      { key: '001', count: 1 },
      { key: '003', count: 1 },
    ]);
    expect(summary.contacts).toEqual([
      { key: 'whatsapp', count: 2 },
      { key: 'call', count: 1 },
    ]);

    const withBadRow = summarizeCaseEvents(
      [...SAMPLE_EVENTS, { case_id: '001', event: 'view', created_at: 'not-a-date' }],
      statsRangeSince('30d', NOW)
    );
    expect(withBadRow.total).toBe(10);
  });

  it('falls back to "other" for contact events without a channel', () => {
    const summary = summarizeCaseEvents([event('001', 'contact')]);
    expect(summary.contacts).toEqual([{ key: 'other', count: 1 }]);
  });

  it('breaks ties alphabetically by key', () => {
    const summary = summarizeCaseEvents([
      event('002', 'view'),
      event('001', 'view'),
      event('003', 'view'),
    ]);
    expect(summary.views.map((item) => item.key)).toEqual(['001', '002', '003']);
  });
});

describe('statsRangeSince', () => {
  it('returns null for all-time and epoch milliseconds for 7d / 30d', () => {
    expect(statsRangeSince('all', NOW)).toBeNull();
    expect(statsRangeSince('7d', NOW)).toBe(NOW - 7 * DAY);
    expect(statsRangeSince('30d', NOW)).toBe(NOW - 30 * DAY);
  });
});
