import { topoOrder, type StepDef } from './workflowDag';

type WorkflowStep = StepDef & { outputs: string[]; inputs: { name: string; step: string; port: string }[] };

export function compileWorkflowPorts(steps: readonly WorkflowStep[]) {
  const key = /^[A-Za-z][A-Za-z0-9_-]{0,60}$/;
  for (const step of steps) {
    if (typeof step?.id !== 'string' || !Array.isArray(step.needs) || !Array.isArray(step.outputs) ||
        !Array.isArray(step.inputs) || step.outputs.some((output) => !key.test(output)) ||
        new Set(step.outputs).size !== step.outputs.length) throw new TypeError('Invalid workflow ports');
  }
  const order = topoOrder(steps);
  const byId = new Map(steps.map((step) => [step.id, step]));
  const stageOf = new Map<string, number>(), stages: string[][] = [];
  for (const id of order) {
    const step = byId.get(id)!;
    const used = new Set<string>();
    for (const input of step.inputs) {
      if (!key.test(input.name) || used.has(input.name) || !step.needs.includes(input.step) ||
          !byId.get(input.step)?.outputs.includes(input.port)) throw new TypeError('Invalid workflow port binding');
      used.add(input.name);
    }
    const stage = step.needs.reduce((current, dep) => Math.max(current, stageOf.get(dep)! + 1), 0);
    stageOf.set(id, stage);
    (stages[stage] ??= []).push(id);
  }
  return stages;
}
