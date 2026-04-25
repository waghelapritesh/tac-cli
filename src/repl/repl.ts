import type { AIRouter } from '../providers/router.js';
import type { Settings } from '../config/settings.js';
import type { AuthManager } from '../config/auth.js';

// Stub - implemented in Task 11
export class TacRepl {
  constructor(
    private router: AIRouter,
    private settings: Settings,
    private auth: AuthManager,
  ) {}

  async start(): Promise<void> {
    console.log('REPL - coming soon');
  }
}
