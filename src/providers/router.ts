import type { AIProvider } from './types.js';
import { ClaudeProvider } from './claude.js';
import { OpenAIProvider } from './openai.js';
import { GeminiProvider } from './gemini.js';
import { OllamaProvider } from './ollama.js';
import { OpenAICompatibleProvider } from './openai-compatible.js';
import { Settings } from '../config/settings.js';
import { AuthManager } from '../config/auth.js';

interface ProfileEntry {
  provider: string;
  model: string;
}

interface ProfileMap {
  ask: ProfileEntry;
  design: ProfileEntry;
  safe: ProfileEntry;
  auto: ProfileEntry;
  default: ProfileEntry;
}

export const PROFILES: Record<string, ProfileMap> = {
  quality: {
    ask: { provider: 'claude', model: 'claude-opus-4-20250514' },
    design: { provider: 'claude', model: 'claude-opus-4-20250514' },
    safe: { provider: 'claude', model: 'claude-opus-4-20250514' },
    auto: { provider: 'claude', model: 'claude-opus-4-20250514' },
    default: { provider: 'claude', model: 'claude-opus-4-20250514' },
  },
  balanced: {
    ask: { provider: 'claude', model: 'claude-opus-4-20250514' },
    design: { provider: 'claude', model: 'claude-opus-4-20250514' },
    safe: { provider: 'claude', model: 'claude-haiku-3-5-20241022' },
    auto: { provider: 'claude', model: 'claude-haiku-3-5-20241022' },
    default: { provider: 'claude', model: 'claude-sonnet-4-20250514' },
  },
  fast: {
    ask: { provider: 'claude', model: 'claude-sonnet-4-20250514' },
    design: { provider: 'claude', model: 'claude-sonnet-4-20250514' },
    safe: { provider: 'claude', model: 'claude-sonnet-4-20250514' },
    auto: { provider: 'claude', model: 'claude-sonnet-4-20250514' },
    default: { provider: 'claude', model: 'claude-sonnet-4-20250514' },
  },
  budget: {
    ask: { provider: 'claude', model: 'claude-haiku-3-5-20241022' },
    design: { provider: 'claude', model: 'claude-haiku-3-5-20241022' },
    safe: { provider: 'claude', model: 'claude-haiku-3-5-20241022' },
    auto: { provider: 'claude', model: 'claude-haiku-3-5-20241022' },
    default: { provider: 'claude', model: 'claude-haiku-3-5-20241022' },
  },
};

const FALLBACK_ORDER = ['claude', 'openai', 'gemini', 'ollama'];

const DEFAULT_MODELS: Record<string, string> = {
  claude: 'claude-sonnet-4-20250514',
  openai: 'gpt-4o',
  gemini: 'gemini-2.0-flash',
  ollama: 'llama3',
};

export class AIRouter {
  private settings: Settings;
  private auth: AuthManager;

  constructor(settings: Settings, auth: AuthManager) {
    this.settings = settings;
    this.auth = auth;
  }

  getProvider(stage?: string): { provider: AIProvider; model: string } {
    // Check custom modelMap first
    if (stage && this.settings.modelMap[stage]) {
      const mapping = this.settings.modelMap[stage];
      const provider = this.createProvider(mapping.provider);
      if (provider) {
        return { provider, model: mapping.model };
      }
    }

    // Use profile mapping
    const profile = PROFILES[this.settings.profile] ?? PROFILES.balanced;
    const stageKey = (stage ?? 'default') as keyof ProfileMap;
    const entry = profile[stageKey] ?? profile.default;

    // Try the profile's provider first
    const provider = this.createProvider(entry.provider);
    if (provider) {
      return { provider, model: entry.model };
    }

    // Fallback chain
    for (const fallbackName of FALLBACK_ORDER) {
      if (fallbackName === entry.provider) continue;
      const fallbackProvider = this.createProvider(fallbackName);
      if (fallbackProvider) {
        return {
          provider: fallbackProvider,
          model: DEFAULT_MODELS[fallbackName] ?? 'unknown',
        };
      }
    }

    throw new Error('No AI providers available. Run `tac settings` to configure an API key.');
  }

  listAvailable(): string[] {
    return FALLBACK_ORDER.filter(name => this.auth.hasKey(name));
  }

  private createProvider(name: string): AIProvider | null {
    switch (name) {
      case 'claude': {
        const key = this.auth.getKey('claude');
        if (!key) return null;
        return new ClaudeProvider(key);
      }
      case 'openai': {
        const key = this.auth.getKey('openai');
        if (!key) return null;
        return new OpenAIProvider(key);
      }
      case 'gemini': {
        const key = this.auth.getKey('gemini');
        if (!key) return null;
        return new GeminiProvider(key);
      }
      case 'ollama': {
        // Ollama requires explicit config (key used as a flag, value is host or 'local')
        const key = this.auth.getKey('ollama');
        if (!key) return null;
        const host = key === 'local' ? undefined : key;
        return new OllamaProvider(host);
      }
      default:
        return null;
    }
  }
}
