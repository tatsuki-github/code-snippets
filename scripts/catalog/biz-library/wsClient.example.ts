import { createReconnectingSocket } from './wsClient';

declare function fetchShortLivedToken(): Promise<string>;

const socket = createReconnectingSocket({
  // 再接続のたびに新しいトークンを付ける（URL に長期の秘密を入れない）
  url: async () => `wss://api.example.com/realtime?token=${await fetchShortLivedToken()}`,
  onMessage: (text) => console.log('受信', JSON.parse(text)),
  onStatus: (s, info) => console.log('状態', s, info), // 画面に「再接続中…」を出す
  heartbeat: { intervalMs: 20_000, timeoutMs: 10_000, ping: () => JSON.stringify({ type: 'ping' }) },
});

socket.send({ type: 'subscribe', channel: 'orders' }); // 接続前でもキューされ、接続後に送られる
window.addEventListener('beforeunload', () => socket.close());
