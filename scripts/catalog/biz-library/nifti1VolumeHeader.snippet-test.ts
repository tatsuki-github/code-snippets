import { describe, expect, it } from 'vitest';
import { inspectNifti1Volume } from './nifti1VolumeHeader';

function nifti(o: { little?: boolean; dims?: number[]; datatype?: number; bitpix?: number; voxOffset?: number; magic?: string } = {}) {
  const little = o.little ?? true;
  const b = new Uint8Array(348);
  const v = new DataView(b.buffer);
  const dims = o.dims ?? [64, 64, 32];
  v.setInt32(0, 348, little);
  v.setInt16(40, dims.length, little);
  dims.forEach((d, i) => v.setInt16(42 + i * 2, d, little));
  v.setInt16(70, o.datatype ?? 4, little); v.setInt16(72, o.bitpix ?? 16, little);
  v.setFloat32(108, o.voxOffset ?? 352, little);
  b.set(new TextEncoder().encode(o.magic ?? 'n+1'), 344);
  return b;
}

describe('nifti1VolumeHeader', () => {
  it('リトルエンディアンのヘッダーから、次元・データ型・データの開始位置・データのバイト数を読む', () => {
    expect(inspectNifti1Volume(nifti())).toEqual({ endian: 'little', dimensions: [64, 64, 32], datatype: 4, dataOffset: 352, dataBytes: '262144' });
  });
  it('ビッグエンディアンも判別して同じ値を読む', () => {
    expect(inspectNifti1Volume(nifti({ little: false }))).toMatchObject({ endian: 'big', dimensions: [64, 64, 32], dataBytes: '262144' });
  });
  it('データ型とビット幅の組が合うものだけを受け付ける（float32 は 32 ビット、complex128 は 128 ではなく表の値）', () => {
    expect(inspectNifti1Volume(nifti({ datatype: 16, bitpix: 32 })).dataBytes).toBe(String(64 * 64 * 32 * 4));
    expect(inspectNifti1Volume(nifti({ datatype: 2, bitpix: 8 })).dataBytes).toBe(String(64 * 64 * 32));
    expect(() => inspectNifti1Volume(nifti({ datatype: 16, bitpix: 16 }))).toThrow('Unsupported NIfTI-1 datatype');
    expect(() => inspectNifti1Volume(nifti({ datatype: 999, bitpix: 16 }))).toThrow('Unsupported NIfTI-1 datatype');
  });
  it('次元数は 1〜7、各次元は 1 以上', () => {
    expect(() => inspectNifti1Volume(nifti({ dims: [] }))).toThrow('Invalid NIfTI-1 rank');
    expect(() => inspectNifti1Volume(nifti({ dims: [1, 1, 1, 1, 1, 1, 1, 1] }))).toThrow('Invalid NIfTI-1 rank');
    expect(() => inspectNifti1Volume(nifti({ dims: [64, 0] }))).toThrow('Invalid NIfTI-1 dimension');
    expect(inspectNifti1Volume(nifti({ dims: [5] })).dataBytes).toBe('10');
  });
  it('データの開始位置がヘッダー（348）＋拡張領域の最小値 352 より前ならば拒否する', () => {
    expect(() => inspectNifti1Volume(nifti({ voxOffset: 100 }))).toThrow('Invalid NIfTI-1 vox_offset');
    expect(() => inspectNifti1Volume(nifti({ voxOffset: 352.5 }))).toThrow('Invalid NIfTI-1 vox_offset');
    expect(inspectNifti1Volume(nifti({ voxOffset: 1024 })).dataOffset).toBe(1024);
  });
  it('単一ファイル形式のマジック（n+1）でない・ヘッダーサイズが 348 でない・短すぎるものは拒否する', () => {
    expect(() => inspectNifti1Volume(nifti({ magic: 'ni1' }))).toThrow('Expected a single-file NIfTI-1');
    const bad = nifti(); new DataView(bad.buffer).setInt32(0, 540, true);
    expect(() => inspectNifti1Volume(bad)).toThrow(SyntaxError);
    expect(() => inspectNifti1Volume(new Uint8Array(100))).toThrow(RangeError);
  });
});
