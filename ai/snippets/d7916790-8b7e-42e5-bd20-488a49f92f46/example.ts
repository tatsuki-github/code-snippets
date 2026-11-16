import { CosmosClient } from './azureCosmosClient';

// 接続文字列は Azure Portal の Cosmos DB アカウント →「キー」から。環境変数で渡す（リポジトリ・ログへ入れない）:
//   COSMOS_CONNECTION_STRING='AccountEndpoint=https://xxx.documents.azure.com:443/;AccountKey=…;'
const cosmos = new CosmosClient({ connectionString: process.env.COSMOS_CONNECTION_STRING! });

// データベース・コンテナがなければ作る（パーティションキーは最初に決める。後から変えられない）
await cosmos.createDatabaseIfNotExists('app');
type Todo = { id: string; tenantId: string; title: string; done: boolean };
const todos = await cosmos.database('app').createContainerIfNotExists<Todo>('todos', '/tenantId');

await todos.upsert({ id: 't1', tenantId: 'acme', title: '牛乳を買う', done: false });
console.log(await todos.read('t1', 'acme')); // 第 2 引数はパーティションキーの値

// 同時更新に強い更新（ETag が古ければ読み直してやり直す）
await todos.update('t1', 'acme', (cur) => ({ ...cur, done: true }));

// クエリはパラメーターで渡す（文字列連結しない）。パーティションキーを渡すと 1 パーティションだけ読む（安い・速い）
const open = await todos.query<Todo>('SELECT * FROM c WHERE c.done = @done ORDER BY c.title', [{ name: '@done', value: false }], { partitionKey: 'acme' });
console.log(open.length);

await todos.delete('t1', 'acme');
// ローカル開発: Cosmos DB Emulator は自己署名証明書のため、開発時だけ NODE_TLS_REJECT_UNAUTHORIZED=0 が必要（本番では使わない）
