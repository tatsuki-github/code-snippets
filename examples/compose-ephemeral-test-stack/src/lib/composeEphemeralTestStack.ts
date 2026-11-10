export function planComposeTestStack(input: { run: string; attempt: number; file: string }) {
  if (!/^[a-z0-9][a-z0-9-]{0,35}$/.test(input.run) || !Number.isSafeInteger(input.attempt) ||
      input.attempt < 1 || input.attempt > 9999 ||
      !/^(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_.-]*\.ya?ml$/.test(input.file)) {
    throw new Error('Invalid Compose test stack');
  }
  const project = 'ci-' + input.run + '-' + input.attempt;
  const common = ['compose', '--project-name', project, '--file', input.file];
  return { project, up: [...common, 'up', '--wait', '--wait-timeout', '60'],
    down: [...common, 'down', '--volumes', '--remove-orphans'] };
}
