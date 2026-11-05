/**
 * Claude のうち sampling params（temperature 等）が deprecated な世代。
 * カタログの supportsTemperature 誤設定でも ValidationException を防ぐ。
 * 対象: Sonnet 5 / Sonnet 5.5、Opus 4.7 / 4.8、Opus 5 / 5.5
 */
export function isClaudeSamplingTemperatureDeprecated(menuValueOrModelId: string): boolean {
  const s = menuValueOrModelId.toLowerCase();
  if (s.includes('claude-sonnet-5-5')) return true;
  // Sonnet 5（Sonnet 4.5 / 4.6 は除外。`claude-sonnet-5` の直後が桁や `-` でない）
  if (/claude-sonnet-5(?:$|[^0-9-])/.test(s)) return true;
  if (s.includes('claude-opus-4-7') || s.includes('claude-opus-4-8')) return true;
  if (/claude-opus-5(?:$|[^0-9]|-)/.test(s)) return true;
  return false;
}

/**
 * Claude Sonnet 5.5 は thinking OFF に `disabled` を使えず、
 * フィールド省略時は adaptive になる。事前思考を抑えるには `between_tools` を送る。
 */
export function usesBetweenToolsThinkingOff(modelId: string): boolean {
  return modelId.includes('claude-sonnet-5-5') || /sonnet-5-5(?:$|[^0-9])/.test(modelId);
}
