import { buildGenAiTelemetry } from './genAiTelemetry';

export function run(s: Parameters<typeof buildGenAiTelemetry>[0]) {
  return buildGenAiTelemetry(s);
}
