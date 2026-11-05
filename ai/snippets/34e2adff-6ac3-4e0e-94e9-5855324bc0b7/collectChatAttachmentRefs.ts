/**
 * モデル送信用: blobPath がある非音声添付を attachmentRefs にまとめる（ADR 022）。
 * 音声や inline content のみの添付は含めない（従来どおりメッセージ側）。
 * Bedrock CI pool（ADR 032）と、作曲家の CI 元バイナリ（ciBlobPath）は
 * codeInterpreterBlobRefs / 遅延昇格専用のため含めない
 * （誤って LLM プロンプトへ全文 hydrate するとトークン上限誤検知になる）。
 *
 * 注意: refreshAccessibleAssistantFiles の isBlobBackedCodeInterpreterFile は
 * blobPath 単独でも true になるが、ここでは通常チャット添付（ADR 022）を落とさないよう
 * backend/agentcore・cifile_ id・ciBlobPath・CI 専用 blobPath で判定する。
 */
export type ChatAttachmentRefPayload = {
  name: string;
  mediaType: string;
  blobPath: string;
  blobContainer: 'group-files' | string;
  /** upload-sessions 宣言サイズ（任意。BE hydrate の肥大検知） */
  expectedSize?: number;
};

export type AttachmentRefSourceFile = {
  id?: string;
  name?: string;
  mediaType?: string;
  content?: string;
  blobPath?: string;
  blobContainer?: string;
  expectedSize?: number;
  /** 作曲家 CI 用元バイナリ Blob（ADR 045）。ある場合は attachmentRefs 対象外 */
  ciBlobPath?: string;
  /** Bedrock CI pool は 'agentcore'（通常チャット添付は未設定 or azure） */
  backend?: 'azure' | 'agentcore';
};

function isAudioLike(file: AttachmentRefSourceFile): boolean {
  const media = (file.mediaType || '').toLowerCase();
  if (media.startsWith('audio/')) return true;
  const name = file.name || '';
  const ext = name.includes('.') ? `.${name.split('.').pop()?.toLowerCase()}` : '';
  return ['.mp3', '.wav', '.m4a', '.ogg', '.flac', '.webm', '.aac', '.wma'].includes(ext);
}

/**
 * Bedrock CI ファイル管理プール（group-files 正本）または作曲家 CI 元バイナリ。
 * attachmentRefs（チャット文書のプロンプト展開）対象外。
 * Azure 昇格・旧メタ復元後も専用パスで識別する。通常チャット Blob は除外しない。
 */
export function isCodeInterpreterBlobPoolAttachment(
  file: Pick<AttachmentRefSourceFile, 'id' | 'backend' | 'ciBlobPath' | 'blobPath'>,
): boolean {
  if (file.backend === 'agentcore') {
    return true;
  }
  const ciBlobPath = typeof file.ciBlobPath === 'string' ? file.ciBlobPath.trim() : '';
  if (ciBlobPath) {
    return true;
  }
  const blobPath = typeof file.blobPath === 'string' ? file.blobPath.trim() : '';
  if (blobPath) {
    try {
      // Backend と同じディレクトリ境界で判定し、エンコード済みの旧パスにも対応する。
      if (/(?:^|\/)uploads\/code-interpreter\//.test(decodeURIComponent(blobPath))) {
        return true;
      }
    } catch {
      // 不正な URL エンコードの検証は Backend に委ねる。
    }
  }
  const id = typeof file.id === 'string' ? file.id.trim() : '';
  return id.startsWith('cifile_');
}

export function collectChatAttachmentRefs(
  files: readonly AttachmentRefSourceFile[] | undefined,
): ChatAttachmentRefPayload[] {
  if (!files?.length) {
    return [];
  }
  const refs: ChatAttachmentRefPayload[] = [];
  for (const file of files) {
    if (isCodeInterpreterBlobPoolAttachment(file)) {
      continue;
    }
    const blobPath = typeof file.blobPath === 'string' ? file.blobPath.trim() : '';
    if (!blobPath) {
      continue;
    }
    if (isAudioLike(file)) {
      continue;
    }
    // inline content がある場合は旧クライアント互換で本文側に載せる想定のため refs には出さない
    if (typeof file.content === 'string' && file.content.length > 0) {
      continue;
    }
    const name = (file.name || 'file').trim() || 'file';
    const mediaType = (file.mediaType || 'application/octet-stream').trim();
    refs.push({
      name,
      mediaType,
      blobPath,
      blobContainer: (file.blobContainer || 'group-files').trim() || 'group-files',
      ...(typeof file.expectedSize === 'number' &&
      Number.isFinite(file.expectedSize) &&
      file.expectedSize >= 0
        ? { expectedSize: file.expectedSize }
        : {}),
    });
  }
  return refs;
}
