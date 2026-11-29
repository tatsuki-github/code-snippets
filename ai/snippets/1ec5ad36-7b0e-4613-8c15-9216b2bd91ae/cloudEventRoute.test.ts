import { describe, expect, it } from 'vitest';
import { routeCloudEvent } from './cloudEventRoute';

const allowed = new Map([['//storage/bucket-a', new Set(['object.finalized'])]]);
const ev = (over: Record<string, unknown> = {}) => ({ specversion: '1.0', id: 'e1', source: '//storage/bucket-a', type: 'object.finalized', data: { name: 'a.csv' }, ...over });

describe('cloudEventRoute', () => {
  it('許可された（source, type）のイベントを、重複排除キーつきで返す', () => {
    expect(routeCloudEvent(ev(), allowed)).toEqual({ id: 'e1', source: '//storage/bucket-a', type: 'object.finalized', dedupeKey: '["//storage/bucket-a","e1"]', data: { name: 'a.csv' } });
  });
  it('許可されていない source・type は null（無視）', () => {
    expect(routeCloudEvent(ev({ source: '//storage/other' }), allowed)).toBeNull();
    expect(routeCloudEvent(ev({ type: 'object.deleted' }), allowed)).toBeNull();
  });
  it('バイナリ（data_base64）は文字列のまま返し、data と同時には指定できない', () => {
    const { data: _d, ...rest } = ev();
    expect(routeCloudEvent({ ...rest, data_base64: 'aGVsbG8=' }, allowed)).toMatchObject({ dataBase64: 'aGVsbG8=' });
    expect(() => routeCloudEvent(ev({ data_base64: 'aGVsbG8=' }), allowed)).toThrow('mutually exclusive');
    expect(() => routeCloudEvent({ ...rest, data_base64: 'abc' }, allowed)).toThrow('binary');
    expect(() => routeCloudEvent({ ...rest, data_base64: 'a$$$' }, allowed)).toThrow('binary');
  });
  it('CloudEvents として不正な入力は拒否する', () => {
    expect(() => routeCloudEvent(null, allowed)).toThrow(TypeError);
    expect(() => routeCloudEvent([], allowed)).toThrow(TypeError);
    expect(() => routeCloudEvent(ev({ specversion: '0.3' }), allowed)).toThrow('context');
    expect(() => routeCloudEvent(ev({ id: ' ' }), allowed)).toThrow('context');
  });
});
