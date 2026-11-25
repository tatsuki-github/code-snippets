// ログインの危険度の判定（不可能な移動・初めての端末や国・短時間の失敗の多さ・匿名化の通信経路）。
// 結果に応じて「そのまま通す / 追加の認証（多要素・メールの確認）を求める / 止めて本人に通知」を決める。
// - 位置は IP から引いた緯度経度（GeoIP）を渡す。都市単位の誤差があるので、近い距離の移動は判定しない
// - 直前の成功ログインからの距離と時間で速度を出し、旅客機でも無理な速度なら「不可能な移動」
// - 判定の理由をすべて返す（監査ログ・本人への通知文・誤検知の調査に使う）

export type GeoPoint = { lat: number; lon: number; country?: string; accuracyKm?: number };
export type LoginEvent = { at: number; ip: string; geo?: GeoPoint | null; deviceId?: string | null; success: boolean; asn?: number; anonymizer?: boolean };

export type Signal = { code: 'impossible_travel' | 'new_country' | 'new_device' | 'many_failures' | 'anonymizer' | 'unusual_hour' | 'first_login'; score: number; detail: string };
export type Decision = 'allow' | 'step_up' | 'block';

/** 2 点間の大円距離（km） */
export function haversineKm(a: GeoPoint, b: GeoPoint) {
  const R = 6371.0088;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat),
    dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type RiskOptions = {
  /** これを超える速度は不可能とみなす（km/h。旅客機の巡航 900 + 余裕） */
  maxSpeedKmh?: number;
  /** この距離未満の移動は判定しない（GeoIP の誤差） */
  minDistanceKm?: number;
  /** 見る過去の期間（ミリ秒） */
  historyMs?: number;
  failureWindowMs?: number;
  failureThreshold?: number;
  /** 利用者のタイムゾーンでの、ふだんログインしない時間帯（例: [1, 5] は 1 時台〜4 時台） */
  quietHours?: [number, number];
  timeZone?: string;
  /** score の合計がこれ以上なら step_up / block */
  stepUpAt?: number;
  blockAt?: number;
};

export function assessLogin(current: LoginEvent, history: LoginEvent[], o: RiskOptions = {}) {
  const maxSpeed = o.maxSpeedKmh ?? 1000;
  const minDist = o.minDistanceKm ?? 300;
  const past = history.filter((h) => h.at < current.at && current.at - h.at <= (o.historyMs ?? 90 * 86_400_000)).sort((a, b) => a.at - b.at);
  const ok = past.filter((h) => h.success);
  const signals: Signal[] = [];

  if (!ok.length) signals.push({ code: 'first_login', score: 10, detail: '過去の成功ログインが無い（比べる材料が無い）' });

  const last = [...ok].reverse().find((h) => h.geo);
  if (last?.geo && current.geo) {
    const dist = haversineKm(last.geo, current.geo);
    const slack = (last.geo.accuracyKm ?? 50) + (current.geo.accuracyKm ?? 50);
    const effective = Math.max(0, dist - slack);
    const hours = Math.max((current.at - last.at) / 3_600_000, 1 / 60);
    const speed = effective / hours;
    if (dist >= minDist && speed > maxSpeed)
      signals.push({
        code: 'impossible_travel',
        score: 60,
        detail: `${Math.round(dist)} km を ${hours < 1 ? Math.round(hours * 60) + ' 分' : hours.toFixed(1) + ' 時間'}で移動（時速 ${Math.round(speed)} km）。前回 ${last.geo.country ?? '?'} → 今回 ${current.geo.country ?? '?'}`,
      });
  }
  if (current.geo?.country && ok.length && !ok.some((h) => h.geo?.country === current.geo!.country))
    signals.push({ code: 'new_country', score: 25, detail: `初めての国: ${current.geo.country}` });
  if (current.deviceId && ok.length && !ok.some((h) => h.deviceId === current.deviceId)) signals.push({ code: 'new_device', score: 20, detail: '初めての端末' });
  if (!current.deviceId && ok.length) signals.push({ code: 'new_device', score: 15, detail: '端末を識別できない（Cookie が消えた・別のブラウザ）' });

  const window = o.failureWindowMs ?? 3_600_000;
  const fails = past.filter((h) => !h.success && current.at - h.at <= window).length;
  if (fails >= (o.failureThreshold ?? 5)) signals.push({ code: 'many_failures', score: 30, detail: `直近 ${Math.round(window / 60_000)} 分に ${fails} 回失敗` });
  if (current.anonymizer) signals.push({ code: 'anonymizer', score: 20, detail: 'Tor・公開プロキシ・VPN からの接続' });

  if (o.quietHours && ok.length >= 10) {
    const hourOf = (t: number) => Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: o.timeZone ?? 'Asia/Tokyo' }).format(t));
    const [from, to] = o.quietHours;
    const inQuiet = (h: number) => (from <= to ? h >= from && h < to : h >= from || h < to);
    const h = hourOf(current.at);
    if (inQuiet(h) && ok.filter((x) => inQuiet(hourOf(x.at))).length / ok.length < 0.05)
      signals.push({ code: 'unusual_hour', score: 10, detail: `ふだんログインしない時間帯（${h} 時台）` });
  }

  const score = Math.min(
    100,
    signals.reduce((n, s) => n + s.score, 0),
  );
  const decision: Decision = score >= (o.blockAt ?? 80) ? 'block' : score >= (o.stepUpAt ?? 30) ? 'step_up' : 'allow';
  return { decision, score, signals };
}

/** 本人への通知文（「心当たりが無ければパスワードの変更を」） */
export function notifyText(r: ReturnType<typeof assessLogin>, when: Date, timeZone = 'Asia/Tokyo') {
  const t = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(when);
  const reasons = r.signals.filter((s) => s.code !== 'first_login').map((s) => `・${s.detail}`);
  return [`${t} に、ふだんと異なる状況でのログインがありました。`, ...reasons, '心当たりが無い場合は、すぐにパスワードを変更し、ログイン中の端末を確認してください。'].join('\n');
}
