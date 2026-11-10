import { selectGitLabDeploy, type GitLabPush } from './gitlabPushHook';

export function run({ payload, token }: { payload: GitLabPush; token: string }) {
  const config = { token: 'fixture-token', projectId: 7, branch: 'main' };
  const headers = { token, event: 'Push Hook' };
  return {
    current: selectGitLabDeploy(payload, headers, config),
    deleted: selectGitLabDeploy({ ...payload, after: '0'.repeat(40) }, headers, config),
    denied: selectGitLabDeploy(payload, { ...headers, token: 'wrong' }, config),
  };
}
