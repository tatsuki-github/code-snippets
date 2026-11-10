import { readDiscordInteraction } from './discordInteraction';

console.log(await readDiscordInteraction(new Uint8Array(), new Headers(), {
  publicKeyHex: 'a'.repeat(64), applicationId: '123',
}).catch((error: Error) => error.message)); // invalid Discord signature or timestamp
