export const CONTACT_FORM_DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
export const CONTACT_FORM_DRAFT_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;

export type ContactFormDraftAttachment = {
  fileName: string;
  fileData: string;
  fileSize: number;
  mimeType: string;
};

export type ContactFormDraftFields = {
  workspaceId: string;
  companyName: string;
  contactPerson: string;
  userEmail: string;
  phoneNumber: string;
  type: string;
  content: string;
  product: string;
  attachments: ContactFormDraftAttachment[];
  priority: string;
};

export type ContactFormDraftReadResult = {
  formData: ContactFormDraftFields;
  attachmentsOmittedDueToSize: boolean;
};

type StoredContactFormDraftPayload = {
  savedAtMs: number;
  attachmentsOmittedDueToSize: boolean;
  formData: ContactFormDraftFields;
};

export function buildContactFormDraftStorageKey(
  workspaceId: string,
  userEmail: string,
): string {
  return `contactFormDraft:${workspaceId}:${userEmail}`;
}

function isNonEmpty(value: string | undefined | null): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseStoredPayload(raw: string): StoredContactFormDraftPayload | null {
  try {
    const parsed = JSON.parse(raw) as StoredContactFormDraftPayload;
    if (typeof parsed?.savedAtMs !== 'number' || !parsed.formData) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** True when the draft has no user-entered content worth persisting. */
export function isContactFormDraftEmpty(formData: ContactFormDraftFields): boolean {
  if (formData.attachments.length > 0) return false;
  return (
    !isNonEmpty(formData.companyName) &&
    !isNonEmpty(formData.contactPerson) &&
    !isNonEmpty(formData.phoneNumber) &&
    !isNonEmpty(formData.type) &&
    !isNonEmpty(formData.content) &&
    !isNonEmpty(formData.product)
  );
}

function partitionAttachmentsForDraft(attachments: ContactFormDraftAttachment[]): {
  saved: ContactFormDraftAttachment[];
  attachmentsOmittedDueToSize: boolean;
} {
  const saved: ContactFormDraftAttachment[] = [];
  let attachmentsOmittedDueToSize = false;

  for (const attachment of attachments) {
    const size =
      typeof attachment.fileSize === 'number' && Number.isFinite(attachment.fileSize)
        ? attachment.fileSize
        : 0;
    if (size >= CONTACT_FORM_DRAFT_ATTACHMENT_MAX_BYTES) {
      attachmentsOmittedDueToSize = true;
      continue;
    }
    saved.push(attachment);
  }

  return { saved, attachmentsOmittedDueToSize };
}

export function saveContactFormDraft(
  storage: Storage,
  workspaceId: string,
  userEmail: string,
  formData: ContactFormDraftFields,
  nowMs: number = Date.now(),
): void {
  if (!isNonEmpty(workspaceId) || !isNonEmpty(userEmail)) {
    return;
  }
  if (isContactFormDraftEmpty(formData)) {
    clearContactFormDraft(storage, workspaceId, userEmail);
    return;
  }

  const { saved, attachmentsOmittedDueToSize } = partitionAttachmentsForDraft(
    formData.attachments,
  );

  const payload: StoredContactFormDraftPayload = {
    savedAtMs: nowMs,
    attachmentsOmittedDueToSize,
    formData: {
      ...formData,
      workspaceId: workspaceId.trim(),
      userEmail: userEmail.trim(),
      attachments: saved,
    },
  };

  storage.setItem(
    buildContactFormDraftStorageKey(workspaceId.trim(), userEmail.trim()),
    JSON.stringify(payload),
  );
}

export function readContactFormDraft(
  storage: Storage,
  workspaceId: string,
  userEmail: string,
  nowMs: number = Date.now(),
): ContactFormDraftReadResult | null {
  if (!isNonEmpty(workspaceId) || !isNonEmpty(userEmail)) {
    return null;
  }
  const key = buildContactFormDraftStorageKey(workspaceId.trim(), userEmail.trim());
  const raw = storage.getItem(key);
  if (!raw) {
    return null;
  }
  const payload = parseStoredPayload(raw);
  if (!payload) {
    storage.removeItem(key);
    return null;
  }
  if (nowMs - payload.savedAtMs > CONTACT_FORM_DRAFT_TTL_MS) {
    storage.removeItem(key);
    return null;
  }
  if (isContactFormDraftEmpty(payload.formData)) {
    storage.removeItem(key);
    return null;
  }
  return {
    formData: payload.formData,
    attachmentsOmittedDueToSize: payload.attachmentsOmittedDueToSize,
  };
}

export function clearContactFormDraft(
  storage: Storage,
  workspaceId: string,
  userEmail: string,
): void {
  if (!isNonEmpty(workspaceId) || !isNonEmpty(userEmail)) {
    return;
  }
  storage.removeItem(buildContactFormDraftStorageKey(workspaceId.trim(), userEmail.trim()));
}
