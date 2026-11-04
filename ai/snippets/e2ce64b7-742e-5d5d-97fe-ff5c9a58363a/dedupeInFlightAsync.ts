/**
 * 同一の非同期処理が短時間に複数回起動されても、実体の実行は1つにまとめる。
 * 後から完了したリクエストが先に成功した結果を上書きするレースを防ぐ。
 */
export function createDedupeInFlightRunner<T>(run: () => Promise<T>): () => Promise<T> {
  let inflight: Promise<T> | null = null;
  return () => {
    if (inflight !== null) {
      return inflight;
    }
    inflight = run().finally(() => {
      inflight = null;
    });
    return inflight;
  };
}
