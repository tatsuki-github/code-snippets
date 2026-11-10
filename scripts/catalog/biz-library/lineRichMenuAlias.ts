export type LineAliasChange = { aliasId: string; currentMenuId?: string; desiredMenuId: string };
export type LineAliasWrite = { path: string; body: { richMenuAliasId?: string; richMenuId: string } };
const ALIAS = /^[a-z0-9_-]{1,32}$/;
const MENU = /^richmenu-[a-f0-9]{32}$/;

/** 作成済みのメニューを切り替える action と、必要な alias API の POST を組み立てる。 */
export function planLineRichMenuSwitch(change: LineAliasChange, data: string): {
  action: { type: 'richmenuswitch'; richMenuAliasId: string; data: string };
  write: LineAliasWrite | null;
} {
  const { aliasId, currentMenuId, desiredMenuId } = change;
  if (typeof aliasId !== 'string' || !ALIAS.test(aliasId) || typeof desiredMenuId !== 'string' || !MENU.test(desiredMenuId)
    || (currentMenuId !== undefined && (typeof currentMenuId !== 'string' || !MENU.test(currentMenuId)))) {
    throw new RangeError('invalid LINE rich menu or alias ID');
  }
  if (typeof data !== 'string' || data.length === 0 || data.length > 300) throw new RangeError('invalid LINE rich menu action data');
  const base = '/v2/bot/richmenu/alias';
  const write = currentMenuId === desiredMenuId ? null : currentMenuId === undefined
    ? { path: base, body: { richMenuAliasId: aliasId, richMenuId: desiredMenuId } }
    : { path: `${base}/${aliasId}`, body: { richMenuId: desiredMenuId } };
  return { action: { type: 'richmenuswitch', richMenuAliasId: aliasId, data }, write };
}
