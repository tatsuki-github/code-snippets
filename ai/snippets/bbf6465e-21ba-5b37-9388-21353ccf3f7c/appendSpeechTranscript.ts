export function appendSpeechTranscript(currentMessage: string, transcript: string): string {
  const next = transcript.trim();
  if (!next) {
    return currentMessage;
  }

  const base = currentMessage.trimEnd();
  if (!base) {
    return next;
  }
  return `${base}\n${next}`;
}
