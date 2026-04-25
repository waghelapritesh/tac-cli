import { OpenAIProvider } from './openai.js';

export class OpenAICompatibleProvider extends OpenAIProvider {
  constructor(apiKey: string, baseURL: string, providerName: string) {
    super(apiKey, baseURL);
    this.name = providerName;
  }
}
