import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { convertSrtToWebVtt } from './lib/srtToWebVtt';

const USAGE = '使い方: npm start -- input.srt output.vtt [--offset-ms=-500] [--encoding=shift_jis]';

async function main() {
  const { values, positionals } = parseArgs({
    options: {
      help: { type: 'boolean', short: 'h' },
      'offset-ms': { type: 'string', default: '0' },
      encoding: { type: 'string', default: 'utf-8' },
    },
    allowPositionals: true,
  });
  if (values.help) {
    console.log(USAGE);
    return;
  }
  const offset = values['offset-ms'];
  if (positionals.length !== 2 || !/^[+-]?\d+$/.test(offset)) throw new Error(USAGE);

  const [input, output] = positionals;
  const decoder = new TextDecoder(values.encoding, { fatal: true });
  const srt = decoder.decode(await readFile(input));
  const { vtt, cueCount, dropped, clipped } = convertSrtToWebVtt(srt, Number(offset));
  await writeFile(output, vtt, { encoding: 'utf8', flag: 'wx' });
  console.log(`出力 ${cueCount} 件（除外 ${dropped} 件、開始を 0 ms に補正 ${clipped} 件）`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
