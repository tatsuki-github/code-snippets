type Inspect = { Config: { User: string; Healthcheck?: { Test?: string[] } }; HostConfig: {
  NetworkMode: string; Privileged: boolean; ReadonlyRootfs: boolean; Binds: unknown[] | null;
  PortBindings: Record<string, unknown> | null; CapDrop: string[] | null; CapAdd: string[] | null;
  SecurityOpt: string[] | null; Memory: number; MemorySwap: number; NanoCpus: number; PidsLimit: number;
  PidMode: string; IpcMode: string; UTSMode: string; UsernsMode: string;
  PublishAllPorts: boolean; Devices: unknown[] | null; DeviceRequests: unknown[] | null; GroupAdd: unknown[] | null;
  Tmpfs: Record<string, string> | null;
}; Mounts: { Type: string; Destination: string }[] };

export function inspectDockerIsolation(value: Inspect) {
  const { Config: config, HostConfig: host, Mounts: mounts } = value;
  if (!config || !host || !Array.isArray(mounts)) throw new TypeError('Invalid Docker inspection');
  const checks = {
    user: /^[1-9]\d*:[1-9]\d*$/.test(config.User),
    network: host.NetworkMode === 'none' && host.PublishAllPorts === false && !Object.keys(host.PortBindings ?? {}).length,
    privileges: host.Privileged === false && host.CapDrop?.includes('ALL') === true && !host.CapAdd?.length &&
      host.SecurityOpt?.length === 1 && /^no-new-privileges(?:[=:]true)?$/.test(host.SecurityOpt[0]) &&
      ['', 'private'].includes(host.PidMode) && ['', 'private', 'none'].includes(host.IpcMode) &&
      host.UTSMode === '' && host.UsernsMode === '' && !host.Devices?.length && !host.DeviceRequests?.length &&
      !host.GroupAdd?.length && (!config.Healthcheck || config.Healthcheck.Test?.[0] === 'NONE'),
    filesystem: host.ReadonlyRootfs === true && !host.Binds?.length &&
      Object.keys(host.Tmpfs ?? {}).length === 1 && host.Tmpfs?.['/tmp'] === 'rw,noexec,nosuid,nodev,size=16m' &&
      mounts.every((mount) => mount.Type === 'tmpfs' && mount.Destination === '/tmp'),
    limits: [host.Memory, host.MemorySwap, host.NanoCpus, host.PidsLimit].every((limit) => Number.isSafeInteger(limit) && limit > 0) &&
      host.MemorySwap === host.Memory,
  };
  return Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
}
