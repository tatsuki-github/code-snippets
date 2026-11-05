import { generateTotpSecret, otpauthUri, verifyTotp } from './totp';

const secret = generateTotpSecret(); // 登録時に発行し、暗号化して保存
const uri = otpauthUri({ secret, account: 'taro@example.com', issuer: 'MyApp' }); // QR コード化して表示
console.log(uri);

const lastUsedCounter = 0; // DB に保存している直近の成功 counter
const counter = await verifyTotp(secret, '123456');
if (counter !== null && counter > lastUsedCounter) {
  // 認証成功。counter を保存して同じコードの再利用を拒否する
}
