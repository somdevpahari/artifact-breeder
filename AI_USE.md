# Use of AI in this project

Artifact Breeder was developed with AI assistants. This page says where, as far as the project's records show.

| Work | Date | Assistant |
|---|---|---|
| v0.1 and v0.2: app, tests, documents | November 2026 | Claude (Anthropic) |
| v0.3 to v0.3.4: reliability tools, investigations, documents | November 2026 | ChatGPT (OpenAI) |
| Research increments dev.15 to dev.20 | November to December 2026 | ChatGPT (OpenAI) |
| Research increments dev.21 to dev.23 | December 2026 | ChatGPT (OpenAI) |
| Review of dev.15 to dev.22, increment dev.24, this public repository | December 2026 | Claude (Anthropic) |
| Fix to one browser test (pull request #1) | December 2026 | GitHub Copilot |
| Pilot protocol, runner and analysis program | December 2026 | Claude (Anthropic) |
| Phase 2 literature check, protocol, runner and analysis program | December 2026 | Claude (Anthropic) |
| Phase 2 repeats on a second computer, check of the results, figure and results page | December 2026 | Claude (Anthropic) |
| Dev.25 loaded travel specification, synthetic scoring and verification | December 2026 | ChatGPT (OpenAI) |
| Dev.25 review and R3 confirmation | December 2026 | Claude Opus (Anthropic) |
| Research workflow and checkpoint records | December 2026 | ChatGPT (OpenAI) |
| Dev.26 R1 protocol draft and static grid checker | December 2026 | ChatGPT (OpenAI) |
| Dev.26 R1 methods review and static counterexamples | December 2026 | Claude Opus (Anthropic) |
| Dev.26 R2 draft corrections, verification and review response | December 2026 | ChatGPT (OpenAI) |
| Dev.26 R2 focused review and counterexamples | December 2026 | Claude Opus (Anthropic) |
| Dev.26 R3 proposed clarifications, synthetic checks and review response | December 2026 | ChatGPT (OpenAI) |
| Dev.26 R3 focused confirmation and arithmetic example | December 2026 | Claude Opus (Anthropic) |
| Dev.26 R4 fault scope, methods checks and reply | December 2026 | ChatGPT (OpenAI) |

## Who did what

Somdev Pahari set the goals, scope and constraints, and decided which experiments ran. The assistants wrote most of the code, analysis and text, and ran the earlier simulations. He ran the pilot and Phase 2 on his own computer, and an assistant repeated parts of both as a check.

## How the work is checked

- The physics, genome, evolution and file formats have automated tests.
- Two recorded research simulations are replayed byte for byte (`npm run test:replication`).
- From dev.21 on, the rules for each experiment were written down and checksummed before its simulations ran.
- The dev.24 outcomes were recomputed by a second analysis program that does not use the first one. All 44 agreed.
- Failed and withdrawn results stay in the records, including corrections to earlier claims.

These checks show that the software does what the records say. They do not replace review by people outside the project, which has not happened yet.

## If you contribute

You may use AI tools. Say so in the pull request, name the tool, and take responsibility for what you submit.
