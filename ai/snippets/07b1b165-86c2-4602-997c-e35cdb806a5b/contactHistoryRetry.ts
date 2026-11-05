export type ContactHistoryPageOk<T> = { ok: true; data: T[] };
export type ContactHistoryPageErr = { ok: false; message: string };
export type ContactHistoryPageResult<T> = ContactHistoryPageOk<T> | ContactHistoryPageErr;

/**
 * 一覧取得直後に Backlog 検索へ未反映の課題がある場合に備え、
 * 対象 issueKey が現れるか最大試行回数まで再取得する。
 */
export async function fetchContactHistoryUntilIssueAppears<T extends { issueKey: string }>(options: {
  fetchPage: () => Promise<ContactHistoryPageResult<T>>;
  issueKey: string;
  maxAttempts: number;
  delaysMsBeforeRetry: readonly number[];
  sleep: (ms: number) => Promise<void>;
}): Promise<ContactHistoryPageResult<T>> {
  const { fetchPage, issueKey, maxAttempts, delaysMsBeforeRetry, sleep } = options;

  let lastResult: ContactHistoryPageResult<T> = {
    ok: false,
    message: '問い合わせ履歴を取得できませんでした',
  };

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const result = await fetchPage();
    lastResult = result;

    if (result.ok && result.data.some((item) => item.issueKey === issueKey)) {
      return result;
    }

    const isLastAttempt = attempt === maxAttempts - 1;
    if (isLastAttempt) {
      return result;
    }

    const delayMs = delaysMsBeforeRetry[attempt] ?? 0;
    if (delayMs > 0) {
      await sleep(delayMs);
    }
  }

  return lastResult;
}
