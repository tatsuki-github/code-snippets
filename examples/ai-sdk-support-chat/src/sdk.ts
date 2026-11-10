import { jsonSchema, NoObjectGeneratedError, Output, streamText, type LanguageModel } from 'ai';
import { answerGroundedSupport } from './lib/groundedSupportChat';

const answerSchema = jsonSchema<{ answer: string; sources: string[] }>({
  type: 'object',
  properties: {
    answer: { type: 'string' },
    sources: { type: 'array', items: { type: 'string' } },
  },
  required: ['answer', 'sources'],
  additionalProperties: false,
});

type Retrieve = Parameters<typeof answerGroundedSupport>[1]['retrieve'];

export function answerSupportWithSdk(
  query: Parameters<typeof answerGroundedSupport>[0],
  { model, retrieve, signal }: { model: LanguageModel; retrieve: Retrieve; signal?: AbortSignal },
) {
  return answerGroundedSupport(query, {
    retrieve,
    generate: async (prompt) => {
      const result = streamText({
        model,
        prompt,
        output: Output.object({ schema: answerSchema }),
        maxOutputTokens: 500,
        maxRetries: 0,
        abortSignal: signal,
      });
      try {
        return await result.output;
      } catch (error) {
        if (NoObjectGeneratedError.isInstance(error)) return null;
        throw error;
      }
    },
  });
}
