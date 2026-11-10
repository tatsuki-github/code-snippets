import { readGitHubPrReview } from './githubPrWebhook';

console.log(await readGitHubPrReview(new Uint8Array(), new Headers(), {
  secret: 'configured-secret', repository: 'example/demo', baseRefs: ['main'],
}).catch((error: Error) => error.message)); // invalid GitHub signature
