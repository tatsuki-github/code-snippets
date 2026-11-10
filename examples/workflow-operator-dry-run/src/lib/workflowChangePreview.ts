type Change = { id: string; connector: string; environment: string; resource: string; action: string };
type Grant = { connector: string; resource: string; actions: string[] };

export function previewWorkflowChanges(changes: readonly Change[], environment: string, grants: readonly Grant[]) {
  if (!environment || !changes.length || changes.length > 100) throw new TypeError('Invalid workflow change preview');
  const ids = new Set<string>();
  return changes.map((change) => {
    if (!change.id || ids.has(change.id) || change.environment !== environment ||
        !grants.some((grant) => grant.connector === change.connector && grant.resource === change.resource &&
          grant.actions.includes(change.action))) throw new TypeError('Unauthorized workflow change');
    ids.add(change.id);
    const { id, connector, resource, action } = change;
    return { id, connector, resource, action, approval: action !== 'read' };
  });
}
