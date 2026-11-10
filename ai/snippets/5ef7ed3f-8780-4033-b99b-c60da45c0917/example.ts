import { verifyOciBlob } from './ociBlobDescriptorVerify';

export async function run(s: { text: string; descriptor: Parameters<typeof verifyOciBlob>[1]; limit: number }) {
  return verifyOciBlob(new TextEncoder().encode(s.text), s.descriptor, s.limit);
}
