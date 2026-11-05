export function isSupersededAuthFetch(
  generationAtStart: number,
  currentGeneration: number,
): boolean {
  return generationAtStart !== currentGeneration;
}

export function bumpAuthFetchGeneration(currentGeneration: number): number {
  return currentGeneration + 1;
}

/** 古い世代の /me が finally で新しい取得のロックを誤って解放しない */
export function shouldReleaseAuthFetchLockAfterMe(
  generationAtStart: number,
  currentGeneration: number,
): boolean {
  return generationAtStart === currentGeneration;
}

export type InvalidateInFlightAuthFetchResult = {
  nextGeneration: number;
  releaseConcurrentFetchLock: true;
};

/** 進行中の /me を無効化し、直後に新しい /me を開始できるようにする */
export function invalidateInFlightAuthFetch(
  currentGeneration: number,
): InvalidateInFlightAuthFetchResult {
  return {
    nextGeneration: bumpAuthFetchGeneration(currentGeneration),
    releaseConcurrentFetchLock: true,
  };
}

/** Email ログイン後の / 遷移では、/signin 開始時の古い /me 応答を無効化する */
export function shouldInvalidateAuthFetchOnPostLogin(input: {
  refreshAuthAfterLogin: boolean;
}): boolean {
  return input.refreshAuthAfterLogin;
}
