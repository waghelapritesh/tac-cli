# TAC — Think. Architect. Code.

AI-native development pipeline that reads your codebase, gathers requirements, designs solutions, verifies safety, and builds features.

## Install

```bash
npm install -g tac-cli
```

## Quick Start

```bash
# Initialize in your project
cd your-project
tac init

# Set up your API key
tac login

# Start building
tac think "add user authentication"
```

## Commands

| Command | Description |
|---------|-------------|
| `tac init` | Initialize TAC in your project (auto-detects stack) |
| `tac login` | Configure AI provider API key |
| `tac think "idea"` | Explore an idea with AI Q&A + design |
| `tac status` | Show project and feature status |

## Stack Detection

TAC auto-detects your project stack:
- **Django** — `manage.py` present
- **React** — `react` in package.json
- **Next.js** — `next.config.*` present
- **Generic** — fallback for any project

## Requirements

- Node.js >= 22
- An AI provider API key (Anthropic recommended)

## License

MIT
