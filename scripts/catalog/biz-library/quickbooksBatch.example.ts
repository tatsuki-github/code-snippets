import { correlateQboBatch, type QboBatchItem } from './quickbooksBatch';

export function run(s: { ids: string[]; response: { BatchItemResponse: QboBatchItem[] } }) {
  return correlateQboBatch(s.ids.map((id) => ({ id, responseKey: 'Invoice' })), s.response);
}
