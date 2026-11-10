import { planImagePromotion } from './registryImagePromotionCas';

export function run(s: Parameters<typeof planImagePromotion>[0]) {
  return planImagePromotion(s);
}
