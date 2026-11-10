import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { runVerifiedContainer } from '../src/lib/dockerVerifiedContainerRun.ts';

const context = process.argv[2];
if (!context || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}$/.test(context)) {
  throw new Error('Usage: npm run smoke:docker -- <docker-context>');
}

const exec = promisify(execFile);
const docker = async (argv) => {
  const result = await exec('docker', ['--context', context, ...argv], {
    timeout: 15_000,
    maxBuffer: 128 * 1024,
  });
  return result.stdout;
};

const image = 'docker.io/library/python@sha256:a0f57064cbdcd6285fa45f51237ab0b35ea8ebaed06a1f5973e89e19dfb86704';
const name = 'snippet-smoke-' + randomUUID();
const program = [
  'import json, os, socket, tempfile',
  'from pathlib import Path',
  'active = sorted(name for _, name in socket.if_nameindex()',
  '                if int(Path("/sys/class/net", name, "flags").read_text(), 16) & 1)',
  'with open("/proc/net/route") as routes:',
  '    default_route = any(line.split()[1] == "00000000" for line in list(routes)[1:])',
  'with tempfile.TemporaryFile(dir="/tmp") as scratch:',
  '    scratch.write(b"probe")',
  '    scratch.seek(0)',
  '    result = {"uid": os.getuid(), "readOnly": bool(os.statvfs("/").f_flag & os.ST_RDONLY),',
  '              "activeInterfaces": active, "defaultRoute": default_route, "scratch": scratch.read().decode()}',
  'print(json.dumps(result))',
].join('\n');

const stdout = await runVerifiedContainer({
  name, image, entrypoint: '/usr/local/bin/python', args: ['-I', '-c', program],
  memoryMiB: 96, cpus: 0.5, pids: 32,
}, [image], docker);
const proof = JSON.parse(stdout);
assert.deepEqual(proof, { uid: 65532, readOnly: true, activeInterfaces: ['lo'], defaultRoute: false, scratch: 'probe' });
const remaining = await docker(['container', 'ls', '--all', '--filter', 'name=^/' + name + '$', '--format', '{{.ID}}']);
assert.equal(remaining.trim(), '', 'The test container was removed');
console.log(JSON.stringify({ ...proof, removed: true }, null, 2));
