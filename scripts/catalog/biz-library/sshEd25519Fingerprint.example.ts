import { fingerprintSshEd25519 } from './sshEd25519Fingerprint';

export async function run(s: { line: string }) {
  return { fingerprint: await fingerprintSshEd25519(s.line) };
}
