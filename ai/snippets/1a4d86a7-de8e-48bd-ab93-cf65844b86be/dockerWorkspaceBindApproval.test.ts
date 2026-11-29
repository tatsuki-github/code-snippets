import { describe, expect, it } from 'vitest';
import { planDockerInputBind } from './dockerWorkspaceBindApproval';

describe('dockerWorkspaceBindApproval', () => {
  it('作業領域の中の入力だけを、読み取り専用（再帰的にも）でマウントする', () => {
    expect(planDockerInputBind('/work/job-1', '/work/job-1/input/data')).toEqual(['--mount', 'type=bind,source=/work/job-1/input/data,target=/job/input,readonly,bind-recursive=readonly']);
  });
  it('作業領域の外・作業領域そのもの・名前が前方一致するだけの別ディレクトリは拒否する', () => {
    expect(() => planDockerInputBind('/work/job-1', '/etc/passwd')).toThrow('outside workspace');
    expect(() => planDockerInputBind('/work/job-1', '/work/job-1')).toThrow('outside workspace');
    expect(() => planDockerInputBind('/work/job-1', '/work/job-10/input')).toThrow('outside workspace');
  });
  it('親ディレクトリ参照・相対パス・余分な区切り・カンマ（--mount の項目を増やす）は拒否する', () => {
    for (const bad of ['/work/job-1/../secret', 'work/job-1/x', '/work/job-1//x', '/work/job-1/a,target=/etc', '/work/job-1/a b', '/work/job-1/'])
      expect(() => planDockerInputBind('/work/job-1', bad), bad).toThrow();
    expect(() => planDockerInputBind('relative', '/relative/x')).toThrow();
  });
});
