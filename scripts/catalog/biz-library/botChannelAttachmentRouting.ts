type File = { id: string; mime: string; bytes: number; linkAllowed: boolean };
type Channel = { types: string[]; maxBytes: number; maxFiles: number; scopedLinks: boolean };

export function routeBotAttachments(files: File[], channel: Channel) {
  if (!Number.isSafeInteger(channel.maxBytes) || channel.maxBytes < 0 ||
      !Number.isSafeInteger(channel.maxFiles) || channel.maxFiles < 0) throw new RangeError('Invalid attachment limit');
  const seen = new Set<string>();
  let count = 0;
  return files.map(({ id, mime, bytes, linkAllowed }) => {
    if (!id || !mime || !Number.isSafeInteger(bytes) || bytes < 1 || seen.has(id)) throw new Error('Invalid bot attachment');
    seen.add(id);
    if (count < channel.maxFiles && bytes <= channel.maxBytes && channel.types.includes(mime)) {
      count++;
      return { id, route: 'attachment' };
    }
    return { id, route: channel.scopedLinks && linkAllowed ? 'scoped_link' : 'manual_review' };
  });
}
