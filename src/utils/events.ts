import { normalizeSiteKeyInput } from './siteSchema';

export type CaseEventType = 'view' | 'qr_scan' | 'contact';

export interface CaseEventRecord {
  case_id: string;
  event: CaseEventType;
  channel?: string | null;
  created_at?: string;
}

export interface EventSinkConfig {
  /** Supabase project URL, e.g. https://xxxx.supabase.co */
  url: string;
  /** Public anon key (write-only path protected by RLS). */
  anonKey: string;
  /** Site key of the doctor's site (`sites.site_key`). */
  siteKey: string;
}

export class EventError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'EventError';
    this.status = status;
  }
}

/**
 * Fire-and-forget anonymous counter used by doctor sites:
 * inserts one row into `public.case_events` with the site's anon key.
 * No personal data is sent. Callers should swallow errors (`.catch(() => {})`).
 */
export async function recordCaseEvent(
  cfg: EventSinkConfig,
  payload: { caseId: string; event: CaseEventType; channel?: string }
): Promise<void> {
  const url = cfg.url.trim().replace(/\/+$/, '');
  const anonKey = cfg.anonKey.trim();
  const siteKey = normalizeSiteKeyInput(cfg.siteKey) || 'default';
  if (!url || !anonKey) throw new EventError('Missing event sink URL or anon key.', 0);

  const res = await fetch(`${url}/rest/v1/case_events`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      case_id: payload.caseId.slice(0, 64),
      event: payload.event,
      channel: payload.channel ? payload.channel.slice(0, 32) : null,
      site_key: siteKey,
    }),
  });

  if (!res.ok) {
    let detail = '';
    try {
      detail = (await res.text()).slice(0, 200);
    } catch {
      // ignore
    }
    throw new EventError(`Event insert failed (${res.status}): ${detail}`, res.status);
  }
}
