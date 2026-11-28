// src/functions/index.ts（package.json の "main": "dist/src/functions/*.js" から読まれる）
// Cosmos DB を保存先にして HTTP 関数を登録する例。
import { randomUUID } from 'node:crypto';
import { CosmosClient } from '@azure/cosmos';
import { DefaultAzureCredential } from '@azure/identity';
import { registerHttpFunctions, type Todo, type TodoStore } from './azureFunctionsHttp';

const cosmos = new CosmosClient({ endpoint: process.env.COSMOS_ENDPOINT!, aadCredentials: new DefaultAzureCredential() });
const container = cosmos.database('app').container('todos'); // パーティションキー /id

const store: TodoStore = {
  get: async (id) => (await container.item(id, id).read<Todo>()).resource,
  create: async (input) => {
    const todo: Todo = { id: randomUUID(), ...input, done: false, createdAt: new Date().toISOString() };
    await container.items.create(todo);
    return todo;
  },
  ping: async () => { await container.read(); },
};

registerHttpFunctions(store);

// ローカル: func start → curl -X POST localhost:7071/api/todos -H 'content-type: application/json' -d '{"title":"牛乳"}'
// Azure 上: authLevel 'function' の関数は ?code=<関数キー> か x-functions-key ヘッダーが必要
