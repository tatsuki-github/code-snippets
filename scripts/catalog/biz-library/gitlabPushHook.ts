import { timingSafeEqual } from 'node:crypto';

export type GitLabPush = { object_kind: string; ref: string; project_id: number; after: string };

export function selectGitLabDeploy(
  event: GitLabPush, headers: { token: string | null; event: string | null },
  config: { token: string; projectId: number; branch: string },
) {
  const actual = Buffer.from(headers.token ?? '');
  const expected = Buffer.from(config.token);
  if (!expected.length || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return { kind: 'unauthorized' } as const;
  }
  if (headers.event !== 'Push Hook' || event.object_kind !== 'push' ||
      event.project_id !== config.projectId || event.ref !== `refs/heads/${config.branch}` ||
      !/^[a-f0-9]{40}$/.test(event.after) || /^0+$/.test(event.after)) {
    return { kind: 'ignored' } as const;
  }
  return { kind: 'deploy', projectId: event.project_id, commit: event.after } as const;
}
