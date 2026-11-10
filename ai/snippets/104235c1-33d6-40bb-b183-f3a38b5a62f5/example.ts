import { decideDocAiIntake } from './docAiIntakeIdentity';

export function run(s: { rows: Parameters<typeof decideDocAiIntake>[0]; input: Parameters<typeof decideDocAiIntake>[1] }) {
  return decideDocAiIntake(s.rows, s.input);
}
