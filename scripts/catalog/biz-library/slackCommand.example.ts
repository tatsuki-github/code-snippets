import { readSlackCommand } from './slackCommand';

console.log(await readSlackCommand(new Uint8Array(), new Headers(), {
  signingSecret: 'configured-secret', teamId: 'T001', appId: 'A001', command: '/leave',
}).catch((error: Error) => error.message)); // invalid Slack signature or timestamp
