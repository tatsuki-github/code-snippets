import { planHlsLiveResume } from './hlsLiveWindow';

export function run(s: { playlist: string; checkpoint: number }) {
  return planHlsLiveResume(s.playlist, 'https://broadcast.example/live/list.m3u8', s.checkpoint);
}
