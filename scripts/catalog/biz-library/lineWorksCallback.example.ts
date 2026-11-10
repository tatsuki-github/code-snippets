import { readWorksTextMessage } from './lineWorksCallback';

console.log(await readWorksTextMessage(new Uint8Array(), new Headers(), {
  botId: '123', botSecret: 'configured-secret', domainId: 100,
}).catch((error: Error) => error.message)); // invalid LINE WORKS bot or signature
