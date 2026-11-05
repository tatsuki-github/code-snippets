export const OUTPUT_NODE_TYPES = new Set(['output', 'imageOutput']);

const NON_OUTPUT_CHUNK_SIZE = 8;

export type HydrationNodeResult = {
  nodeId: string;
  nodeType?: string;
  nodeName?: string;
  success?: boolean;
  error?: string;
  output?: unknown;
};

export function sortNodeResultsForHydration(nodeResults: HydrationNodeResult[]): HydrationNodeResult[] {
  const outputRows: HydrationNodeResult[] = [];
  const otherRows: HydrationNodeResult[] = [];

  for (const row of nodeResults) {
    if (!row?.nodeId) continue;
    if (OUTPUT_NODE_TYPES.has(row.nodeType ?? '')) {
      outputRows.push(row);
    } else {
      otherRows.push(row);
    }
  }

  return [...outputRows, ...otherRows];
}

export function chunkNodeResultsForHydration(sortedResults: HydrationNodeResult[]): HydrationNodeResult[][] {
  const chunks: HydrationNodeResult[][] = [];
  let nonOutputBuffer: HydrationNodeResult[] = [];

  const flushNonOutputBuffer = () => {
    if (nonOutputBuffer.length === 0) return;
    chunks.push(nonOutputBuffer);
    nonOutputBuffer = [];
  };

  for (const row of sortedResults) {
    if (OUTPUT_NODE_TYPES.has(row.nodeType ?? '')) {
      flushNonOutputBuffer();
      chunks.push([row]);
      continue;
    }
    nonOutputBuffer.push(row);
    if (nonOutputBuffer.length >= NON_OUTPUT_CHUNK_SIZE) {
      flushNonOutputBuffer();
    }
  }

  flushNonOutputBuffer();
  return chunks;
}

export type HydrateExecutionOutputsChunkedOptions = {
  nodeResults: HydrationNodeResult[];
  isActive: () => boolean;
  onChunk: (chunk: HydrationNodeResult[]) => void;
  onComplete: () => void;
};

function scheduleDeferredTask(task: () => void): void {
  if (typeof requestIdleCallback !== 'undefined') {
    requestIdleCallback(task, { timeout: 500 });
    return;
  }
  window.setTimeout(task, 0);
}

export function hydrateExecutionOutputsChunked(options: HydrateExecutionOutputsChunkedOptions): void {
  const sorted = sortNodeResultsForHydration(options.nodeResults);
  const chunks = chunkNodeResultsForHydration(sorted);
  if (chunks.length === 0) {
    if (options.isActive()) {
      options.onComplete();
    }
    return;
  }

  let chunkIndex = 0;

  const runNextChunk = () => {
    if (!options.isActive()) return;
    if (chunkIndex >= chunks.length) {
      options.onComplete();
      return;
    }
    options.onChunk(chunks[chunkIndex]);
    chunkIndex += 1;
    requestAnimationFrame(runNextChunk);
  };

  scheduleDeferredTask(() => {
    if (!options.isActive()) return;
    requestAnimationFrame(runNextChunk);
  });
}
