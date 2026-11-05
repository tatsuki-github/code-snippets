export interface ImageGenerationLogFields {
  imageWidth?: number;
  imageHeight?: number;
  imageQuality?: string;
  numberOfImages?: number;
}

function pickPositiveNumber(...candidates: unknown[]): number | undefined {
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0) {
      return candidate;
    }
    if (typeof candidate === 'string' && candidate.trim() !== '') {
      const parsed = Number(candidate);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }
  return undefined;
}

function pickString(...candidates: unknown[]): string | undefined {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim() !== '') {
      return candidate.trim();
    }
  }
  return undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return undefined;
}

/**
 * Normalize image dimensions/quality for API logs across GPT-Image response and request shapes.
 */
export function extractImageGenerationLogFields(
  parsedBody: unknown,
  reqBody: unknown,
  resLocals?: Record<string, unknown>,
): ImageGenerationLogFields {
  const body = asRecord(reqBody) ?? {};
  const response = asRecord(parsedBody) ?? {};
  const metadata = asRecord(response.metadata);
  const imageInfo = asRecord(resLocals?.imageInfo);

  const imageWidth = pickPositiveNumber(
    metadata?.imageWidth,
    metadata?.width,
    response.imageWidth,
    response.width,
    imageInfo?.imageWidth,
    imageInfo?.width,
    body.imageWidth,
    body.width,
  );

  const imageHeight = pickPositiveNumber(
    metadata?.imageHeight,
    metadata?.height,
    response.imageHeight,
    response.height,
    imageInfo?.imageHeight,
    imageInfo?.height,
    body.imageHeight,
    body.height,
  );

  const imageQuality = pickString(
    metadata?.quality,
    imageInfo?.quality,
    body.quality,
  );

  const numberOfImages = pickPositiveNumber(body.numberOfImages) ?? 1;

  return {
    imageWidth,
    imageHeight,
    imageQuality,
    numberOfImages,
  };
}
