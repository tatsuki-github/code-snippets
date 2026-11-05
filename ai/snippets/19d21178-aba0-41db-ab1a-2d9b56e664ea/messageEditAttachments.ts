export type MessageEditUploadedFile = {
  name: string;
  content?: string;
  mediaType: string;
  id?: string;
  blobPath?: string;
  blobContainer?: string;
};

export function attachmentFingerprint(files: MessageEditUploadedFile[]): string {
  return JSON.stringify(
    files.map((file) => ({
      name: file.name,
      content: file.content ?? '',
      mediaType: file.mediaType,
      id: file.id ?? '',
      blobPath: file.blobPath ?? '',
      blobContainer: file.blobContainer ?? '',
    })),
  );
}

export function hasAttachmentChanges(
  original: MessageEditUploadedFile[] | undefined,
  edited: MessageEditUploadedFile[],
): boolean {
  return attachmentFingerprint(original ?? []) !== attachmentFingerprint(edited);
}

export function cloneUploadedFiles(files: MessageEditUploadedFile[] | undefined): MessageEditUploadedFile[] {
  return (files ?? []).map((file) => ({ ...file }));
}

export function resolveRegenerateUploadedFiles(
  files: MessageEditUploadedFile[] | undefined,
  existing: MessageEditUploadedFile[] | undefined,
): MessageEditUploadedFile[] {
  return files !== undefined ? files : (existing ?? []);
}

export type FooterUploadedFile = {
  id?: string;
  filename?: string;
  name?: string;
  content?: string;
  mediaType?: string;
  blobPath?: string;
  blobContainer?: string;
  expectedSize?: number;
  backend?: 'azure' | 'agentcore';
};

export type ExecuteChatFileInput = MessageEditUploadedFile & {
  filename?: string;
  expectedSize?: number;
  backend?: 'azure' | 'agentcore';
};

/**
 * Map footer file-management pool into executeChat's filesToUse.
 * Preserve base64 `content` when present and blobPath for Bedrock CI (writeFiles via BE hydrate).
 * Azure CI still uses `id` when content is empty.
 */
export function mapFooterFilesForExecuteChat(
  footerUploadedFiles: FooterUploadedFile[],
): ExecuteChatFileInput[] {
  return footerUploadedFiles.map((file) => {
    const name = String(file.filename || file.name || '').trim();
    return {
      id: file.id,
      filename: name,
      name,
      mediaType: file.mediaType ?? '',
      content: file.content ?? '',
      ...(file.blobPath ? { blobPath: file.blobPath } : {}),
      ...(file.blobContainer ? { blobContainer: file.blobContainer } : {}),
      ...(typeof file.expectedSize === 'number' ? { expectedSize: file.expectedSize } : {}),
      ...(file.backend ? { backend: file.backend } : {}),
    };
  });
}

function resolveFooterFilesForCodeInterpreter(params: {
  isAgentChatMenu: boolean;
  isCodeInterpreterEnabled: boolean;
  footerUploadedFiles?: FooterUploadedFile[];
}): ExecuteChatFileInput[] | null {
  if (
    params.isAgentChatMenu &&
    params.isCodeInterpreterEnabled &&
    params.footerUploadedFiles &&
    params.footerUploadedFiles.length > 0
  ) {
    return mapFooterFilesForExecuteChat(params.footerUploadedFiles);
  }
  return null;
}

export function resolveFilesToUseForExecuteChat(params: {
  files: MessageEditUploadedFile[] | undefined;
  isRegenerate: boolean;
  isAgentChatMenu: boolean;
  isCodeInterpreterEnabled: boolean;
  footerUploadedFiles?: FooterUploadedFile[];
}): ExecuteChatFileInput[] | undefined {
  if (params.files !== undefined) {
    if (
      !params.isRegenerate &&
      params.files.length === 0 &&
      params.isAgentChatMenu &&
      params.isCodeInterpreterEnabled
    ) {
      const footerFiles = resolveFooterFilesForCodeInterpreter(params);
      if (footerFiles) {
        return footerFiles;
      }
    }
    return params.files;
  }
  if (params.isRegenerate) {
    return undefined;
  }
  const footerFiles = resolveFooterFilesForCodeInterpreter(params);
  if (footerFiles) {
    return footerFiles;
  }
  return [];
}

export type EditedFileForSend = {
  name: string;
  content: string;
  mediaType: string;
  id?: string;
  blobPath?: string;
  blobContainer?: string;
};

export function mapEditedFilesForSend(files: MessageEditUploadedFile[]): EditedFileForSend[] {
  return files.map((file) => ({
    name: file.name,
    content: file.content ?? '',
    mediaType: file.mediaType,
    ...(file.id ? { id: file.id } : {}),
    ...(file.blobPath ? { blobPath: file.blobPath } : {}),
    ...(file.blobContainer ? { blobContainer: file.blobContainer } : {}),
  }));
}
