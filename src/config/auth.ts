import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';

interface EncryptedEntry {
  encrypted: string;
  iv: string;
  tag: string;
}

interface AuthStore {
  [provider: string]: EncryptedEntry;
}

export class AuthManager {
  private dir: string;
  private filePath: string;
  private encryptionKey: Buffer;

  constructor(dir?: string) {
    this.dir = dir ?? path.join(os.homedir(), '.tac');
    this.filePath = path.join(this.dir, 'auth.json');
    this.encryptionKey = this.deriveKey();
  }

  private deriveKey(): Buffer {
    // Derive a stable key from machine-specific data
    const machineId = this.getMachineId();
    return crypto.pbkdf2Sync(machineId, 'tac-cli-salt-v6', 100000, 32, 'sha256');
  }

  private getMachineId(): string {
    // Use hostname + username as a machine-specific identifier
    return `${os.hostname()}-${os.userInfo().username}-tac-v6`;
  }

  private encrypt(plaintext: string): EncryptedEntry {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const tag = cipher.getAuthTag();
    return {
      encrypted,
      iv: iv.toString('hex'),
      tag: tag.toString('hex'),
    };
  }

  private decrypt(entry: EncryptedEntry): string {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey,
      Buffer.from(entry.iv, 'hex')
    );
    decipher.setAuthTag(Buffer.from(entry.tag, 'hex'));
    let decrypted = decipher.update(entry.encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  private loadStore(): AuthStore {
    try {
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }

  private saveStore(store: AuthStore): void {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(store, null, 2));
  }

  getKey(provider: string): string | null {
    const store = this.loadStore();
    const entry = store[provider];
    if (!entry) return null;
    try {
      return this.decrypt(entry);
    } catch {
      return null;
    }
  }

  setKey(provider: string, key: string): void {
    const store = this.loadStore();
    store[provider] = this.encrypt(key);
    this.saveStore(store);
  }

  hasKey(provider: string): boolean {
    const store = this.loadStore();
    return provider in store;
  }

  listProviders(): string[] {
    const store = this.loadStore();
    return Object.keys(store);
  }
}
