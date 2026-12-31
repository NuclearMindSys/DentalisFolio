import type { CaseEventRecord } from './events';

export interface CountedItem {
  key: string;
  count: number;
}

export interface CaseEventSummary {
  total: number;
  views: CountedItem[];
  scans: CountedItem[];
  contacts: CountedItem[];
}

export type StatsRange = 'all' | '7d' | '30d';

function sortedCounts(map: Map<string, number>): CountedItem[] {
  return [...map.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/**
 * Aggregates raw `case_events` rows for the admin Insights tab:
 * views per case, QR scans per case, contact clicks per channel.
 * When `sinceMs` is given, events older than it (or without a valid
 * timestamp) are ignored.
 */
export function summarizeCaseEvents(
  events: CaseEventRecord[],
  sinceMs?: number | null
): CaseEventSummary {
  const views = new Map<string, number>();
  const scans = new Map<string, number>();
  const contacts = new Map<string, number>();
  let total = 0;

  for (const item of events) {
    if (typeof sinceMs === 'number') {
      const timestamp = item.created_at ? Date.parse(item.created_at) : NaN;
      if (Number.isNaN(timestamp) || timestamp < sinceMs) continue;
    }
    total += 1;

    if (item.event === 'view') {
      views.set(item.case_id, (views.get(item.case_id) ?? 0) + 1);
    } else if (item.event === 'qr_scan') {
      scans.set(item.case_id, (scans.get(item.case_id) ?? 0) + 1);
    } else if (item.event === 'contact') {
      const channel = item.channel || 'other';
      contacts.set(channel, (contacts.get(channel) ?? 0) + 1);
    }
  }

  return {
    total,
    views: sortedCounts(views),
    scans: sortedCounts(scans),
    contacts: sortedCounts(contacts),
  };
}

export function statsRangeSince(range: StatsRange, nowMs = Date.now()): number | null {
  if (range === '7d') return nowMs - 7 * 24 * 60 * 60 * 1000;
  if (range === '30d') return nowMs - 30 * 24 * 60 * 60 * 1000;
  return null;
}
