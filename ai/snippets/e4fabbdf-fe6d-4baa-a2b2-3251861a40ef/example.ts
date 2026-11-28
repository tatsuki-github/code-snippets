// 起動時に 1 回だけ資格情報を作り、各 SDK クライアントへ同じインスタンスを渡す。
import { AZURE_SCOPES, bearerHeader, describeAzureCredential, getAzureCredential } from './azureCredential';

const credential = getAzureCredential();
// 例: { kind: 'managed-identity', clientId: '…', reason: 'WEBSITE_INSTANCE_ID あり（Azure 上）' }（トークンは出さない）
console.info('Azure 資格情報', describeAzureCredential());

// SDK には credential をそのまま渡す（スコープは SDK が決める）:
//   new CosmosClient({ endpoint, aadCredentials: credential })
//   new BlobServiceClient(`https://${account}.blob.core.windows.net`, credential)

// 生の REST（Azure Resource Manager）を呼ぶ例
const subscriptionId = process.env.AZURE_SUBSCRIPTION_ID!;
const res = await fetch(`https://management.azure.com/subscriptions/${subscriptionId}/resourcegroups?api-version=2021-04-01`, {
  headers: { authorization: await bearerHeader(credential, AZURE_SCOPES.management) },
});
console.log(res.status, ((await res.json()) as { value: { name: string }[] }).value.map((g) => g.name));
