import { describe, expect, it } from 'vitest';
import { generateStorageKey, sanitizeFilename, sniffType, validateUpload } from './fileValidation';

const head = (...bytes: number[]) => Uint8Array.from([...bytes, ...Array(16).fill(0)]);
const PNG = head(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const JPG = head(0xff, 0xd8, 0xff, 0xe0);
const PDF = head(0x25, 0x50, 0x44, 0x46, 0x2d);
const rules = { maxBytes: 1000, allowedMimes: ['image/png', 'image/jpeg', 'application/pdf'] };

describe('fileValidation', () => {
  it('拡張子ではなく先頭バイト（マジックバイト）で種別を判定する', () => {
    expect(sniffType(PNG)).toEqual({ mime: 'image/png', ext: 'png' });
    expect(sniffType(JPG)).toEqual({ mime: 'image/jpeg', ext: 'jpg' });
    expect(sniffType(head(0x47, 0x49, 0x46, 0x38, 0x39, 0x61))).toEqual({ mime: 'image/gif', ext: 'gif' });
    expect(sniffType(head(0x47, 0x49, 0x46, 0x38, 0x37, 0x61))?.mime).toBe('image/gif');
    expect(sniffType(PDF)).toEqual({ mime: 'application/pdf', ext: 'pdf' });
    expect(sniffType(head(0x50, 0x4b, 0x03, 0x04))?.mime).toBe('application/zip');
    expect(sniffType(head(0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70))?.mime).toBe('video/mp4');
    expect(sniffType(head(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50))?.mime).toBe('image/webp');
  });
  it('判定できない・短すぎる中身は null（RIFF だけでは WebP としない）', () => {
    expect(sniffType(head(1, 2, 3))).toBeNull();
    expect(sniffType(new Uint8Array(0))).toBeNull();
    expect(sniffType(head(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45))).toBeNull();
  });
  it('サイズ・種別・拡張子がすべて条件を満たせば ok', () => {
    expect(validateUpload({ name: 'photo.png', size: 500, head: PNG }, rules)).toEqual({ ok: true, type: { mime: 'image/png', ext: 'png' } });
    expect(validateUpload({ name: 'a.JPEG', size: 5, head: JPG }, rules).ok).toBe(true);
  });
  it('空・大きすぎる・種別不明・許可外・拡張子の偽装を、理由つきで断る', () => {
    expect(validateUpload({ name: 'a.png', size: 0, head: PNG }, rules)).toEqual({ ok: false, reason: 'empty' });
    expect(validateUpload({ name: 'a.png', size: 1001, head: PNG }, rules)).toEqual({ ok: false, reason: 'too_large' });
    expect(validateUpload({ name: 'a.png', size: 5, head: head(1, 2, 3) }, rules)).toEqual({ ok: false, reason: 'unknown_type' });
    expect(validateUpload({ name: 'a.zip', size: 5, head: head(0x50, 0x4b, 0x03, 0x04) }, rules)).toEqual({ ok: false, reason: 'type_not_allowed' });
    expect(validateUpload({ name: 'evil.jpg', size: 5, head: PNG }, rules)).toEqual({ ok: false, reason: 'extension_mismatch' });
    expect(validateUpload({ name: 'png', size: 5, head: PNG }, rules)).toEqual({ ok: false, reason: 'extension_mismatch' });
  });
  it('ZIP 系（docx など）は許可する拡張子を明示できる', () => {
    const zip = head(0x50, 0x4b, 0x03, 0x04);
    const r = { maxBytes: 1000, allowedMimes: ['application/zip'], allowedExtensions: ['docx', 'xlsx'] };
    expect(validateUpload({ name: 'report.docx', size: 5, head: zip }, r).ok).toBe(true);
    expect(validateUpload({ name: 'report.zip', size: 5, head: zip }, r)).toEqual({ ok: false, reason: 'extension_mismatch' });
  });
  it('表示用のファイル名を無害化する（パス・制御文字・先頭ドット・予約名・末尾のドットや空白）', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('C:\\Users\\a\\report.pdf')).toBe('report.pdf');
    expect(sanitizeFilename('a<b>:"c|d?.png')).toBe('a_b___c_d_.png');
    expect(sanitizeFilename('.htaccess')).toBe('htaccess');
    expect(sanitizeFilename('con.txt')).toBe('_con.txt');
    expect(sanitizeFilename('report.pdf. ')).toBe('report.pdf');
    expect(sanitizeFilename('...')).toBe('file');
    expect(sanitizeFilename('')).toBe('file');
  });
  it('長い名前は拡張子を残して切り詰める（コードポイント単位）', () => {
    const r = sanitizeFilename('あ'.repeat(200) + '.pdf', 20);
    expect([...r]).toHaveLength(20);
    expect(r.endsWith('.pdf')).toBe(true);
  });
  it('保存キーは元の名前を含まず、年月のディレクトリと UUID で作る', () => {
    const key = generateStorageKey('uploads', 'png', new Date('2026-05-03T00:00:00Z'));
    expect(key).toMatch(/^uploads\/2026\/05\/[0-9a-f-]{36}\.png$/);
    expect(generateStorageKey('/uploads/user-1/', 'pdf', new Date('2026-12-31T23:59:59Z'))).toMatch(/^uploads\/user-1\/2026\/12\//);
    expect(generateStorageKey('u', 'png')).not.toBe(generateStorageKey('u', 'png'));
  });
  it('保存先の外へ出る接頭辞・不正な拡張子は拒否する', () => {
    for (const bad of ['../x', 'a/../b', 'a//b', '', 'a b']) expect(() => generateStorageKey(bad, 'png'), bad).toThrow(RangeError);
    for (const bad of ['PNG', 'p.ng', '', 'toolongext']) expect(() => generateStorageKey('u', bad), bad).toThrow(RangeError);
  });
});
