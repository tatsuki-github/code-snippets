import { generateStorageKey, sanitizeFilename, validateUpload } from './fileValidation';

async function handle(file: File) {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const check = validateUpload({ name: file.name, size: file.size, head }, { maxBytes: 5 * 1024 * 1024, allowedMimes: ['image/png', 'image/jpeg', 'application/pdf'] });
  if (!check.ok) return { status: 400, error: check.reason };
  return { status: 200, key: generateStorageKey('uploads', check.type.ext), displayName: sanitizeFilename(file.name) };
}
console.log(sanitizeFilename('../../etc/passwd'), typeof handle);
