export type AttachmentExtractionState =
  | { status: 'extracting' }
  | { status: 'success'; text: string }
  | { status: 'error'; message?: string };

export function hasAttachmentExtractionError(
  extractions: Record<string, AttachmentExtractionState>,
): boolean {
  return Object.values(extractions).some((state) => state.status === 'error');
}

export function isAnyAttachmentExtracting(
  extractions: Record<string, AttachmentExtractionState>,
): boolean {
  return Object.values(extractions).some((state) => state.status === 'extracting');
}

export type AttachmentFileForSendCheck = {
  content?: string;
  mediaType: string;
};

/** 音声添付で文字起こし結果が files に未反映（content 空）のものがある */
export function hasAudioAttachmentWithoutContent(
  files: ReadonlyArray<AttachmentFileForSendCheck>,
): boolean {
  return files.some(
    (file) => file.mediaType.startsWith('audio/') && !file.content?.trim(),
  );
}

export function createAttachmentId(): string {
  return crypto.randomUUID();
}

/** 削除済み添付への非同期コールバック更新を抑止するレジストリ */
export type ActiveAttachmentIdRegistry = {
  register: (id: string) => void;
  unregister: (id: string) => void;
  isActive: (id: string) => boolean;
  clear: () => void;
};

export function createActiveAttachmentIdRegistry(): ActiveAttachmentIdRegistry {
  const activeIds = new Set<string>();
  return {
    register(id: string) {
      activeIds.add(id);
    },
    unregister(id: string) {
      activeIds.delete(id);
    },
    isActive(id: string) {
      return activeIds.has(id);
    },
    clear() {
      activeIds.clear();
    },
  };
}
