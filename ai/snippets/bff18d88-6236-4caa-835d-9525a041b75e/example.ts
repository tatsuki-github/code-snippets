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
