import { CircuitOpenError, createCircuitBreaker } from './circuitBreaker';

// 決済 API が落ちている間は呼び出さず、すぐ 503 を返す
const payments = createCircuitBreaker({
  name: 'payments-api',
  minCalls: 5,
  failureRate: 0.5,
  openMs: 10_000,
  timeoutMs: 3_000,
  // 400 系（入力エラー）は相手の障害ではないので、遮断の判断に数えない
  isFailure: (e) => !(e instanceof Error && 'status' in e && Number((e as { status: number }).status) < 500),
  onStateChange: (from, to, name) => console.log(`[circuit] ${name}: ${from} -> ${to}`),
});

async function charge(amount: number) {
  try {
    return await payments.run(async () => {
      const res = await fetch('https://payments.example.com/charges', { method: 'POST', body: JSON.stringify({ amount }) });
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
      return res.json();
    });
  } catch (e) {
    if (e instanceof CircuitOpenError) return { error: '決済が一時的に利用できません', retryAfterSec: Math.ceil(e.retryAfterMs / 1000) };
    throw e;
  }
}

console.log(payments.state); // closed
void charge;
