export const DEFAULT_IMAGE_GENERATION_MODEL = 'gpt-image-2';

const LEGACY_NOVA_CANVAS_MODELS = new Set(['nova-canvas', 'amazon-nova-canvas']);

export function isLegacyNovaCanvasModel(modelId?: string): boolean {
  return Boolean(modelId && LEGACY_NOVA_CANVAS_MODELS.has(modelId));
}

/** Map retired Nova Canvas model ids to the current default GPT image model. */
export function normalizeImageGenerationModel(model?: string): string {
  if (!model || LEGACY_NOVA_CANVAS_MODELS.has(model)) {
    return DEFAULT_IMAGE_GENERATION_MODEL;
  }
  return model;
}

export type ImageGenerationModelOption = {
  id: string;
  name: string;
  isAdditional: boolean;
};

/** Build deduplicated picker options; legacy Nova Canvas models are excluded from the list. */
export function buildImageGenerationModelOptions(
  menus: Array<{ id: string; name: string; isAdditional?: boolean }>
): ImageGenerationModelOption[] {
  const seen = new Set<string>();
  const options: ImageGenerationModelOption[] = [];

  for (const menu of menus) {
    if (isLegacyNovaCanvasModel(menu.id) || seen.has(menu.id)) continue;
    seen.add(menu.id);
    options.push({
      id: menu.id,
      name: menu.name,
      isAdditional: Boolean(menu.isAdditional),
    });
  }

  if (options.length === 0) {
    return [{ id: DEFAULT_IMAGE_GENERATION_MODEL, name: 'GPT-Image-2', isAdditional: false }];
  }

  return options;
}

export function isGptImageModel(model?: string): boolean {
  return Boolean(model?.startsWith('gpt-image-'));
}

/** True when model is a GPT-image row from the menus catalog (or matches gpt-image-* prefix). */
export function isSupportedImageGenerationModel(
  model: string | undefined,
  catalogModelIds?: Iterable<string>,
): boolean {
  if (!model) return false;
  if (catalogModelIds) {
    for (const id of catalogModelIds) {
      if (id === model) return true;
    }
  }
  return isGptImageModel(model);
}

/** Convert legacy Nova Canvas quality values when migrating workflows. */
export function migrateImageGenerationQuality(quality: string | undefined, model: string): string {
  if (isGptImageModel(model)) {
    if (quality === 'standard') return 'medium';
    if (quality === 'premium') return 'high';
    if (quality === 'low' || quality === 'medium' || quality === 'high') return quality;
    return 'medium';
  }
  return quality ?? 'medium';
}
