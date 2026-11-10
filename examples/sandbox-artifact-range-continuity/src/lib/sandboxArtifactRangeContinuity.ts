type Progress = { offset: number; total: number; etag: string };
type Response = { status: number; etag: string; range: string; bodyBytes: number };

export function continueSandboxDownload(progress: Progress, response: Response) {
  if (!Number.isSafeInteger(progress.offset) || progress.offset < 0 || !Number.isSafeInteger(progress.total) ||
      progress.total <= progress.offset || !/^"[^"\r\n]+"$/.test(progress.etag)) throw new Error('Invalid partial download state');
  const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.range);
  if (response.status !== 206 || response.etag !== progress.etag || !range) throw new Error('Download identity or range changed');
  const [start, end, total] = range.slice(1).map(Number);
  if (![start, end, total].every(Number.isSafeInteger) || start !== progress.offset || total !== progress.total ||
      end < start || end >= total || response.bodyBytes !== end - start + 1) throw new Error('Invalid download chunk bounds');
  return { offset: end + 1, complete: end + 1 === total };
}
