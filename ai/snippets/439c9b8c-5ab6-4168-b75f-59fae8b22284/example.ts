import { compileSchema, SchemaError } from './jsonSchema';

// 一度だけ作って、何度でも検証する（スキーマの誤り・存在しない $ref・不正な正規表現は、ここで SchemaError）
const validate = compileSchema(
  {
    type: 'object',
    required: ['name', 'age', 'tags'],
    properties: {
      name: { type: 'string', minLength: 1, maxLength: 50 },
      age: { type: 'integer', minimum: 0, maximum: 150 },
      email: { type: 'string', format: 'email' },
      tags: { type: 'array', items: { $ref: '#/$defs/tag' }, uniqueItems: true, maxItems: 10 },
    },
    additionalProperties: false, // 未定義のキーを拒否（入力の取りこぼし・打ち間違いを検出）
    $defs: { tag: { type: 'string', pattern: '^[a-z0-9-]+$' } },
  },
  { formats: true }, // format（email など）も検証する
);

const r = validate({ name: '', age: 200, email: 'x', tags: ['ok', 'NG!', 'ok'], extra: 1 });
console.log(r.valid); // false
for (const e of r.errors) console.log(e.path, e.keyword, e.message); // /name minLength … /tags/1 pattern … /tags uniqueItems …
try {
  compileSchema({ $ref: '#/$defs/missing' });
} catch (e) {
  if (e instanceof SchemaError) console.error(e.message);
}
