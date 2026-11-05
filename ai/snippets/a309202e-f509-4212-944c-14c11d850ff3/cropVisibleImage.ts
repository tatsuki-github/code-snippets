export type VisibleCrop = {
  x: number;
  y: number;
  w: number;
  h: number;
  origW: number;
  origH: number;
};

export type CroppedRaster = {
  blob: Blob;
  file: File;
  crop: VisibleCrop;
  changed: boolean;
};

const ALPHA_MIN = 8;

function skipCrop(type: string): boolean {
  return type.includes('svg') || type.includes('xml');
}

function identityCrop(width: number, height: number): VisibleCrop {
  return { x: 0, y: 0, w: width, h: height, origW: width, origH: height };
}

function loadBitmap(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image'));
    };
    image.src = url;
  });
}

function visibleBbox(data: Uint8ClampedArray, width: number, height: number): VisibleCrop | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] <= ALPHA_MIN) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return {
    x: minX,
    y: minY,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
    origW: width,
    origH: height,
  };
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode cropped PNG'));
    }, 'image/png');
  });
}

export async function cropRasterToVisible(source: Blob, filename = 'sticker.png'): Promise<CroppedRaster> {
  const type = source.type || 'image/png';
  if (skipCrop(type)) {
    const file = source instanceof File ? source : new File([source], filename, { type });
    return { blob: source, file, crop: identityCrop(1, 1), changed: false };
  }
  const image = await loadBitmap(source);
  const origW = image.naturalWidth || image.width;
  const origH = image.naturalHeight || image.height;
  const canvas = document.createElement('canvas');
  canvas.width = origW;
  canvas.height = origH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || origW < 1 || origH < 1) {
    const file = source instanceof File ? source : new File([source], filename, { type });
    return { blob: source, file, crop: identityCrop(origW, origH), changed: false };
  }
  ctx.drawImage(image, 0, 0);
  const crop = visibleBbox(ctx.getImageData(0, 0, origW, origH).data, origW, origH) || identityCrop(origW, origH);
  if (crop.x === 0 && crop.y === 0 && crop.w === origW && crop.h === origH) {
    const file = source instanceof File ? source : new File([source], filename, { type });
    return { blob: source, file, crop, changed: false };
  }
  const out = document.createElement('canvas');
  out.width = crop.w;
  out.height = crop.h;
  const outCtx = out.getContext('2d');
  if (!outCtx) {
    const file = source instanceof File ? source : new File([source], filename, { type });
    return { blob: source, file, crop: identityCrop(origW, origH), changed: false };
  }
  outCtx.drawImage(canvas, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
  const blob = await canvasToPng(out);
  const base = filename.replace(/\.[^.]+$/, '') || 'sticker';
  const file = new File([blob], `${base}.png`, { type: 'image/png' });
  return { blob, file, crop, changed: true };
}

export async function cropDataUrlToVisible(dataUrl: string): Promise<string> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const cropped = await cropRasterToVisible(blob);
  if (!cropped.changed) return dataUrl;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || dataUrl));
    reader.onerror = () => reject(new Error('Failed to read cropped image'));
    reader.readAsDataURL(cropped.blob);
  });
}

export function remapFaceToCropped<T extends { left: number; top: number; width: number; height: number; rotate?: number }>(
  face: T,
  crop: VisibleCrop,
): T {
  if (crop.w < 1 || crop.h < 1 || (crop.x === 0 && crop.y === 0 && crop.w === crop.origW && crop.h === crop.origH)) {
    return face;
  }
  const leftPx = (face.left / 100) * crop.origW;
  const topPx = (face.top / 100) * crop.origH;
  const widthPx = (face.width / 100) * crop.origW;
  const heightPx = (face.height / 100) * crop.origH;
  return {
    ...face,
    left: ((leftPx - crop.x) / crop.w) * 100,
    top: ((topPx - crop.y) / crop.h) * 100,
    width: (widthPx / crop.w) * 100,
    height: (heightPx / crop.h) * 100,
  };
}

export function remapFaceFromCropped<T extends { left: number; top: number; width: number; height: number; rotate?: number }>(
  face: T,
  crop: VisibleCrop,
): T {
  if (crop.w < 1 || crop.h < 1 || crop.origW < 1 || crop.origH < 1) return face;
  if (crop.x === 0 && crop.y === 0 && crop.w === crop.origW && crop.h === crop.origH) return face;
  const leftPx = (face.left / 100) * crop.w + crop.x;
  const topPx = (face.top / 100) * crop.h + crop.y;
  const widthPx = (face.width / 100) * crop.w;
  const heightPx = (face.height / 100) * crop.h;
  return {
    ...face,
    left: (leftPx / crop.origW) * 100,
    top: (topPx / crop.origH) * 100,
    width: (widthPx / crop.origW) * 100,
    height: (heightPx / crop.origH) * 100,
  };
}
