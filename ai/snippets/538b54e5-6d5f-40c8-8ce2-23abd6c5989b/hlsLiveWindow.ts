type Segment = { sequence: number; discontinuity: number; url: string; duration: number };

export function readHlsLiveSegments(playlist: string, baseUrl: string): Segment[] {
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:' || base.username || base.password) throw new TypeError('Invalid HLS playlist URL');
  const lines = playlist.split(/\r?\n/);
  if (lines.shift() !== '#EXTM3U') throw new SyntaxError('Invalid HLS header');
  let sequence = 0;
  let discontinuity = 0;
  let duration: number | undefined;
  const rows: Segment[] = [];
  const headers = new Set<string>();
  for (const line of lines) {
    if (!line) continue;
    const number = /^#EXT-X-(MEDIA-SEQUENCE|DISCONTINUITY-SEQUENCE):(\d+)$/.exec(line);
    if (number) {
      const value = Number(number[2]);
      if (rows.length || duration !== undefined || headers.has(number[1]) || !Number.isSafeInteger(value)) throw new SyntaxError('Invalid HLS sequence header');
      headers.add(number[1]);
      if (number[1] === 'MEDIA-SEQUENCE') sequence = value;
      else discontinuity = value;
    } else if (line === '#EXT-X-DISCONTINUITY') discontinuity++;
    else if (line.startsWith('#EXTINF:')) {
      const match = /^#EXTINF:(\d+(?:\.\d+)?),/.exec(line);
      if (!match || duration !== undefined || !Number.isFinite(Number(match[1]))) throw new SyntaxError('Invalid HLS EXTINF');
      duration = Number(match[1]);
    } else if (/^#EXT-X-(?:BYTERANGE|SKIP|STREAM-INF|PART|MEDIA-SEQUENCE|DISCONTINUITY-SEQUENCE):/.test(line)) {
      throw new SyntaxError('Unsupported HLS tag');
    } else if (!line.startsWith('#')) {
      if (duration === undefined || !Number.isSafeInteger(sequence) || !Number.isSafeInteger(discontinuity)) throw new SyntaxError('Invalid HLS segment');
      const url = new URL(line, base);
      if (url.protocol !== 'https:' || url.origin !== base.origin || url.username || url.password || line.includes('#')) throw new TypeError('Untrusted HLS segment URL');
      rows.push({ sequence: sequence++, discontinuity, url: url.href, duration });
      duration = undefined;
    }
  }
  if (duration !== undefined || !rows.length) throw new SyntaxError('Incomplete HLS segments');
  return rows;
}

export function planHlsLiveResume(playlist: string, url: string, lastSequence: number) {
  if (!Number.isSafeInteger(lastSequence) || lastSequence < -1) throw new RangeError('Invalid HLS checkpoint');
  const segments = readHlsLiveSegments(playlist, url);
  if (segments.at(-1)!.sequence < lastSequence) throw new RangeError('HLS sequence regressed');
  return { missed: lastSequence === -1 ? 0 : Math.max(0, segments[0].sequence - lastSequence - 1),
    next: segments.filter((segment) => segment.sequence > lastSequence) };
}
