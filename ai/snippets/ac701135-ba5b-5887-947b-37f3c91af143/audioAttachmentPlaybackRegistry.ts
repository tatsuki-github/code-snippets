type BlobRegistration = {
  url: string;
  ownerId: string;
};

const blobRegistry = new Map<string, BlobRegistration>();
const audioElements = new Map<string, HTMLAudioElement>();

/** Footer 添付チップ用の registry owner（compose 領域） */
export const FOOTER_AUDIO_PLAYBACK_OWNER = 'footer-compose';

export function registerAudioBlob(ownerId: string, attachmentId: string, file: File): string {
  revokeAudioBlob(attachmentId);
  const url = URL.createObjectURL(file);
  blobRegistry.set(attachmentId, { url, ownerId });
  return url;
}

export function getAudioBlobUrl(attachmentId: string): string | undefined {
  return blobRegistry.get(attachmentId)?.url;
}

export function hasAudioBlobUrl(attachmentId: string): boolean {
  return blobRegistry.has(attachmentId);
}

export function revokeAudioBlob(attachmentId: string): void {
  const entry = blobRegistry.get(attachmentId);
  if (entry) {
    URL.revokeObjectURL(entry.url);
    blobRegistry.delete(attachmentId);
  }
  audioElements.delete(attachmentId);
}

export function revokeAudioBlobsByOwner(ownerId: string): void {
  for (const [attachmentId, entry] of blobRegistry) {
    if (entry.ownerId === ownerId) {
      revokeAudioBlob(attachmentId);
    }
  }
}

/** テストの teardown 専用。本番 UI からは owner 単位の revoke を使う */
export function revokeAllAudioBlobs(): void {
  for (const attachmentId of [...blobRegistry.keys()]) {
    revokeAudioBlob(attachmentId);
  }
}

export function registerAudioElement(attachmentId: string, element: HTMLAudioElement | null): void {
  if (element) {
    audioElements.set(attachmentId, element);
    return;
  }
  audioElements.delete(attachmentId);
}

export function notifyAudioPlaybackStarted(activeId: string): void {
  for (const [id, element] of audioElements) {
    if (id !== activeId && !element.paused) {
      element.pause();
    }
  }
}
