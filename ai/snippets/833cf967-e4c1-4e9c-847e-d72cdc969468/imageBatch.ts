export const MAX_IMAGE_BATCH_SIZE = 50;
export const IMAGE_BATCH_CONCURRENCY = 5;
export const IMAGE_BATCH_RATE_LIMIT_PER_MINUTE = 5;
export const IMAGE_BATCH_RATE_WINDOW_MS = 60_000;
export const RATE_LIMIT_RETRY_DELAY_MS = 10_000;
export const RATE_LIMIT_RETRY_BUFFER_MS = 1_000;

export interface PromptItem {
  index: number;
  name: string;
  prompt: string;
  referenceImages?: Array<string | number>;
}

export type GeneratedImageStatus = 'completed' | 'failed';

export interface GeneratedImageItem {
  index: number;
  filename: string;
  imageData: string;
  status: GeneratedImageStatus;
  error?: string;
  cost?: number;
}

export interface BatchProgress {
  completed: number;
  failed: number;
  total: number;
}

function defaultImageName(index: number): string {
  return `image-${index + 1}`;
}

function coercePromptName(name: unknown): string | undefined {
  if (name === undefined || name === null) {
    return undefined;
  }
  if (typeof name === 'string') {
    const trimmed = name.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof name === 'number' || typeof name === 'boolean' || typeof name === 'bigint') {
    return String(name);
  }
  return undefined;
}

function coercePromptText(prompt: unknown): string {
  if (prompt === undefined || prompt === null) {
    return '';
  }
  return String(prompt).trim();
}

export function coerceReferenceImages(raw: unknown): Array<string | number> | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (Array.isArray(raw)) {
    if (raw.length === 0) {
      return [];
    }
    return raw.map((entry, i) => {
      if (typeof entry === 'number' && Number.isFinite(entry)) {
        return entry;
      }
      if (typeof entry === 'string') {
        const trimmed = entry.trim();
        if (trimmed.length === 0) {
          throw new Error(`referenceImages[${i}] must be a non-empty string or number`);
        }
        if (/^\d+$/.test(trimmed)) {
          return Number.parseInt(trimmed, 10);
        }
        return trimmed;
      }
      throw new Error(`referenceImages[${i}] must be a string or number`);
    });
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return [raw];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      throw new Error('referenceImages must be a non-empty string or number');
    }
    if (/^\d+$/.test(trimmed)) {
      return [Number.parseInt(trimmed, 10)];
    }
    return [trimmed];
  }
  throw new Error('referenceImages must be an array of strings or numbers');
}

function normalizePromptItems(
  items: Array<{ name?: unknown; prompt: unknown; referenceImages?: unknown }>,
): PromptItem[] {
  return items
    .map((item) => {
      const mapped: {
        name?: string;
        prompt: string;
        referenceImages?: Array<string | number>;
      } = {
        name: coercePromptName(item.name),
        prompt: coercePromptText(item.prompt),
      };
      if ('referenceImages' in item && item.referenceImages !== undefined && item.referenceImages !== null) {
        const coerced = coerceReferenceImages(item.referenceImages);
        if (coerced !== undefined) {
          mapped.referenceImages = coerced;
        }
      }
      return mapped;
    })
    .filter((item) => item.prompt.length > 0)
    .slice(0, MAX_IMAGE_BATCH_SIZE)
    .map((item, index) => {
      const result: PromptItem = {
        index,
        name: item.name || defaultImageName(index),
        prompt: item.prompt,
      };
      if (item.referenceImages !== undefined) {
        result.referenceImages = item.referenceImages;
      }
      return result;
    });
}

function singlePromptFallback(raw: string): PromptItem[] {
  return normalizePromptItems([{ name: defaultImageName(0), prompt: raw }]);
}

export function parsePromptBatch(raw: string): PromptItem[] {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('プロンプトが指定されていません。');
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);

    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        throw new Error('プロンプト配列が空です。');
      }

      if (parsed.every((entry) => typeof entry === 'string')) {
        return normalizePromptItems(
          (parsed as string[]).map((prompt) => ({ prompt })),
        );
      }

      if (parsed.every((entry) => entry && typeof entry === 'object' && 'prompt' in entry)) {
        return normalizePromptItems(
          (parsed as Array<{ name?: unknown; prompt: unknown; referenceImages?: unknown }>).map((entry) => ({
            name: entry.name,
            prompt: entry.prompt,
            ...('referenceImages' in entry ? { referenceImages: entry.referenceImages } : {}),
          })),
        );
      }

      // Map-style arrays like [{"hero": "sunset"}] → treat whole input as one prompt
      return singlePromptFallback(trimmed);
    }

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      // Map-style objects like {"hero": "sunset"} → treat whole input as one prompt
      return singlePromptFallback(trimmed);
    }

    if (typeof parsed === 'string' && parsed.trim()) {
      return normalizePromptItems([{ name: defaultImageName(0), prompt: parsed }]);
    }
  } catch (error) {
    if (error instanceof SyntaxError) {
      return singlePromptFallback(trimmed);
    }
    throw error;
  }

  return singlePromptFallback(trimmed);
}

export function isRateLimitError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    message.includes('429') ||
    message.includes('rate limit') ||
    message.includes('ratelimitreached') ||
    message.includes('too many requests') ||
    message.includes('レート制限')
  );
}

export function getRateLimitRetryDelayMs(error: unknown): number {
  if (error instanceof Error) {
    const azureRetryMatch = error.message.match(/retry after (\d+)\s*seconds?/i);
    if (azureRetryMatch) {
      const seconds = Number.parseInt(azureRetryMatch[1], 10);
      if (Number.isFinite(seconds) && seconds > 0) {
        return seconds * 1000 + RATE_LIMIT_RETRY_BUFFER_MS;
      }
    }

    const match = error.message.match(/retry[- ]?after[:\s]+(\d+)/i);
    if (match) {
      const seconds = Number.parseInt(match[1], 10);
      if (Number.isFinite(seconds) && seconds > 0) {
        return seconds * 1000 + RATE_LIMIT_RETRY_BUFFER_MS;
      }
    }
  }
  return RATE_LIMIT_RETRY_DELAY_MS;
}

export function createImageBatchRateLimiter(
  maxPerWindow: number = IMAGE_BATCH_RATE_LIMIT_PER_MINUTE,
  windowMs: number = IMAGE_BATCH_RATE_WINDOW_MS,
) {
  let timestamps: number[] = [];
  let chain: Promise<void> = Promise.resolve();

  const acquire = (): Promise<void> => {
    chain = chain.then(async () => {
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const now = Date.now();
        timestamps = timestamps.filter((t) => now - t < windowMs);

        if (timestamps.length < maxPerWindow) {
          timestamps.push(Date.now());
          return;
        }

        const waitMs = windowMs - (now - timestamps[0]) + RATE_LIMIT_RETRY_BUFFER_MS;
        await new Promise((resolve) => setTimeout(resolve, Math.max(waitMs, RATE_LIMIT_RETRY_BUFFER_MS)));
      }
    });
    return chain;
  };

  return { acquire };
}

export function buildBatchProgress(images: GeneratedImageItem[], total: number): BatchProgress {
  return {
    completed: images.filter((item) => item.status === 'completed').length,
    failed: images.filter((item) => item.status === 'failed').length,
    total,
  };
}
