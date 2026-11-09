import { diffOpenApiCompatibility } from './openapiCompatibility';

const before = { openapi: '3.1.1', paths: { '/orders': { get: { responses: { '200': { description: 'OK' } } } } } };
const after = { openapi: '3.1.1', paths: {} };
console.log(diffOpenApiCompatibility(before, after)); // [{ operation: 'GET /orders', code: 'operation-removed' }]
