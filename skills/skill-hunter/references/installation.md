# Installation Guide (Agent-Agnostic)

Use this reference only **after** the user confirms the stack. Confirm the target host and scope. Check [installation paths](agent-skills.md#installation-paths) for shared directories, links, and existing copies first. If the proposed method would expose the skill to other agents beyond the approved scope, explain that effect and ask before proceeding.

## Preferred (source-aware, multi-agent)
Use the Skills CLI only when the skill is known to be supported by it (e.g., discovered via `npx skills find` or listed on skills.sh). Do **not** default to Skills CLI for arbitrary repos.

Example for a confirmed Claude Code project installation. Replace the source, skill name, and agent ID with the approved values:

```bash
npx skills add owner/repo --skill skill-name -a claude-code
```

- Pass the intended agent explicitly. Don't rely on auto-detection. `--all` selects every skill and agent without prompting.
- Project scope is the default. Use `--global` only for an approved user-wide installation.
- If a skill wasn't found through `npx skills find`, verify it with `npx skills add <repo> --list` before using this installer.

## Skills CLI essentials (skills.sh)
Use these only for skills discoverable via Skills CLI (skills.sh).

Source formats:
```bash
# GitHub shorthand (owner/repo)
npx skills add vercel-labs/agent-skills

# Full GitHub URL
npx skills add https://github.com/vercel-labs/agent-skills

# Direct path to a skill in a repo
npx skills add https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines

# GitLab URL (including subgroups)
npx skills add https://gitlab.com/org/repo
npx skills add https://gitlab.com/org/subgroup/repo

# Any git URL (including custom Git hosts)
npx skills add git@github.com:vercel-labs/agent-skills.git

# Local path
npx skills add ./my-local-skills
```

Key options (verify in `npx skills --help` if unsure):
- `-g, --global` install to user directory instead of project
- `-a, --agent <agents...>` target specific agents
- `-s, --skill <skills...>` install specific skills (use `'*'` for all skills)
- `-l, --list` list available skills without installing
- `-y, --yes` skip confirmation prompts
- `--all` install all skills to all agents without prompts
- `--copy` copy instead of linking into agent directories

> **Note:** `npx add-skill` is deprecated. Use `npx skills` for all operations.

```bash
# Search
npx skills find typescript

# List skills in a repo
npx skills add owner/repo --list

# Examples for a specific target. Use only the approved scope and skills.
npx skills add owner/repo --skill skill-a --skill skill-b -a codex
npx skills add owner/repo --skill skill-a -g -a codex

# Check for updates / update
npx skills check
npx skills update

# Initialize a new skill
npx skills init my-skill

# Remove skills
npx skills remove web-design-guidelines
```

Installation methods (interactive):
- **Symlink** (recommended): single source of truth, easier updates
- **Copy**: use when symlinks are not supported

## Context7-sourced skills
If a skill came from Context7, follow Context7’s install guidance or CLI output. Do not use `npx skills add` unless the skill is also listed by Skills CLI.

Context7 CLI basics (from official docs):
```bash
# Install the CLI (optional) or run via npx
npm install -g ctx7
npx ctx7 skills search pdf

# Suggest skills based on project dependencies (scans package.json, requirements.txt, pyproject.toml)
ctx7 skills suggest
ctx7 skills suggest --claude

# Install skills from a project
ctx7 skills install /anthropics/skills
ctx7 skills install /anthropics/skills pdf
ctx7 skills install /anthropics/skills pdf commit

# Target a specific client (--claude, --cursor, --codex, --opencode, --amp, --antigravity)
ctx7 skills install /anthropics/skills pdf --cursor
ctx7 skills install /anthropics/skills pdf --claude

# Install globally (home directory)
ctx7 skills install /anthropics/skills pdf --global

# List installed skills
ctx7 skills list
ctx7 skills list --claude
ctx7 skills list --cursor
ctx7 skills list --global

# Show info / remove
ctx7 skills info /anthropics/skills
ctx7 skills remove pdf
ctx7 skills remove pdf --claude
ctx7 skills remove pdf --global
```

Context7 scope note:
- Use an explicit client option where supported. Don't let auto-detection install to unapproved clients.
- If the target agent is unsupported, use a verified alternative or stop.

## Codex CLI

For [Codex](https://developers.openai.com/codex/skills/), prefer `.agents/skills/<skill-name>/` in the project or `~/.agents/skills/<skill-name>/` for the user. Some versions also discover `.codex/skills/`. Don't duplicate an existing installation.

For a manual project install, copy the verified skill directory into the approved skills directory. Keep `agents/openai.yaml` and other bundled files with `SKILL.md`. If using `$skill-installer`, verify its destination first. A user-wide installation is not a substitute for a project installation.

Check `/skills` for the intended copy. If the running client hasn't picked up the change, follow its reload or restart instructions.

## Claude Code (CLI)

Use `.claude/skills/<skill-name>/` for a project or `~/.claude/skills/<skill-name>/` for the user. For a repository with multiple skills, copy only the approved skill folder and its required resources. Don't clone the whole repository into a single skill directory.

## Claude (Web/Desktop)
Package the skill folder as a ZIP and upload via **Settings > Capabilities**.

## Other Clients
Ask for the official project-level skills path or CLI. If no official guidance exists, present a best-effort option and mark it unverified.

## Fallback (only if verified)
If install methods are unclear, **do not** hand-write or reconstruct a skill. Ask for an authoritative source (official repo, ZIP, or Skills CLI listing) and only install from that source.

For manual copies, check the [installation paths](agent-skills.md#installation-paths) and any shared dependencies.
