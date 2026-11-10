type Secret = { id: string; variable: string };

export function planBuildkitSecretFlags(secrets: Secret[], allowedVariables: string[]) {
  const seen = new Set<string>();
  const args: string[] = [];
  for (const { id, variable } of secrets) {
    if (!/^[a-z][a-z0-9_-]{0,39}$/.test(id) || seen.has(id) ||
        !/^[A-Z][A-Z0-9_]{0,63}$/.test(variable) || !allowedVariables.includes(variable)) {
      throw new Error('Build secret binding not allowed');
    }
    seen.add(id);
    args.push('--secret', 'type=env,id=' + id + ',env=' + variable);
  }
  return args;
}
