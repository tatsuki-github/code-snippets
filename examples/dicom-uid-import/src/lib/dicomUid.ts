export function normalizeDicomUid(raw: string) {
  if (typeof raw !== 'string' || !raw || raw.length > 64) throw new SyntaxError('Invalid DICOM UID length');
  const padded = raw.endsWith('\0');
  if (padded && raw.length % 2 !== 0) throw new SyntaxError('Invalid DICOM UID padding');
  const uid = padded ? raw.slice(0, -1) : raw;
  if (!/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*))+$/u.test(uid)) throw new SyntaxError('Invalid DICOM UID component');
  const [root, child] = uid.split('.');
  if (!['0', '1', '2'].includes(root) || (root !== '2' && (child.length > 2 || Number(child) > 39))) {
    throw new SyntaxError('Invalid DICOM UID root');
  }
  return uid;
}

export function dicomUidFromUuid(uuid: string) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uuid)) throw new SyntaxError('Invalid UUID');
  return '2.25.' + BigInt('0x' + uuid.replace(/-/g, '')).toString();
}
