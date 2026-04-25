import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

interface AuthStore {
  providers: Record<string, { apiKey: string; addedAt: string }>;
}

export class AuthManager {
  private authPath: string;

  constructor(tacHome?: string) {
    const home = tacHome ?? join(homedir(), '.tac');
    mkdirSync(home, { recursive: true });
    this.authPath = join(home, 'auth.json');
  }

  private load(): AuthStore {
    if (!existsSync(this.authPath)) return { providers: {} };
    return JSON.parse(readFileSync(this.authPath, 'utf-8'));
  }

  private save(store: AuthStore): void {
    writeFileSync(this.authPath, JSON.stringify(store, null, 2));
  }

  saveKey(provider: string, apiKey: string): void {
    const store = this.load();
    store.providers[provider] = { apiKey, addedAt: new Date().toISOString() };
    this.save(store);
  }

  getKey(provider: string): string | null {
    const store = this.load();
    return store.providers[provider]?.apiKey ?? null;
  }

  listProviders(): string[] {
    const store = this.load();
    return Object.keys(store.providers);
  }
}
