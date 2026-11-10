import { answerGroundedSupport } from './groundedSupportChat';

export function run(s: { question: string; answer: unknown }) {
  return answerGroundedSupport({ tenant: 'store-a', question: s.question }, {
    retrieve: async () => [{ id: 'delivery', tenant: 'store-a', text: '発送は通常2営業日以内です。' }],
    generate: async () => s.answer,
  });
}
