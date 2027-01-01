# Coding Harness
Reusable agent skills and workflows for everyday development.

## Prerequisites

Install the [CLI tools](docs/essential-cli-tools.md) your project needs. Follow your agent’s setup instructions to sign in, configure an API key, or connect to a supported local model.

### Recommended agentic terminal multiplexers

Use Herdr or Rex to manage multiple coding sessions and see which agents need your input.

- [Herdr](https://herdr.dev) organizes agents by project and task. The desktop app and [Herdr TUI](https://herdr.dev/tui/) manage separate sessions. See the [Herdr workstation guide](https://github.com/drafael/dotfiles/blob/master/share/HERDR.md) for configuration and keybindings.
- [Rex](https://www.superlogical.com/rex) lets you reconnect to local or remote sessions from another device. With the Rex CLI installed, your agent can use the [`rex` skill](skills/rex/SKILL.md) to open panes, run commands, and capture output.

## Installation

### Recommended terminal coding agents
- [Claude Code](https://code.claude.com/docs/en/quickstart#step-1-install-claude-code) - Anthropic’s terminal-native coding agent.
  - [revdiff plugin](https://github.com/umputun/revdiff?tab=readme-ov-file#claude-code-plugin) - Interactive diff review and annotation workflow.
  - [Codex plugin for Claude Code](https://github.com/openai/codex-plugin-cc#codex-plugin-for-claude-code) - Adds OpenAI Codex integration to Claude Code.
- [Pi Coding Agent](https://pi.dev) - Extensible terminal coding agent with packages, tools, skills, and TUI support.
  - [revdiff package](https://github.com/umputun/revdiff?tab=readme-ov-file#pi-package) - Interactive code review and diff navigation.
  - [pi-subagents package](https://github.com/nicobailon/pi-subagents) - Delegates work to focused subagents and chains.
  - [pi-web-access package](https://github.com/nicobailon/pi-web-access) - Adds web search, content fetching, and library research tools.
  - [pi-intercom package](https://github.com/nicobailon/pi-intercom) - Lets multiple Pi sessions communicate locally.
  - [pi-voice-stt package](https://github.com/cgarrot/pi-voice-stt) - Adds multi-provider voice dictation and audio file transcription.

### Also worth trying
- [Codex CLI](https://learn.chatgpt.com/docs/codex/cli#getting-started) with the [revdiff plugin](https://github.com/umputun/revdiff?tab=readme-ov-file#codex-plugin), or Codex in the [ChatGPT desktop app](https://learn.chatgpt.com/docs/app)
- [OpenCode](https://opencode.ai/docs/#cli)
- [GitHub Copilot CLI](https://github.com/github/copilot-cli?tab=readme-ov-file#installation)

## [Skills](https://agentskills.io/)

Copy or symlink the `skills` directory to a project or user location below. If the destination already exists, add individual skill directories instead of replacing it.

- For [Claude Code](https://code.claude.com/docs/en/skills#where-skills-live):
  - `project-folder/.claude/skills` or `~/.claude/skills`
- For [Pi](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/skills.md#add-it-to-pi), [OpenCode](https://opencode.ai/docs/skills/#discovery), [Codex](https://learn.chatgpt.com/docs/build-skills#where-to-save-skills), and [GitHub Copilot](https://docs.github.com/en/copilot/concepts/customizations/agent-skills):
  - `project-folder/.agents/skills` or `~/.agents/skills`

## Usage and workflow

Describe the task in plain language unless the skill requires explicit invocation. For local skills, the examples use `/<name>` (Claude Code and GitHub Copilot CLI). Use `@<name>` in OpenCode v2, `$<name>` in Codex CLI, or `/skill:<name>` in Pi.

### Check understanding and sharpen a task

- Invoke [`in-your-own-words`](skills/in-your-own-words) explicitly to restate your goals and the problem without solving it.
- Ask for a prompt rewrite in plain language or invoke [`sharpen`](skills/sharpen) directly. It preserves the scope without executing the task.
- Invoke [`catch-up`](skills/catch-up) explicitly to summarize the conversation and flag decisions or actions waiting on you.

```text
/sharpen Review this migration plan for correctness, keeping its scope unchanged.
```

### Implement a user story

Use [`brainstorm`](skills/brainstorm) to explore an idea or ask for a challenge interview:
```text
Grill me on this user story: customers can cancel orders before delivery.
```

Keep plans out of version control by default. When ready, use the appropriate coding skill, such as [`java-coder`](skills/java-coder) or [`typescript-coder`](skills/typescript-coder):
```text
Implement the agreed plan and provide human-verifiable evidence.
Then suggest any needed ADRs or documentation updates.
```

Invoke [`next-shift`](skills/next-shift) explicitly to agree on a bounded assignment up front, then review the local change or draft pull request before deciding whether to accept it.

### Architecture design

Use [`architect`](skills/architect) to request a structural design once the behavior and important constraints are understood. Ask in natural language or invoke the skill directly.

```text
Design the public API and module boundaries for the approved import pipeline.
```

A design request does not authorize implementation. Ask for both explicitly or approve implementation after reviewing the design. For an explanation of the current architecture, use [`explain-code`](skills/explain-code).

### Candidate arena

Use [`arena`](skills/arena) when comparing credible approaches could change a decision. Ask directly, or let a compatible agent or calling skill select it. A routine edit or an already settled choice needs no comparison.

```text
Compare a local fix with reusing the existing parser. Preserve the accepted input format.
```

Arena can also challenge a proposal or synthesize competing versions of one deliverable. It does not grant permission to delegate, change files, or implement a recommendation.

### Code review

Activate the [`code-review`](skills/code-review) skill:
```text
code review uncommitted changes
```

Use [`quarantine`](skills/quarantine) if you’re unsure whether to trust a download, project or setup request. Say what you’ve already opened, run or approved.

> A recruiter sent me a coding test and a patched video app. I haven’t opened either. How can I verify the invitation without installing anything?

See [example prompts](skills/quarantine/README.md#example-prompts) for interview scams, suspicious dependencies and what to do after possible exposure. You can request an [offline findings report](skills/quarantine/README.md#optional-findings-report) with mitigation steps and advisory links.

### Blast-radius analysis

Ask [`blast-radius`](skills/blast-radius) what a specific local change could break, or invoke it directly:

```text
What could HEAD~1..HEAD break for existing callers?
```

For example, if an event field changed, it checks which consumers rely on the old name and whether they can read the new payload.

### Session reflection

Invoke [`reflect`](skills/reflect) manually when you want to identify lessons from the current session:

```text
/reflect Review this session and propose evidence-backed improvements.
```

It proposes durable improvements to existing skills and waits for approval before editing. It can also recommend leaving the guidance unchanged.

### Learn a codebase

Ask for a lesson in natural language or invoke [`teach`](skills/teach) directly. For example:

```text
Teach me how request retries work in this service, one concept at a time.
```

Choose the skill by the question you want answered:

| Request | Skill |
|---|---|
| “Where does the client decide to retry?” | [explain-code](skills/explain-code) traces the current path. |
| “I set two retries. Why did the client send three requests?” | [clarify](skills/clarify) checks the expectation against the actual behavior. |
| “Why did we choose two retries originally?” | [clarify](skills/clarify) looks for records of the decision. |
| “Teach me to predict how many requests the client sends.” | [teach](skills/teach) builds understanding through examples. |

A detailed walkthrough is still an explanation. During a lesson, follow-up questions build on the same example. None of these requests authorizes a code change.

### Write tests

Use [`write-tests`](skills/write-tests) to add tests and [`test-coverage`](skills/test-coverage) to find gaps:
```text
Write tests for the new and modified code.
```
```text
Which branches in UserController lack test coverage?
```

### Fix a bug

Use [`debug-error`](skills/debug-error) to troubleshoot an error or [`clarify`](skills/clarify) to investigate an unexpected result:
```text
Debug this error: <stack trace or log excerpt>
```
```text
Why did the endpoint return HTTP 500 instead of 201?
```

Ask for a test-first fix in plain language, or invoke [`tdd`](skills/tdd) directly:

```text
/tdd Fix the parser bug and demonstrate a regression test failing before the fix and passing afterward.
```

It uses the existing test setup and reports any result it could not verify.

### Refactoring

Use [`refactor-code`](skills/refactor-code) to simplify existing code while preserving its behavior. State what must stay the same:

```text
Simplify the login handler's nested conditions. Preserve the order of validation errors and check the existing tests before and after.
```

For recommendations without edits, ask for a [code review](skills/code-review).

### Technical writing

Use the [`technical-writing`](skills/technical-writing) skill for substantial technical documents and design artifacts:

```text
review this deployment runbook for incorrect assumptions, missing prerequisites, and unsafe recovery steps
```

Use [`unslop`](skills/unslop) alone for small style-only edits.

### Documenting

Use [`diagram-design`](skills/diagram-design) for editorial standalone HTML/SVG diagrams, branded styling, or redraws of Mermaid and draw.io sources.

```text
Use the diagram-design skill to create an editorial architecture diagram of this service as standalone HTML.
```
