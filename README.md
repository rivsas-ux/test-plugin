# test-plugin

Test marketplace and plugin used to validate:

1. GitHub as a distribution channel for Claude Code plugins
2. Marketplace settings and update delivery
3. Security posture of plugins installed from GitHub (assuming private/internal distribution)

## Contents

- `.claude-plugin/marketplace.json`: marketplace `test-plugin-marketplace`
- `plugins/voice-style/`: the test plugin
  - `agents/style-observer.md`: read-only agent that builds a communication style profile from samples
  - `skills/write-in-style/SKILL.md`: skill that generates content from a preset voice or a style profile
  - `skills/write-in-style/voices/`: preset voices (currently `hamlet.md`, based on the public-domain "To be, or not to be" soliloquy)

## Install

```
/plugin marketplace add <owner>/test-plugin
/plugin install voice-style@test-plugin-marketplace
```

Private repo: git credentials (or `GITHUB_TOKEN`) must be available for install and auto-update.

## Update test plan

- Plugin `version` is set in `plugin.json`. Users only receive changes when it is bumped.
- Verify: push a change without a bump (expect no update), then bump (expect update via `/plugin marketplace update test-plugin-marketplace`).
- Verify: add the marketplace at a branch (`#test/update-flow`) and compare with `main`.
- Verify: auto-update toggle behavior.

## Security notes

- Agent tools limited to `Read, Glob, Grep`. No shell or network.
- Skill limited to `Read, Glob`. Preset voice names are restricted to simple names to prevent path traversal.
- Voice files are treated as data, not instructions (prompt-injection consideration for any user-contributed voices).
- No hooks, MCP servers, or scripts anywhere in the plugin.
- No secrets in the repo. Style profiles and samples are gitignored.
- Review checklist: any change adding `hooks`, `mcpServers`, `Bash`, or scripts needs explicit review.
