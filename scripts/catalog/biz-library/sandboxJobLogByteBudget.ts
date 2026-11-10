type Chunk = { stream: 'stdout' | 'stderr'; bytes: Uint8Array };

export function capSandboxLogs(chunks: Iterable<Chunk>, perStream: number) {
  if (!Number.isSafeInteger(perStream) || perStream < 1 || perStream > 1024 * 1024) throw new RangeError('Invalid log byte budget');
  const state = () => ({ remaining: perStream, decoder: new TextDecoder(), pieces: [] as string[], truncated: false });
  const channels = { stdout: state(), stderr: state() };
  for (const { stream, bytes } of chunks) {
    if (stream !== 'stdout' && stream !== 'stderr') throw new Error('Invalid sandbox log stream');
    const channel = channels[stream];
    const length = Math.min(channel.remaining, bytes.byteLength);
    if (length) channel.pieces.push(channel.decoder.decode(bytes.subarray(0, length), { stream: true }));
    channel.remaining -= length;
    channel.truncated ||= length < bytes.byteLength;
  }
  const finish = (channel: ReturnType<typeof state>) => ({
    text: channel.pieces.join('') + (channel.truncated ? '' : channel.decoder.decode()), truncated: channel.truncated,
  });
  return { stdout: finish(channels.stdout), stderr: finish(channels.stderr) };
}
