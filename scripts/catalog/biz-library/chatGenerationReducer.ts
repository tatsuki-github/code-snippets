export type ChatView = { generation: string; seq: number; status: 'running' | 'complete' | 'cancelled'; text: string };
export type ChatEvent =
  | { type: 'start'; generation: string }
  | { type: 'delta'; generation: string; seq: number; text: string }
  | { type: 'done'; generation: string; seq: number }
  | { type: 'cancel'; generation: string };

export function reduceChatGeneration(view: ChatView | null, event: ChatEvent): ChatView | null {
  if (!event.generation) throw new TypeError('Missing generation ID');
  if (event.type === 'start') {
    if (view?.generation === event.generation) return view;
    return { generation: event.generation, seq: 0, status: 'running', text: '' };
  }
  if (!view || view.generation !== event.generation || view.status !== 'running') return view;
  if (event.type === 'cancel') return { ...view, status: 'cancelled' };
  if (!Number.isSafeInteger(event.seq) || event.seq < 1) throw new TypeError('Invalid chat sequence');
  if (event.seq <= view.seq) return view;
  if (event.seq !== view.seq + 1) throw new TypeError('Chat event gap');
  if (event.type === 'done') return { ...view, seq: event.seq, status: 'complete' };
  if (typeof event.text !== 'string' || view.text.length + event.text.length > 50_000) throw new TypeError('Invalid chat delta');
  return { ...view, seq: event.seq, text: view.text + event.text };
}
