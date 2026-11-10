import { decideGrokToolBatch } from './grokHookToolBatchPolicy';

export function run(s: { frame: Parameters<typeof decideGrokToolBatch>[0]; rules: Parameters<typeof decideGrokToolBatch>[1] }) {
  return decideGrokToolBatch(s.frame, s.rules);
}
