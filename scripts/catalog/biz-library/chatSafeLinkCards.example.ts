import { resolveChatLinkCards } from './chatSafeLinkCards';

export function run(s: { ids: string[] }) {
  return resolveChatLinkCards(s.ids, [{ id: 'shipping', label: '配送案内', href: 'https://help.example/shipping' }], new Set(['https://help.example']));
}
