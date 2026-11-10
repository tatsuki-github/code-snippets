import { maskPii } from './piiMask';

type Turn = { id: string; role: 'user' | 'assistant'; text: string };
type Proposed = { turnId: string; kind: 'problem' | 'attempt' | 'request'; quote: string };

export function buildHandoffEvidence(transcript: readonly Turn[], proposed: readonly Proposed[]) {
  const turns = new Map(transcript.map((turn) => [turn.id, turn]));
  if (turns.size !== transcript.length || proposed.length > 12) throw new TypeError('Invalid handoff transcript');
  return proposed.map(({ turnId, kind, quote }) => {
    const turn = turns.get(turnId);
    if (!turn || !['problem', 'attempt', 'request'].includes(kind) || typeof quote !== 'string' || !quote.trim() ||
        quote.length > 400 || !turn.text.includes(quote) || (kind === 'request' && turn.role !== 'user')) {
      throw new TypeError('Unsupported handoff quote');
    }
    return { turnId, kind, quote: maskPii(quote).text };
  });
}
