import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fingerprintSshEd25519 } from './sshEd25519Fingerprint';

function blob(type = 'ssh-ed25519', keyLen = 32) {
  const t = Buffer.from(type);
  const b = Buffer.alloc(4 + t.length + 4 + keyLen);
  b.writeUInt32BE(t.length, 0); t.copy(b, 4); b.writeUInt32BE(keyLen, 4 + t.length); b.fill(7, 8 + t.length);
  return b;
}
const line = (b = blob(), type = 'ssh-ed25519', comment = 'user@host') => `${type} ${b.toString('base64')} ${comment}`.trim();
const expected = (b: Buffer) => 'SHA256:' + createHash('sha256').update(b).digest('base64').replace(/=+$/, '');

describe('sshEd25519Fingerprint', () => {
  it('OpenSSH 形式の公開鍵の行から、ssh-keygen と同じ SHA256 指紋（パディングなし）を作る。コメントは影響しない', async () => {
    const b = blob();
    expect(await fingerprintSshEd25519(line(b))).toBe(expected(b));
    expect(await fingerprintSshEd25519(line(b, 'ssh-ed25519', ''))).toBe(expected(b));
    expect(await fingerprintSshEd25519('  ' + line(b) + '  ')).toBe(expected(b));
  });
  it('鍵が違えば指紋も違う', async () => {
    const other = blob(); other[other.length - 1] = 9;
    expect(await fingerprintSshEd25519(line(other))).not.toBe(await fingerprintSshEd25519(line()));
  });
  it('Ed25519 でない・鍵の無い行・複数行は拒否する', async () => {
    await expect(fingerprintSshEd25519('ssh-rsa AAAA user@host')).rejects.toThrow('Expected an Ed25519 public key');
    await expect(fingerprintSshEd25519('ssh-ed25519')).rejects.toThrow('Expected an Ed25519 public key');
    await expect(fingerprintSshEd25519(line() + '\n' + line())).rejects.toThrow('one OpenSSH public key line');
  });
  it('鍵データの形式違い（長さ・内部の種類名・鍵長）や壊れた Base64 は拒否する', async () => {
    await expect(fingerprintSshEd25519(line(blob('ssh-ed25519', 31)))).rejects.toThrow('Invalid SSH key wire format');
    await expect(fingerprintSshEd25519(line(blob('ssh-ed25519xx', 32)))).rejects.toThrow('Invalid SSH key wire format');
    const wrongName = blob(); wrongName.write('ssh-ed25518', 4);
    await expect(fingerprintSshEd25519(line(wrongName))).rejects.toThrow('Invalid SSH key wire format');
    await expect(fingerprintSshEd25519('ssh-ed25519 @@@@ user')).rejects.toThrow(SyntaxError);
  });
});
