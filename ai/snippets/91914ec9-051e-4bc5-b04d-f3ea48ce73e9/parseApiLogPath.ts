export interface ParsedApiLogPath {
  path: string;
  controller: string;
  action: string;
}

/** `/api/workspaces/members?x=1` → path, controller, action */
export function parseApiLogPath(originalUrl: string): ParsedApiLogPath {
  const withoutQuery = originalUrl.split('?')[0] ?? originalUrl;
  const path = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  const segments = path.split('/').filter(Boolean);

  if (segments[0] === 'api') {
    segments.shift();
  }

  const controller = segments[0] ?? 'unknown';
  const action = segments[1] ?? '';

  return { path, controller, action };
}
