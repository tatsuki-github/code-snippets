/**
 * 使用例。i18n/request.ts の getRequestConfig で formats も渡すと、メッセージの中（{d, date, short}）でも同じ書式になる:
 *   import { formats } from './format';
 *   return { locale, messages, timeZone: 'Asia/Tokyo', formats };
 */
import { useNow } from 'next-intl';
import { getNow } from 'next-intl/server';
import { getAppFormat, useAppFormat } from './intlFormat';

type Order = { id: string; createdAt: string; total: number; items: string[]; ratio: number; sizeBytes: number };

/** Server Component（async）: getAppFormat と getNow を使う。 */
export async function OrderSummary({ order }: { order: Order }) {
  const f = await getAppFormat();
  const now = await getNow(); // サーバーとブラウザで同じ基準時刻にする
  return (
    <dl>
      <dt>注文日時</dt>
      <dd>
        <time dateTime={order.createdAt}>{f.dateTime(order.createdAt)}</time>（{f.relative(order.createdAt, now)}）
      </dd>
      <dt>合計</dt>
      <dd>{f.currency(order.total)}</dd>
      <dt>商品</dt>
      <dd>{f.list(order.items)}</dd>
      <dt>達成率</dt>
      <dd>{f.percent(order.ratio)}</dd>
      <dt>添付</dt>
      <dd>{f.bytes(order.sizeBytes)}</dd>
    </dl>
  );
}

/** Client Component（先頭に 'use client'）: useAppFormat と useNow。1 分ごとに「◯分前」を更新する。 */
export function LastUpdated({ at }: { at: string }) {
  const f = useAppFormat();
  const now = useNow({ updateInterval: 60_000 });
  return <span title={f.dateTime(at)}>{f.relative(at, now)}に更新</span>;
}
