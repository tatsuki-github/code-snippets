import { HttpError, json, readJson } from './httpApp';
import { parseOrThrow, v, type Infer } from './validateInput';

const CreateUser = v.object({
  email: v.string({ email: true, max: 254 }),
  name: v.string({ max: 50 }),
  age: v.number({ int: true, min: 0, max: 150 }).optional(),
  role: v.enum(['member', 'admin'] as const).default('member'),
});
type CreateUser = Infer<typeof CreateUser>;

export async function createUser(req: Request) {
  const input: CreateUser = parseOrThrow(CreateUser, await readJson(req)); // 不正なら 422。isAdmin など未定義キーは捨てられる
  return json(input, { status: 201 });
}
console.log(typeof createUser, HttpError.name);

// 種類によって形が違う項目(設問など)は discriminated で kind ごとにスキーマを選ぶ。結果の型も kind で絞り込める
const Question = v.discriminated('kind', {
  single: v.object({ choices: v.array(v.string({ max: 200 }), { min: 2, max: 10 }), answer: v.string({ max: 200 }) }),
  text: v.object({ answer: v.array(v.string({ max: 200 }), { min: 1, max: 10 }) }),
});
const q = parseOrThrow(Question, { kind: 'text', answer: ['危険予知'] });
console.log(parseOrThrow(v.object({ startOn: v.date({ min: '2026-01-01' }) }), { startOn: '2026-11-10' })); // 2026-02-30 などの実在しない日付は 422
console.log(parseOrThrow(v.object({ at: v.dateTime() }), { at: '2026-11-09T10:00:00+09:00' })); // { at: '2026-11-09T01:00:00.000Z' }。時差なしは 422
if (q.kind === 'text') console.log(q.answer);
