import { InviteService, MemoryInviteStore } from './inviteLinks';

const invites = new InviteService(new MemoryInviteStore()); // 本番は DB 用の InviteStore を実装する

// 管理者が、7 日間・3 人まで使えるリンクを発行（社内ドメインだけ）
const { token } = invites.create({ createdBy: 'admin-1', ttlMs: 7 * 86_400_000, maxUses: 3, domain: 'example.co.jp', role: 'member' });
console.log(`https://app.example.com/join?t=${token}`);

console.log(invites.peek(token, 'taro@example.co.jp').ok); // 画面表示前の確認
console.log(invites.redeem(token, 'taro@example.co.jp')); // 登録の確定時に使用回数を増やす
console.log(invites.redeem(token, 'x@gmail.com')); // { ok: false, reason: 'domain_mismatch' }
