import { generateChallenge, verifyAuthentication, verifyRegistration, type StoredCredential } from './webauthn';

const expected = { origin: 'https://app.example.com', rpId: 'app.example.com', requireUserVerification: true };

// 1) 登録: サーバーでチャレンジを作り、セッションに保存してブラウザへ返す（navigator.credentials.create の publicKey.challenge に使う）
const regChallenge = generateChallenge();
// 2) ブラウザから届いた結果（各項目は ArrayBuffer を base64url にしたもの）を検証して保存
export async function register(body: { clientDataJSON: string; attestationObject: string }, savedChallenge: string, save: (c: StoredCredential) => Promise<void>) {
  const cred = await verifyRegistration(body, { ...expected, challenge: savedChallenge });
  await save(cred); // id・公開鍵(JWK)・alg・signCount をユーザーに紐付けて保存
}

// 3) ログイン: 新しいチャレンジを発行し、届いた署名を検証。signCount は必ず更新する
export async function login(body: { id: string; clientDataJSON: string; authenticatorData: string; signature: string }, savedChallenge: string, stored: StoredCredential, update: (signCount: number) => Promise<void>) {
  const { signCount } = await verifyAuthentication(body, stored, { ...expected, challenge: savedChallenge });
  await update(signCount);
}
console.log(regChallenge);
