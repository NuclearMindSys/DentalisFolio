import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventError, recordCaseEvent } from '../events';

const sink = { url: 'https://demo.supabase.co/', anonKey: 'anon-key', siteKey: 'Dr-Salma' };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('recordCaseEvent', () => {
  it('posts a sanitized event row to the site event sink with the anon key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await recordCaseEvent(sink, { caseId: '001', event: 'qr_scan', channel: 'x'.repeat(40) });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('https://demo.supabase.co/rest/v1/case_events');
    expect(init.method).toBe('POST');
    expect(init.headers.apikey).toBe('anon-key');
    expect(init.headers.Authorization).toBe('Bearer anon-key');
    expect(JSON.parse(init.body)).toEqual({
      case_id: '001',
      event: 'qr_scan',
      channel: 'x'.repeat(32),
      site_key: 'dr-salma',
    });
  });

  it('sends a null channel when none is provided and throws EventError on failure', async () => {
    const okMock = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', okMock);
    await recordCaseEvent(sink, { caseId: '001', event: 'view' });
    expect(JSON.parse(okMock.mock.calls[0][1].body)).toEqual({
      case_id: '001',
      event: 'view',
      channel: null,
      site_key: 'dr-salma',
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 404 })));
    const failing = recordCaseEvent(sink, { caseId: '001', event: 'view' });
    await expect(failing).rejects.toBeInstanceOf(EventError);
    await expect(failing).rejects.toMatchObject({ status: 404 });
  });
});
