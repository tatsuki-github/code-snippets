/** scrollHeight が clientHeight を超えるときだけ縦スクロールが必要 */
export function elementNeedsVerticalScroll(
  element: Pick<HTMLElement, 'scrollHeight' | 'clientHeight'>,
  tolerancePx = 1,
): boolean {
  return element.scrollHeight > element.clientHeight + tolerancePx;
}
