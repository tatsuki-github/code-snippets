import { readTwilioSmsStatus, decideTwilioSmsStatus } from './twilioSmsStatus';

console.log(decideTwilioSmsStatus('delivered', 'sent')); // ignore
console.log(decideTwilioSmsStatus('delivered', 'undelivered')); // conflict
