import { assessLogin, notifyText, type LoginEvent } from './loginRisk';

// パスワードが合った直後（セッションを発行する前）に呼ぶ
const history: LoginEvent[] = [{ at: Date.parse('2026-04-01T01:00:00Z'), ip: '203.0.113.10', geo: { lat: 35.68, lon: 139.65, country: 'JP' }, deviceId: 'dev-abc', success: true }];
const now: LoginEvent = { at: Date.parse('2026-04-01T02:00:00Z'), ip: '198.51.100.7', geo: { lat: 51.51, lon: -0.13, country: 'GB' }, deviceId: 'dev-xyz', success: true };

const r = assessLogin(now, history, { quietHours: [1, 5], timeZone: 'Asia/Tokyo' });
console.log(
  r.decision,
  r.score,
  r.signals.map((s) => s.code),
); // block 100 ['impossible_travel', 'new_country', 'new_device']

if (r.decision === 'step_up') {
  // 多要素認証・メールの確認コードを求める
} else if (r.decision === 'block') {
  // ログインさせず、本人に通知（攻撃者に理由は返さない）
  console.log(notifyText(r, new Date(now.at)));
}
// 監査ログには r.signals をそのまま残す
