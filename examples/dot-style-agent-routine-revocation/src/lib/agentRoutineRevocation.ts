type Access = { app: string; account: string; revision: number };
type Connection = Access & { active: boolean };

export function resolveAgentRoutineAccess(required: Access[], connections: Connection[]) {
  const byApp = new Map<string, Connection>();
  for (const connection of connections) {
    if (!connection.app || !connection.account || !Number.isSafeInteger(connection.revision) ||
        byApp.has(connection.app)) throw new Error('Invalid connection snapshot');
    byApp.set(connection.app, connection);
  }
  const issues = required.flatMap(({ app, account, revision }) => {
    const actual = byApp.get(app);
    if (!actual?.active) return [{ app, reason: 'revoked' }];
    if (actual.account !== account || actual.revision !== revision) return [{ app, reason: 'review_required' }];
    return [];
  });
  return { state: issues.length ? 'paused' : 'ready', issues };
}
