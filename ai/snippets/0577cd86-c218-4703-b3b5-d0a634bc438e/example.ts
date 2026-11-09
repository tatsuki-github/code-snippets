import { convertSrtToWebVtt } from './srtToWebVtt';

const srt = '1\n00:00:01,000 --> 00:00:02,500\n字幕のサンプル\n';
const { vtt } = convertSrtToWebVtt(srt, 250);
console.log(vtt); // WEBVTT、00:00:01.250 --> 00:00:02.750
