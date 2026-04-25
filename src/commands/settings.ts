import readline from 'readline';
import { Settings } from '../config/settings.js';
import { AuthManager } from '../config/auth.js';

const PROVIDER_LIST = ['claude', 'openai', 'gemini', 'ollama', 'custom'];
const PROFILE_LIST = ['quality', 'balanced', 'fast', 'budget'];

const MODEL_CATALOG: Record<string, string[]> = {
  claude: [
    'claude-opus-4-20250514',
    'claude-sonnet-4-20250514',
    'claude-haiku-3-5-20241022',
  ],
  openai: [
    'gpt-4o',
    'gpt-4o-mini',
    'gpt-4-turbo',
    'o3-mini',
  ],
  gemini: [
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite',
    'gemini-1.5-pro',
  ],
  ollama: [
    'llama3',
    'llama3:70b',
    'codellama',
    'mistral',
    'deepseek-coder-v2',
  ],
  custom: [
    'deepseek-chat',
    'deepseek-coder',
    'mixtral-8x7b-32768',
  ],
};

export class SettingsManager {
  private settings: Settings;
  private auth: AuthManager;
  private globalDir: string;

  constructor(settings: Settings, auth: AuthManager, globalDir?: string) {
    this.settings = settings;
    this.auth = auth;
    this.globalDir = globalDir ?? Settings.defaultGlobalDir();
  }

  getProviderList(): string[] {
    return [...PROVIDER_LIST];
  }

  getProfileList(): string[] {
    return [...PROFILE_LIST];
  }

  setProvider(provider: string): void {
    this.settings.defaultProvider = provider;
  }

  setProfile(profile: string): void {
    this.settings.profile = profile;
  }

  setApiKey(provider: string, key: string): void {
    this.auth.setKey(provider, key);
  }

  setModel(model: string): void {
    this.settings.defaultModel = model;
  }

  getModelsForProvider(provider: string): string[] {
    return MODEL_CATALOG[provider] ?? [];
  }

  getConfigSummary(): string {
    const configured = this.auth.listProviders();
    return [
      `Provider:  ${this.settings.defaultProvider}`,
      `Model:     ${this.settings.defaultModel}`,
      `Profile:   ${this.settings.profile}`,
      `API Keys:  ${configured.length > 0 ? configured.join(', ') : 'none configured'}`,
    ].join('\n');
  }

  saveSettings(): void {
    this.settings.save(this.globalDir);
  }
}

export async function runSettings(): Promise<void> {
  const settings = Settings.load();
  const auth = new AuthManager();
  const mgr = new SettingsManager(settings, auth);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const ask = (question: string): Promise<string> => {
    return new Promise((resolve) => {
      rl.question(question, (answer) => resolve(answer.trim()));
    });
  };

  console.log('\n--- TAC Settings ---\n');
  console.log('Current configuration:');
  console.log(mgr.getConfigSummary());
  console.log('');

  let running = true;
  while (running) {
    console.log('Options:');
    console.log('  1. Set provider');
    console.log('  2. Set API key');
    console.log('  3. Set model');
    console.log('  4. Set profile');
    console.log('  5. Show config');
    console.log('  6. Save & exit');
    console.log('  7. Exit without saving');
    console.log('');

    const choice = await ask('Choose [1-7]: ');

    switch (choice) {
      case '1': {
        const providers = mgr.getProviderList();
        console.log('\nProviders:');
        providers.forEach((p, i) => console.log(`  ${i + 1}. ${p}`));
        const idx = parseInt(await ask('Select provider [1-5]: ')) - 1;
        if (idx >= 0 && idx < providers.length) {
          mgr.setProvider(providers[idx]);
          console.log(`Provider set to: ${providers[idx]}\n`);
        }
        break;
      }
      case '2': {
        const provider = await ask('Provider name (claude/openai/gemini/ollama): ');
        const key = await ask('API key: ');
        if (provider && key) {
          mgr.setApiKey(provider, key);
          console.log(`API key saved for ${provider}\n`);
        }
        break;
      }
      case '3': {
        const models = mgr.getModelsForProvider(settings.defaultProvider);
        if (models.length > 0) {
          console.log('\nAvailable models:');
          models.forEach((m, i) => console.log(`  ${i + 1}. ${m}`));
          const idx = parseInt(await ask(`Select model [1-${models.length}]: `)) - 1;
          if (idx >= 0 && idx < models.length) {
            mgr.setModel(models[idx]);
            console.log(`Model set to: ${models[idx]}\n`);
          }
        } else {
          const model = await ask('Enter model name: ');
          if (model) {
            mgr.setModel(model);
            console.log(`Model set to: ${model}\n`);
          }
        }
        break;
      }
      case '4': {
        const profiles = mgr.getProfileList();
        console.log('\nProfiles:');
        profiles.forEach((p, i) => console.log(`  ${i + 1}. ${p}`));
        const idx = parseInt(await ask('Select profile [1-4]: ')) - 1;
        if (idx >= 0 && idx < profiles.length) {
          mgr.setProfile(profiles[idx]);
          console.log(`Profile set to: ${profiles[idx]}\n`);
        }
        break;
      }
      case '5':
        console.log('\n' + mgr.getConfigSummary() + '\n');
        break;
      case '6':
        mgr.saveSettings();
        console.log('Settings saved!');
        running = false;
        break;
      case '7':
        console.log('Exiting without saving.');
        running = false;
        break;
      default:
        console.log('Invalid choice.\n');
    }
  }

  rl.close();
}
