import { planComposeTestStack } from './composeEphemeralTestStack';

export function run(s: Parameters<typeof planComposeTestStack>[0]) {
  return planComposeTestStack(s);
}
