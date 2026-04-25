import fs from 'fs';
import path from 'path';
import os from 'os';

export interface ModelRoute {
  provider: string;
  model: string;
}

const DEFAULTS = {
  defaultProvider: 'claude',
  defaultModel: 'claude-sonnet-4-20250514',
  profile: 'balanced',
  modelMap: {} as Record<string, ModelRoute>,
};

export class Settings {
  defaultProvider: string;
  defaultModel: string;
  profile: string;
  modelMap: Record<string, ModelRoute>;

  private constructor(data: Partial<typeof DEFAULTS>) {
    this.defaultProvider = data.defaultProvider ?? DEFAULTS.defaultProvider;
    this.defaultModel = data.defaultModel ?? DEFAULTS.defaultModel;
    this.profile = data.profile ?? DEFAULTS.profile;
    this.modelMap = data.modelMap ?? { ...DEFAULTS.modelMap };
  }

  static defaultGlobalDir(): string {
    return path.join(os.homedir(), '.tac');
  }

  static defaultLocalDir(): string {
    return path.join(process.cwd(), '.tac');
  }

  static load(globalDir?: string, localDir?: string): Settings {
    const gDir = globalDir ?? Settings.defaultGlobalDir();
    const lDir = localDir ?? Settings.defaultLocalDir();

    const globalConfig = Settings.readConfigFile(path.join(gDir, 'config.json'));
    const localConfig = Settings.readConfigFile(path.join(lDir, 'config.json'));

    // Merge: defaults < global < local
    const merged = { ...DEFAULTS, ...globalConfig, ...localConfig };
    return new Settings(merged);
  }

  private static readConfigFile(filePath: string): Partial<typeof DEFAULTS> {
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }

  save(dir?: string): void {
    const targetDir = dir ?? Settings.defaultGlobalDir();
    fs.mkdirSync(targetDir, { recursive: true });
    const data = {
      defaultProvider: this.defaultProvider,
      defaultModel: this.defaultModel,
      profile: this.profile,
      modelMap: this.modelMap,
    };
    fs.writeFileSync(path.join(targetDir, 'config.json'), JSON.stringify(data, null, 2));
  }

  get(key: string): any {
    return (this as any)[key];
  }

  set(key: string, value: any): void {
    (this as any)[key] = value;
  }
}
