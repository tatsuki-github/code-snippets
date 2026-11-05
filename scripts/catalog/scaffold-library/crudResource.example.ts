import { createApp } from './httpApp';
import { createMemoryRepository, registerCrud, type Entity } from './crudResource';
import { v, type Infer } from './validateInput';

type Task = Entity & { title: string; done: boolean };
const create = v.object({ title: v.string({ max: 100 }), done: v.boolean().default(false) });
const update = v.object({ title: v.string({ max: 100 }).optional(), done: v.boolean().optional() });

const app = createApp();
registerCrud<Task, Infer<typeof create>, Infer<typeof update>>(app, '/tasks', {
  repo: createMemoryRepository<Task>(), // 本番では DB 実装に差し替える
  createSchema: create,
  updateSchema: update,
  sortable: ['title', 'done'],
  filterable: ['done'],
  authorize: async (c, action) => {
    // 例: if (!c.state.user) throw new HttpError(401, '認証が必要です'); / action === 'delete' なら管理者のみ
    void c; void action;
  },
});
const res = await app.fetch(new Request('http://x/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: '見積もり' }) }));
console.log(res.status, await res.json());
