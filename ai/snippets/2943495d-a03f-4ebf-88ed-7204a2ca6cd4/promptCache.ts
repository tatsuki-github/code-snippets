/**
 * Azure OpenAI Responses API prompt caching helpers.
 * @see https://learn.microsoft.com/en-us/azure/ai-foundry/openai/how-to/prompt-caching
 */

export type LlmPromptCacheOptions = {
    promptCacheKey?: string;
    previousResponseId?: string;
};

export type ResponsesToolResultPair = {
    toolCall: { name: string; params?: Record<string, unknown>; call_id?: string };
    toolResult: { toolName: string; success: boolean; data?: unknown; error?: string };
};

/** Models explicitly documented for Azure extended (`24h`) prompt cache retention. */
const AZURE_EXTENDED_PROMPT_CACHE_RETENTION_IDS = new Set([
    'gpt-5.4',
    'gpt-5.4-mini',
    'gpt-5.4-nano',
    'gpt-5.4-pro',
    'gpt-5.3-chat',
    'gpt-5.2',
    'gpt-5.1',
    'gpt-5',
    'gpt-5-pro',
    'gpt-4.1',
    'gpt-4.1-mini',
    'gpt-4.1-nano',
]);

/**
 * Azure documents extended retention for gpt-5.4 and older listed models.
 * Newer families (gpt-5.5+, gpt-5.6+) use different defaults — send prompt_cache_key only.
 */
export function supportsAzureExtendedPromptCacheRetention(deploymentId: string): boolean {
    if (deploymentId.startsWith('gpt-5.6') || deploymentId.startsWith('gpt-5.5')) {
        return false;
    }
    return AZURE_EXTENDED_PROMPT_CACHE_RETENTION_IDS.has(deploymentId);
}

/** Build Responses API fields for prompt caching / chaining (Tier 1). */
export function buildResponsesApiCacheFields(
    deploymentId: string,
    opts?: LlmPromptCacheOptions
): Record<string, unknown> {
    const fields: Record<string, unknown> = { store: true };
    if (opts?.promptCacheKey) {
        fields.prompt_cache_key = opts.promptCacheKey;
    }
    if (opts?.previousResponseId) {
        fields.previous_response_id = opts.previousResponseId;
    }
    if (supportsAzureExtendedPromptCacheRetention(deploymentId)) {
        fields.prompt_cache_retention = '24h';
    }
    return fields;
}

/**
 * Append tool result items to Responses API `input`.
 * When chaining via `previous_response_id`, only outputs are sent (Tier 3).
 */
export function appendToolResultsToResponsesInput(
    inputMessages: unknown[],
    toolResults: ResponsesToolResultPair[],
    chainFollowUp: boolean
): void {
    for (const { toolCall, toolResult } of toolResults) {
        if (!toolCall.call_id) {
            continue;
        }
        const baseData = toolResult.success
            ? toolResult.data
            : { success: false, error: toolResult.error };
        const toolSummary =
            toolCall.params && typeof toolCall.params === 'object' && toolCall.params.tool_summary
                ? toolCall.params.tool_summary
                : undefined;
        const resultData = toolSummary ? { ...(baseData as object), tool_summary: toolSummary } : baseData;

        if (!chainFollowUp) {
            (inputMessages as object[]).push({
                type: 'function_call',
                call_id: toolCall.call_id,
                name: toolCall.name,
                arguments:
                    typeof toolCall.params === 'string'
                        ? toolCall.params
                        : JSON.stringify(toolCall.params || {}),
            });
        }
        (inputMessages as object[]).push({
            type: 'function_call_output',
            call_id: toolCall.call_id,
            output: JSON.stringify(resultData),
        });
    }
}
