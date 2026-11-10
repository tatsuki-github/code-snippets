export type FrameSize = { width: number; height: number };
export type TimedMask = { x: number; y: number; width: number; height: number; startMs: number; endMs: number };

const nonNegativeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const positiveInteger = (value: unknown): value is number => nonNegativeInteger(value) && value > 0;

/** 固定領域の黒塗りを FFmpeg のフィルター引数に変換する。座標はフィルター入力フレーム上のピクセル。 */
export function buildRedactionFilter(frame: FrameSize, masks: readonly TimedMask[]): string {
  if (!positiveInteger(frame?.width) || !positiveInteger(frame?.height) || !Array.isArray(masks) || masks.length === 0) {
    throw new TypeError('フレームサイズと 1 件以上のマスクが必要です');
  }
  const filters = masks.map((mask, index) => {
    if (!nonNegativeInteger(mask?.x) || !nonNegativeInteger(mask?.y)
      || !positiveInteger(mask?.width) || !positiveInteger(mask?.height)
      || mask.width > frame.width - mask.x || mask.height > frame.height - mask.y) {
      throw new RangeError(`マスク ${index + 1} の領域がフレーム外または不正です`);
    }
    if (!nonNegativeInteger(mask.startMs) || !nonNegativeInteger(mask.endMs)
      || mask.endMs <= mask.startMs || mask.endMs > 2_147_483_647) {
      throw new RangeError(`マスク ${index + 1} の表示時刻が不正です`);
    }
    const start = (mask.startMs / 1000).toFixed(3);
    const end = (mask.endMs / 1000).toFixed(3);
    return `drawbox=x=${mask.x}:y=${mask.y}:w=${mask.width}:h=${mask.height}:color=black:t=fill:enable='gte(t,${start})*lt(t,${end})'`;
  });
  return ['setpts=PTS-STARTPTS', ...filters].join(',');
}
