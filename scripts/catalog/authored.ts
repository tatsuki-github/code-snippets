/**
 * 作成済みライブラリ（scripts/catalog/*-library）の登録スクリプトで共通に使う、前回登録分との突き合わせ。
 */
import type { Snippet } from '../../shared/snippet';

/** 登録のたびに変わる項目（比べると毎回「変更あり」になる）と、登録スクリプトが作らない検証記録。 */
const strip = ({ updatedAt: _u, revision: _r, verification: _v, verificationHistory: _h, ...rest }: Snippet) => rest;

/** 作者が書く内容（コード・説明・利用情報・タグ・出典）が前回登録分と同じなら true。同じなら書き込まず、更新日時と版を保つ。 */
export function sameAuthored(prev: Snippet | undefined, next: Snippet): boolean {
  return !!prev && JSON.stringify(strip(prev)) === JSON.stringify(strip(next));
}

/**
 * 前回登録分の検証記録を引き継ぐ。記録は fingerprint（コードと利用情報）に結びついているので、
 * 内容が変わっていれば verificationState が自動で stale（再検証が必要）にする。説明文だけの変更で記録を失わないため。
 */
export function keepVerification(prev: Snippet | undefined, next: Snippet): Snippet {
  if (!prev?.verification) return next;
  return { ...next, verification: prev.verification, verificationHistory: prev.verificationHistory };
}
