type SandboxOptions = { persistent: false; networkPolicy: 'deny-all'; timeout: number; resources: { vcpus: 1 } };
type Session = { runCommand(command: string, args: string[]): Promise<{ exitCode: number }>; stop(): Promise<unknown> };

export async function runEphemeralSandbox(create: (options: SandboxOptions) => Promise<Session>,
  command: { bin: string; args: string[]; timeout: number }) {
  if (!command.bin.startsWith('/') || !Number.isSafeInteger(command.timeout) || command.timeout < 1000 ||
      command.timeout > 60_000 || !Array.isArray(command.args)) throw new Error('Invalid sandbox command budget');
  const session = await create({ persistent: false, networkPolicy: 'deny-all', timeout: command.timeout, resources: { vcpus: 1 } });
  let failed = false;
  let failure: unknown;
  try {
    const result = await session.runCommand(command.bin, command.args);
    if (result.exitCode !== 0) throw new Error('Sandbox command exited with code ' + result.exitCode);
    return result;
  } catch (error) {
    failed = true;
    failure = error;
    throw error;
  } finally {
    try {
      await session.stop();
    } catch (error) {
      if (failed) throw new AggregateError([failure, error], 'Sandbox command and stop both failed');
      throw error;
    }
  }
}
