import { matchSlsaSubject } from './slsaSubjectMatch';

export function run(s: { statement: Parameters<typeof matchSlsaSubject>[0]; text: string }) {
  return matchSlsaSubject(s.statement, 'app.bin', new TextEncoder().encode(s.text), {
    builder: 'https://build.example/isolated', buildType: 'https://build.example/types/v1',
  });
}
