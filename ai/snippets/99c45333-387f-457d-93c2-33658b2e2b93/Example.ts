import {buildAzureOpenAiUrl,mustBuildAzureOpenAiUrl} from './azureOpenAiUrl';
export const built=buildAzureOpenAiUrl('https://example.openai.azure.com/',['openai','v1','files','file-1','content'],{'api-version':'2024-01-01'});
export const href=mustBuildAzureOpenAiUrl('https://example.openai.azure.com/',['openai','deployments','gpt','chat','completions']);
