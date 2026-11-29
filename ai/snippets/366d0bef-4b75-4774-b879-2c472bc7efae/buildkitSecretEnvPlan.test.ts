import { describe, expect, it } from 'vitest';
import { planBuildkitSecretFlags } from './buildkitSecretEnvPlan';

describe('buildkitSecretEnvPlan', () => {
  it('許可された環境変数だけを、BuildKit の --secret（env 型）の引数にする', () => {
    expect(planBuildkitSecretFlags([{ id: 'npm-token', variable: 'NPM_TOKEN' }, { id: 'pip', variable: 'PIP_INDEX_TOKEN' }], ['NPM_TOKEN', 'PIP_INDEX_TOKEN']))
      .toEqual(['--secret', 'type=env,id=npm-token,env=NPM_TOKEN', '--secret', 'type=env,id=pip,env=PIP_INDEX_TOKEN']);
    expect(planBuildkitSecretFlags([], [])).toEqual([]);
  });
  it('許可リストにない環境変数（ホストの別の秘密を持ち出そうとする指定）は拒否する', () => {
    expect(() => planBuildkitSecretFlags([{ id: 'x', variable: 'AWS_SECRET_ACCESS_KEY' }], ['NPM_TOKEN'])).toThrow('not allowed');
  });
  it('不正な ID・変数名（カンマで項目を足す・小文字・先頭が数字）や、ID の重複は拒否する', () => {
    for (const secret of [{ id: 'a,env=HOME', variable: 'NPM_TOKEN' }, { id: 'A', variable: 'NPM_TOKEN' }, { id: '1a', variable: 'NPM_TOKEN' }, { id: 'a', variable: 'npm_token' }, { id: 'a', variable: '1X' }])
      expect(() => planBuildkitSecretFlags([secret], ['NPM_TOKEN', 'npm_token', '1X']), JSON.stringify(secret)).toThrow('not allowed');
    expect(() => planBuildkitSecretFlags([{ id: 'a', variable: 'NPM_TOKEN' }, { id: 'a', variable: 'NPM_TOKEN' }], ['NPM_TOKEN'])).toThrow('not allowed');
  });
});
