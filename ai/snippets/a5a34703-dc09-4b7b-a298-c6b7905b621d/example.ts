import { processSqsBatch, type SqsRecord } from './sqsBatch';

export function handler(event: { Records: SqsRecord[] }) {
  return processSqsBatch(event, (record) => {
    const update = JSON.parse(record.body) as { customerId?: string };
    if (!update.customerId) throw new Error('customerId is required');
    // 実運用では永続ストアで messageId を使い、更新を冪等にする。
  }, 'standard');
}
