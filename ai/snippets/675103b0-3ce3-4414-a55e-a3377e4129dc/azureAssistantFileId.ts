/** Azure OpenAI Files の content API 対象は file- / assistant- のみ。クライアント UUID は対象外 */
export function isAzureAssistantFilesApiId(fileId: string): boolean {
  const id = fileId.trim();
  return id.startsWith('file-') || id.startsWith('assistant-');
}
