export type SqsRecord = { messageId: string; body: string };
export type SqsBatchResponse = { batchItemFailures: { itemIdentifier: string }[] };

/** Lambda の ReportBatchItemFailures 用。FIFO では最初の失敗以降を未処理のまま返す。 */
export async function processSqsBatch<T extends SqsRecord>(
  event: { Records: readonly T[] },
  processRecord: (record: T) => unknown | Promise<unknown>,
  mode: 'standard' | 'fifo',
): Promise<SqsBatchResponse> {
  const ids = new Set<string>();
  for (const { messageId } of event.Records) {
    if (typeof messageId !== 'string' || !messageId.trim() || ids.has(messageId)) {
      throw new TypeError('SQS batch contains a missing or duplicate messageId');
    }
    ids.add(messageId);
  }

  const batchItemFailures: SqsBatchResponse['batchItemFailures'] = [];
  for (const record of event.Records) {
    if (mode === 'fifo' && batchItemFailures.length > 0) {
      batchItemFailures.push({ itemIdentifier: record.messageId });
      continue;
    }
    try {
      await processRecord(record);
    } catch {
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }
  return { batchItemFailures };
}
