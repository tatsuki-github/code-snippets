import { asciiAt, bytesFromBase64, viewOf } from './protocolBytes';

export async function fingerprintSshEd25519(line: string) {
  if (/[\r\n]/.test(line)) throw new SyntaxError('Expected one OpenSSH public key line');
  const [type, base64] = line.trim().split(/[ \t]+/);
  if (type !== 'ssh-ed25519' || !base64) throw new SyntaxError('Expected an Ed25519 public key');
  const bytes = bytesFromBase64(base64, 64);
  const view = viewOf(bytes);
  if (bytes.length !== 51 || view.getUint32(0) !== 11 || asciiAt(bytes, 4, 11) !== type || view.getUint32(15) !== 32) {
    throw new SyntaxError('Invalid SSH key wire format');
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return 'SHA256:' + btoa(String.fromCharCode(...digest)).replace(/=+$/, '');
}
