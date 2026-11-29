import { describe, expect, it } from 'vitest';
import { compareS3Sequencers, readS3ObjectChanges } from './s3ObjectEvent';

const rec = (over: Record<string, unknown> = {}, key = 'a.txt', sequencer = '0A1B') => ({
  eventVersion: '2.1', eventSource: 'aws:s3', eventName: 'ObjectCreated:Put', s3: { bucket: { name: 'my-bucket' }, object: { key, sequencer } }, ...over,
});

describe('s3ObjectEvent', () => {
  it('作成は upsert、削除は remove。キーの URL エンコード（+ は空白）を戻し、sequencer は小文字・先頭ゼロなしにする', () => {
    const r = readS3ObjectChanges({ Records: [rec({}, 'dir/a+b%E3%81%82.txt', '00AB'), rec({ eventName: 'ObjectRemoved:Delete' }, 'x.txt', 'FF')] }, 'my-bucket');
    expect(r).toEqual([
      { bucket: 'my-bucket', key: 'dir/a bあ.txt', kind: 'upsert', sequencer: 'ab' },
      { bucket: 'my-bucket', key: 'x.txt', kind: 'remove', sequencer: 'ff' },
    ]);
  });
  it('別のバケット・S3 以外の発生源・対象外のイベント種別は無視する', () => {
    const records = [rec({ s3: { bucket: { name: 'other' }, object: { key: 'a', sequencer: '1' } } }), rec({ eventSource: 'aws:sqs' }), rec({ eventName: 'ObjectRestore:Post' }), rec({ eventName: 'LifecycleExpiration:Delete' })];
    expect(readS3ObjectChanges({ Records: records }, 'my-bucket')).toEqual([]);
  });
  it('未対応のイベントバージョン・不正な sequencer・空のキーは拒否する', () => {
    expect(() => readS3ObjectChanges({ Records: [rec({ eventVersion: '2.0' })] }, 'my-bucket')).toThrow('Unsupported');
    expect(() => readS3ObjectChanges({ Records: [rec({ eventVersion: '3.1' })] }, 'my-bucket')).toThrow('Unsupported');
    expect(readS3ObjectChanges({ Records: [rec({ eventVersion: '2.10' })] }, 'my-bucket')).toHaveLength(1);
    expect(() => readS3ObjectChanges({ Records: [rec({}, 'a', 'xyz')] }, 'my-bucket')).toThrow('sequencer');
    expect(() => readS3ObjectChanges({ Records: [rec({}, '', '1')] }, 'my-bucket')).toThrow('key');
  });
  it('sequencer の比較は 16 進の大小（先頭ゼロ・大文字小文字・桁数の違いを考慮）', () => {
    expect(compareS3Sequencers('0A', 'a')).toBe(0);
    expect(compareS3Sequencers('9', 'a')).toBe(-1);
    expect(compareS3Sequencers('ff', '100')).toBe(-1);
    expect(compareS3Sequencers('100', 'ff')).toBe(1);
    expect(compareS3Sequencers('1234abcd', '1234abce')).toBe(-1);
    expect(compareS3Sequencers('000', '0')).toBe(0);
    expect(() => compareS3Sequencers('xyz', '1')).toThrow(TypeError);
  });
});
