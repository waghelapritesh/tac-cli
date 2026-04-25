import * as p from '@clack/prompts';
import { AuthManager } from '../auth.js';

export async function loginCommand(opts: { provider?: string; key?: string }): Promise<void> {
  p.intro('tac login');
  const auth = new AuthManager();

  const provider = opts.provider ?? await p.select({
    message: 'Select AI provider',
    options: [
      { value: 'anthropic', label: 'Anthropic (Claude)', hint: 'recommended' },
      { value: 'openai', label: 'OpenAI (GPT)' },
      { value: 'gemini', label: 'Google (Gemini)' },
    ],
  }) as string;

  if (p.isCancel(provider)) { p.cancel('Login cancelled'); process.exit(0); }

  const apiKey = opts.key ?? await p.password({ message: `Enter your ${provider} API key` }) as string;
  if (p.isCancel(apiKey)) { p.cancel('Login cancelled'); process.exit(0); }

  auth.saveKey(provider, apiKey);
  p.outro(`Saved ${provider} API key to ~/.tac/auth.json`);
}
