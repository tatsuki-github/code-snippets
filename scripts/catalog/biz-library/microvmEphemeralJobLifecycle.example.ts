import { runEphemeralSandbox } from './microvmEphemeralJobLifecycle';

export async function run(s: { code: number; stopFails: boolean }) {
  const events: string[] = [];
  const result = await runEphemeralSandbox(async (options) => {
    events.push(options.networkPolicy);
    return {
      runCommand: async (bin) => { events.push(bin); return { exitCode: s.code }; },
      stop: async () => { events.push('stopped'); if (s.stopFails) throw new Error('stop failed'); },
    };
  }, { bin: '/usr/bin/checker', args: [], timeout: 5000 });
  return { code: result.exitCode, events };
}
