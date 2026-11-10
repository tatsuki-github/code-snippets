import { GoogleApiError, type createGoogleClient } from './googleApi';

export type CalendarSyncEvent = Record<string, unknown> & { id: string };
export type CalendarSyncChange = { kind: 'delete'; id: string } | { kind: 'upsert'; event: CalendarSyncEvent };
export type CalendarSyncBatch = { mode: 'full' | 'incremental'; nextSyncToken: string; changes: CalendarSyncChange[] };
type CalendarClient = Pick<ReturnType<typeof createGoogleClient>, 'request'>;

/** 最終ページまで読み切ってから変更と新しい同期トークンを返す。呼び出し側で両方を同じトランザクションで保存する。 */
export async function collectCalendarSync(client: CalendarClient, calendarId: string, syncToken?: string): Promise<CalendarSyncBatch> {
  if (!calendarId || calendarId === '.' || calendarId === '..' || syncToken === '') throw new TypeError('invalid Calendar ID or sync token');
  const read = async (token?: string): Promise<CalendarSyncBatch> => {
    const params = new URLSearchParams({ showDeleted: 'true', singleEvents: 'false', maxResults: '250' });
    if (token !== undefined) params.set('syncToken', token);
    const seen = new Set<string>();
    const changes: CalendarSyncChange[] = [];
    for (let pageIndex = 0; pageIndex < 200; pageIndex++) {
      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params}`;
      const page = await client.request<{ items?: CalendarSyncEvent[]; nextPageToken?: string; nextSyncToken?: string }>('GET', url);
      if (!page || (page.items !== undefined && !Array.isArray(page.items))) throw new TypeError('invalid Calendar page');
      for (const event of page.items ?? []) {
        if (typeof event?.id !== 'string' || !event.id) throw new TypeError('invalid Calendar event ID');
        changes.push(event.status === 'cancelled' && !event.recurringEventId
          ? { kind: 'delete', id: event.id }
          : { kind: 'upsert', event });
      }
      if (page.nextPageToken === undefined) {
        if (typeof page.nextSyncToken !== 'string' || !page.nextSyncToken) throw new TypeError('missing Calendar nextSyncToken');
        return { mode: token === undefined ? 'full' : 'incremental', nextSyncToken: page.nextSyncToken, changes };
      }
      if (typeof page.nextPageToken !== 'string' || !page.nextPageToken || seen.has(page.nextPageToken)) {
        throw new Error('invalid or repeated Calendar page token');
      }
      seen.add(page.nextPageToken);
      params.set('pageToken', page.nextPageToken);
    }
    throw new RangeError('Calendar sync exceeded 200 pages');
  };
  try {
    return await read(syncToken);
  } catch (error) {
    if (syncToken !== undefined && error instanceof GoogleApiError && error.status === 410) return read();
    throw error;
  }
}
