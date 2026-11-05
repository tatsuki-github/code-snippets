export type AuthInitPathChangeInput = {
  previousPath: string | null;
  nextPath: string;
  isInitializing: boolean;
};

/**
 * /signin → / のようにパスが変わったあと、前パス用の initializeAuth が走り続けているときは
 * 新パス用に初期化をやり直す。
 */
export function shouldResetAuthInitForPathChange(input: AuthInitPathChangeInput): boolean {
  if (!input.isInitializing) {
    return false;
  }
  if (input.previousPath === null) {
    return false;
  }
  return input.previousPath !== input.nextPath;
}
