import { planIiifImageCrop } from './iiifImageCrop';

export function run(s: { service: string; image: { width: number; height: number }; requested: Parameters<typeof planIiifImageCrop>[2]; maxWidth: number }) {
  return planIiifImageCrop(s.service, s.image, s.requested, s.maxWidth);
}
