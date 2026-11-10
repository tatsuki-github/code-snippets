export type ImageSize = { width: number; height: number };
export type FocalPoint = { x: number; y: number };
export type CropRect = ImageSize & { x: number; y: number };

const validDimension = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;
const unit = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;

/** 画像上で指定比率を満たす最大の矩形を求める。焦点は 0〜1 の正規化座標、戻り値は元画像の座標。 */
export function computeFocalCrop(image: ImageSize, target: ImageSize, focal: FocalPoint): CropRect {
  if (!validDimension(image?.width) || !validDimension(image?.height)
    || !validDimension(target?.width) || !validDimension(target?.height)) throw new RangeError('寸法は正の有限数が必要です');
  if (!unit(focal?.x) || !unit(focal?.y)) throw new RangeError('焦点は 0〜1 の範囲で指定してください');
  const ratio = target.width / target.height;
  const width = Math.min(image.width, image.height * ratio);
  const height = Math.min(image.height, image.width / ratio);
  if (!validDimension(width) || !validDimension(height)) throw new RangeError('比率が数値範囲外です');
  return {
    x: Math.max(0, Math.min(image.width - width, focal.x * image.width - width / 2)),
    y: Math.max(0, Math.min(image.height - height, focal.y * image.height - height / 2)),
    width,
    height,
  };
}
