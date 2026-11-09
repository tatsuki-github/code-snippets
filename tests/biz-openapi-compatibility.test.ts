import { describe, expect, it } from 'vitest';
import { diffOpenApiCompatibility } from '../scripts/catalog/biz-library/openapiCompatibility';

const document = (paths: Record<string, unknown>) => ({ openapi: '3.1.1', paths });
const ok = { description: 'OK' };
const scope = { in: 'header', name: 'X-Scope', required: true };
const limit = { in: 'query', name: 'limit' };

describe('diffOpenApiCompatibility', () => {
  it('削除された操作と入力、追加された必須入力、削除された成功コードを列挙する', () => {
    const before = document({
      '/orders': {
        parameters: [scope, limit],
        post: { parameters: [{ ...scope, required: false }], responses: { '201': ok, '400': ok } },
        delete: { responses: { '204': ok } },
      },
    });
    const after = document({
      '/orders': {
        parameters: [{ ...scope, name: 'x-scope' }],
        post: { requestBody: { required: true }, responses: { '202': ok } },
      },
    });
    expect(diffOpenApiCompatibility(before, after)).toEqual([
      { operation: 'POST /orders', code: 'parameter-removed', detail: 'query limit' },
      { operation: 'POST /orders', code: 'parameter-now-required', detail: 'header x-scope' },
      { operation: 'POST /orders', code: 'body-now-required' },
      { operation: 'POST /orders', code: 'success-status-removed', detail: '201' },
      { operation: 'DELETE /orders', code: 'operation-removed' },
    ]);
  });

  it('操作の追加、任意パラメーターの追加、ヘッダーの大小文字、2XX への変更を許す', () => {
    const before = document({ '/orders': { get: { parameters: [scope], responses: { '200': ok } } } });
    const after = document({
      '/orders': {
        parameters: [{ ...scope, name: 'x-scope' }],
        get: { parameters: [limit, { in: 'header', name: 'Authorization', required: true }], responses: { '2XX': ok } },
        put: { requestBody: { required: true } },
      },
    });
    expect(diffOpenApiCompatibility(before, after)).toEqual([]);
  });

  it('2XX の削除を default の追加で相殺しない', () => {
    const before = document({ '/orders': { get: { responses: { '2XX': ok } } } });
    const after = document({ '/orders': { get: { responses: { default: ok } } } });
    expect(diffOpenApiCompatibility(before, after)).toEqual([
      { operation: 'GET /orders', code: 'success-status-removed', detail: '2XX' },
    ]);
  });

  it.each([
    [document({ '/orders': { $ref: '#/components/pathItems/orders' } }), /paths.*\$ref/],
    [document({ '/orders': { get: { parameters: [{ $ref: '#/components/parameters/limit' }] } } }), /parameters.*\$ref/],
    [document({ '/orders': { post: { requestBody: { $ref: '#/components/requestBodies/order' } } } }), /requestBody.*\$ref/],
    [document({ '/orders': { get: { parameters: [limit, limit] } } }), /重複/],
    [document({ '/orders': { post: { requestBody: { required: 'true' } } } }), /required/],
    [{ openapi: '3.0.3', paths: {} }, /OpenAPI 3.1/],
  ])('比較できない入力を拒否する %#', (invalid, error) => {
    expect(() => diffOpenApiCompatibility(document({}), invalid)).toThrow(error);
  });
});
