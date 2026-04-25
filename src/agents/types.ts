export interface AgentTask {
  id: string;
  description: string;
  files: {
    create?: string[];
    modify?: string[];
    test?: string[];
  };
  dependencies: string[];  // task IDs this depends on
  status: 'pending' | 'running' | 'done' | 'failed';
  output?: string;
  error?: string;
}

export interface Wave {
  number: number;
  tasks: AgentTask[];
  status: 'pending' | 'running' | 'done' | 'failed';
}

export interface ExecutionPlan {
  featureId: string;
  waves: Wave[];
  totalTasks: number;
}

export interface AgentContext {
  workDir: string;
  featureId: string;
  spec: string;
  stackProfile: string;
  learnings: string[];
}
