const INPUT_NODE_TYPES = new Set([
  'input',
  'imageNode',
  'videoNode',
  'audioNode',
  'document',
]);

export type WorkflowLikeForInputValidation = {
  nodes?: Array<{ id?: string; type?: string }>;
};

export type InputDataRowLike = {
  nodeId?: unknown;
};

export type ValidateExecutionInputsResult =
  | { ok: true }
  | {
      ok: false;
      error: 'input_node_mismatch';
      unknownNodeIds: string[];
      activeVersionNumber?: number;
    };

/**
 * Strict structural check: every payload `nodeId` must exist on the active graph
 * as an input-type node. Omitted graph ids are OK (graph-backed / useCurrentData).
 * Does not enforce required/missing visible inputs in V1.
 */
export function validateExecutionInputs(
  workflow: WorkflowLikeForInputValidation | null | undefined,
  inputData: unknown,
  options?: { activeVersionNumber?: number },
): ValidateExecutionInputsResult {
  const activeInputIds = new Set<string>();
  for (const node of workflow?.nodes || []) {
    if (!node?.id || !node.type || !INPUT_NODE_TYPES.has(node.type)) continue;
    activeInputIds.add(node.id);
  }

  const rows = Array.isArray(inputData) ? inputData : [];
  const unknownNodeIds: string[] = [];
  const seen = new Set<string>();

  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const nodeId = (raw as InputDataRowLike).nodeId;
    if (typeof nodeId !== 'string' || !nodeId) continue;
    if (seen.has(nodeId)) continue;
    seen.add(nodeId);
    if (!activeInputIds.has(nodeId)) {
      unknownNodeIds.push(nodeId);
    }
  }

  if (unknownNodeIds.length === 0) {
    return { ok: true };
  }

  return {
    ok: false,
    error: 'input_node_mismatch',
    unknownNodeIds,
    ...(typeof options?.activeVersionNumber === 'number'
      ? { activeVersionNumber: options.activeVersionNumber }
      : {}),
  };
}
