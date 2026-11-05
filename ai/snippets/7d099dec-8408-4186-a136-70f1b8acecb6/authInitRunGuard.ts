/**
 * AuthContext の initializeAuth 実行世代。
 * /signin 離脱後に遅延完了した init が認証状態を上書きしないようにする。
 */

export function bumpAuthInitRunId(currentRunId: number): number {
  return currentRunId + 1;
}

export function isSupersededAuthInitRun(
  runIdAtStart: number,
  currentRunId: number,
): boolean {
  return runIdAtStart !== currentRunId;
}

export type ShouldApplyUnauthenticatedFromInitInput = {
  runIdAtStart: number;
  currentRunId: number;
  effectMounted: boolean;
};

/** initializeAuth 末尾で unauthenticated を書いてよいか */
export function shouldApplyUnauthenticatedFromInit(
  input: ShouldApplyUnauthenticatedFromInitInput,
): boolean {
  if (isSupersededAuthInitRun(input.runIdAtStart, input.currentRunId)) {
    return false;
  }
  return input.effectMounted;
}
