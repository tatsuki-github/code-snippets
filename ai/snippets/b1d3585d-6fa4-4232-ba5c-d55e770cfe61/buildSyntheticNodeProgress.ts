export type SyntheticNodeProgressStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'skipped';

export type SyntheticNodeProgressRow = {
  executionId: string;
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: SyntheticNodeProgressStatus;
  sequence: number;
  totalNodes: number;
  timestamp: string;
  error?: string;
};

export type SyntheticWorkflowProgress = {
  executionId: string;
  projectId: string;
  status: string;
  currentStep: number;
  totalSteps: number;
  nodeProgress: SyntheticNodeProgressRow[];
  timestamp: string;
};

type WorkflowGraphNode = {
  id: string;
  type?: string;
  nodeName?: string;
};

type WorkflowGraphEdge = {
  source: string;
  target: string;
};

type NodeResultRow = {
  nodeId: string;
  nodeType?: string;
  nodeName?: string;
  success?: boolean;
  error?: string;
  output?: { skipProcessing?: boolean };
};

export type BuildSyntheticNodeProgressInput = {
  executionId: string;
  projectId: string;
  executionStatus?: string;
  nodeResults: NodeResultRow[];
  workflowNodes: WorkflowGraphNode[];
  workflowEdges: WorkflowGraphEdge[];
  executionOrder?: string[][] | null;
  timestamp?: string;
};

const NON_EXECUTABLE_NODE_TYPES = new Set(['stickyNote', 'nodeInspector']);

export function isExecutableNodeType(nodeType?: string): boolean {
  return Boolean(nodeType && !NON_EXECUTABLE_NODE_TYPES.has(nodeType));
}

function computeTopologicalOrder(
  workflowNodes: WorkflowGraphNode[],
  workflowEdges: WorkflowGraphEdge[],
): string[] {
  const executableIds = workflowNodes
    .filter((node) => isExecutableNodeType(node.type))
    .map((node) => node.id);

  const adj: Record<string, string[]> = {};
  const inDegree: Record<string, number> = {};
  for (const id of executableIds) {
    adj[id] = [];
    inDegree[id] = 0;
  }

  for (const edge of workflowEdges) {
    if (adj[edge.source] && inDegree[edge.target] !== undefined) {
      adj[edge.source].push(edge.target);
      inDegree[edge.target] += 1;
    }
  }

  const queue = Object.keys(inDegree).filter((id) => inDegree[id] === 0);
  const order: string[] = [];
  while (queue.length > 0) {
    const node = queue.shift()!;
    order.push(node);
    for (const neighbor of adj[node]) {
      inDegree[neighbor] -= 1;
      if (inDegree[neighbor] === 0) {
        queue.push(neighbor);
      }
    }
  }

  for (const id of executableIds) {
    if (!order.includes(id)) {
      order.push(id);
    }
  }

  return order;
}

function flattenExecutionOrder(levels: string[][]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const level of levels) {
    if (!Array.isArray(level)) continue;
    for (const nodeId of level) {
      if (!nodeId || seen.has(nodeId)) continue;
      seen.add(nodeId);
      ordered.push(nodeId);
    }
  }
  return ordered;
}

function resolveOrderedNodeIds(input: BuildSyntheticNodeProgressInput): string[] {
  const nodeById = new Map(input.workflowNodes.map((node) => [node.id, node]));
  const resultById = new Map(
    input.nodeResults
      .filter((row) => row?.nodeId)
      .map((row) => [row.nodeId, row]),
  );

  const baseOrder = Array.isArray(input.executionOrder) && input.executionOrder.length > 0
    ? flattenExecutionOrder(input.executionOrder)
    : computeTopologicalOrder(input.workflowNodes, input.workflowEdges);

  const ordered: string[] = [];
  const seen = new Set<string>();

  for (const nodeId of baseOrder) {
    const node = nodeById.get(nodeId);
    if (!isExecutableNodeType(node?.type)) continue;
    if (!seen.has(nodeId)) {
      seen.add(nodeId);
      ordered.push(nodeId);
    }
  }

  const extras = [...resultById.keys()]
    .filter((nodeId) => {
      if (seen.has(nodeId)) return false;
      const node = nodeById.get(nodeId);
      const nodeType = node?.type ?? resultById.get(nodeId)?.nodeType;
      return isExecutableNodeType(nodeType);
    })
    .sort((a, b) => a.localeCompare(b));

  return [...ordered, ...extras];
}

function mapResultStatus(row?: NodeResultRow): SyntheticNodeProgressStatus {
  if (!row) return 'skipped';
  if (row.output?.skipProcessing) return 'skipped';
  if (row.success) return 'completed';
  return 'failed';
}

function resolveNodeName(
  nodeId: string,
  nodeById: Map<string, WorkflowGraphNode>,
  resultById: Map<string, NodeResultRow>,
): string {
  const workflowNode = nodeById.get(nodeId);
  const resultRow = resultById.get(nodeId);
  return workflowNode?.nodeName || resultRow?.nodeName || nodeId;
}

function resolveNodeType(
  nodeId: string,
  nodeById: Map<string, WorkflowGraphNode>,
  resultById: Map<string, NodeResultRow>,
): string {
  const workflowNode = nodeById.get(nodeId);
  const resultRow = resultById.get(nodeId);
  return workflowNode?.type || resultRow?.nodeType || 'unknown';
}

export function buildSyntheticNodeProgress(
  input: BuildSyntheticNodeProgressInput,
): SyntheticWorkflowProgress {
  const nodeById = new Map(input.workflowNodes.map((node) => [node.id, node]));
  const resultById = new Map(
    input.nodeResults
      .filter((row) => row?.nodeId)
      .map((row) => [row.nodeId, row]),
  );
  const orderedNodeIds = resolveOrderedNodeIds(input);
  const timestamp = input.timestamp ?? new Date().toISOString();
  const totalNodes = orderedNodeIds.length;

  const nodeProgress = orderedNodeIds.map((nodeId, index) => {
    const resultRow = resultById.get(nodeId);
    const status = mapResultStatus(resultRow);
    return {
      executionId: input.executionId,
      nodeId,
      nodeName: resolveNodeName(nodeId, nodeById, resultById),
      nodeType: resolveNodeType(nodeId, nodeById, resultById),
      status,
      sequence: index + 1,
      totalNodes,
      timestamp,
      error: resultRow?.error,
    };
  });

  const completedCount = nodeProgress.filter(
    (row) => row.status === 'completed' || row.status === 'failed' || row.status === 'skipped',
  ).length;

  return {
    executionId: input.executionId,
    projectId: input.projectId,
    status: input.executionStatus || 'completed',
    currentStep: completedCount,
    totalSteps: totalNodes,
    nodeProgress,
    timestamp,
  };
}
