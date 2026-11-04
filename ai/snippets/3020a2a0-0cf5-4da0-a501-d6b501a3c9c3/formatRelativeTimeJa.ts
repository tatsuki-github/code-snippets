/**
 * ISO 等の日時文字列を日本語の相対表現にする（例: 3分前）。
 * 不正日時・未来日時は空文字（UI 非表示用）。
 */
export function formatRelativeTimeJa(
  isoLike: string | undefined | null,
  nowMs: number = Date.now(),
): string {
  if (typeof isoLike !== 'string' || !isoLike.trim()) {
    return '';
  }
  const then = Date.parse(isoLike);
  if (Number.isNaN(then)) {
    return '';
  }
  const diffMs = nowMs - then;
  if (diffMs < 0) {
    return '';
  }

  const sec = Math.floor(diffMs / 1000);
  if (sec < 60) {
    return 'たった今';
  }

  const min = Math.floor(sec / 60);
  if (min < 60) {
    return `${min}分前`;
  }

  const hour = Math.floor(min / 60);
  if (hour < 24) {
    return `${hour}時間前`;
  }

  const day = Math.floor(hour / 24);
  if (day < 30) {
    return `${day}日前`;
  }

  // 365 日未満は「ヶ月前」（floor(day/30)=12 の 360–364 日を「1年前」に落とさない）
  if (day < 365) {
    return `${Math.max(1, Math.floor(day / 30))}ヶ月前`;
  }

  return `${Math.floor(day / 365)}年前`;
}
