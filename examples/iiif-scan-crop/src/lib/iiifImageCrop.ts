type Rectangle = { x: number; y: number; width: number; height: number };

export function planIiifImageCrop(
  serviceId: string, image: { width: number; height: number }, requested: Rectangle, maxWidth: number,
) {
  const service = new URL(serviceId);
  if (service.protocol !== 'https:' || service.username || service.password || /[?#]/.test(serviceId)) {
    throw new TypeError('Invalid IIIF service URL');
  }
  const positive = (value: number) => Number.isSafeInteger(value) && value > 0;
  if (![image.width, image.height, requested.width, requested.height, maxWidth].every(positive) ||
      !Number.isSafeInteger(requested.x) || !Number.isSafeInteger(requested.y) ||
      !Number.isSafeInteger(requested.x + requested.width) || !Number.isSafeInteger(requested.y + requested.height)) {
    throw new RangeError('Invalid IIIF image dimensions');
  }
  const x = Math.max(0, requested.x);
  const y = Math.max(0, requested.y);
  const width = Math.min(image.width, requested.x + requested.width) - x;
  const height = Math.min(image.height, requested.y + requested.height) - y;
  if (width <= 0 || height <= 0) throw new RangeError('IIIF region is outside the image');
  const outputWidth = Math.min(width, maxWidth);
  const region = [x, y, width, height].join(',');
  return { region: { x, y, width, height }, outputWidth,
    url: service.href.replace(/\/+$/, '') + '/' + region + '/' + outputWidth + ',/0/default.jpg' };
}
