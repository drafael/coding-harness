# TypeScript Coder Skill

A global Agent Skill for modern TypeScript repositories. It is designed especially for developers who are not yet familiar with TypeScript, Node.js, Bun, package managers, module systems, linters, formatters, and current testing/build tooling.

## Scope

The skill activates for TypeScript and mixed TypeScript projects and applies to planning, implementation, debugging, refactoring, review, testing, dependencies, builds, CI, security, and documentation.

Supported profiles:

- Node.js and Bun applications
- Existing Deno projects using their own tooling
- Backend: Express, Fastify, NestJS, Hono, and framework-neutral services
- Frontend: React/Next.js, Vue/Nuxt, Angular, Svelte/SvelteKit
- CLI and TUI applications
- Desktop: Electron, Electrobun, Tauri 2
- AWS CDK v2 TypeScript infrastructure
- Libraries, workspaces, and monorepos

## Design principles

1. Preserve repository choices. For [code style](references/code-style.md), use Google style only where the project has no applicable rule or consistent convention.
2. Require real type checking; transpilation is not type checking.
3. Validate runtime data at trust boundaries.
4. Use one package manager and lockfile per package graph, and one formatter per file set.
5. Avoid unsolicited tooling, module-system, or framework migrations.
6. Use progressive disclosure: the core rules stay compact and task-specific details live under `references/`.
7. Explain consequential tooling operations for developers new to the ecosystem.

## Greenfield recommendation

The default starting point is a supported Node.js LTS release, ESM, strict TypeScript, npm for a simple package or pnpm for a workspace, ESLint flat config with `typescript-eslint`, Prettier, and an application-appropriate test runner. Bun-native projects use Bun deliberately rather than treating it as an invisible Node replacement.

These defaults do not override established repository choices.

## Activation examples

The skill should activate for requests such as:

- “Implement this NestJS service and add tests.”
- “Review the TypeScript workspace dependency upgrade.”
- “Fix this React component and its Playwright test.”
- “Add a command to this Bun CLI.”
- “Secure this Electron preload and IPC handler.”
- “Review these AWS CDK stacks before deployment.”

It should not activate automatically for a JavaScript-only project with no maintained TypeScript evidence.

## Limitations

- The Deno guidance covers maintaining existing projects, not choosing Deno for a new application.
- React Native, specialized edge runtimes, and dual ESM/CommonJS library publication are not covered deeply in v1.
- Framework and tool defaults change quickly; installed-version documentation still governs migrations and version-specific APIs.
- Organization-specific architecture, compliance, deployment, and release policy takes precedence.

## Installation and activation

Install the whole `typescript-coder` directory in a skill location your host supports, such as `~/.agents/skills/` for Pi or `~/.claude/skills/` for Claude Code. Keep `references/` beside `SKILL.md`.

The standards apply to every task in a TypeScript or mixed TypeScript project. Discovery alone doesn't guarantee the agent loads them. Invoke `typescript-coder` before work starts or add a rule to the project instructions your host reads: “Load `typescript-coder` before inspecting or changing this TypeScript project.”

The optional Pi extension `~/.pi/agent/extensions/auto-typescript-coder.ts` detects TypeScript projects and supplies the skill at the start of an agent run. It looks for `tsconfig*.json`, a declared TypeScript dependency, or maintained TypeScript sources. Declaration files alone don't qualify. In Pi, use `/reload` after changing the extension or start a new session.

## Maintenance

The skill avoids fixed “latest” versions in mandatory rules. Runtime and tool versions change quickly, so consult the official links in each reference when changing configuration or performing a major upgrade. Representative open-source project conventions are evidence, not universal standards.

## Research basis

The guidance prioritizes official documentation from TypeScript, Node.js, Bun, Deno, ESLint, typescript-eslint, Biome, Prettier, framework maintainers, Electron, Tauri, Electrobun, and AWS CDK. Popular projects such as TypeScript, Vite, Zod, and typescript-eslint demonstrate that mature repositories legitimately make different tooling choices; therefore detection and preservation come before defaults.
