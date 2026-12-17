# Coding Harness
Reusable agent skills and workflows for everyday development.

## Prerequisites

Check which [CLI tools](docs/essential-cli-tools.md) your project needs and how your coding agent [connects to a model](docs/prerequisites.md#model-access).

### Agentic terminal multiplexers (optional)

You can run a coding agent in your usual terminal. To manage several sessions and see which agents need your input, try one of these multiplexers:

- [Herdr](https://herdr.dev) organizes agents by project and task. The desktop app and [Herdr TUI](https://herdr.dev/tui/) manage separate sessions. See the [Herdr workstation guide](https://github.com/drafael/dotfiles/blob/master/share/HERDR.md) for configuration and keybindings.
- [Rex](https://www.superlogical.com/rex) lets you reconnect to local or remote sessions from another device. With the Rex CLI installed, your agent can use the [`rex` skill](skills/rex/SKILL.md) to open panes, run commands, and capture output.

## Installation

### Recommended terminal coding agents
- [Claude Code](https://code.claude.com/docs/en/quickstart#step-1%3A-install-claude-code) - Anthropic’s terminal-native coding agent.
  - [revdiff plugin](https://github.com/umputun/revdiff?tab=readme-ov-file#claude-code-plugin) - Interactive diff review and annotation workflow.
  - [Codex plugin for Claude Code](https://github.com/openai/codex-plugin-cc#codex-plugin-for-claude-code) - Adds OpenAI Codex integration to Claude Code.
- [Pi Coding Agent](https://pi.dev) - Extensible terminal coding agent with packages, tools, skills, and TUI support.
  - [revdiff package](https://github.com/umputun/revdiff?tab=readme-ov-file#pi-package) - Interactive code review and diff navigation.
  - [pi-subagents package](https://github.com/nicobailon/pi-subagents) - Delegates work to focused subagents and chains.
  - [pi-web-access package](https://github.com/nicobailon/pi-web-access) - Adds web search, content fetching, and library research tools.
  - [pi-intercom package](https://github.com/nicobailon/pi-intercom) - Lets multiple Pi sessions communicate locally.
  - [pi-voice-stt package](https://github.com/cgarrot/pi-voice-stt) - Adds multi-provider voice dictation and audio file transcription.

### Also worth trying
- [Codex CLI](https://developers.openai.com/codex/quickstart?setup=cli) with [revdiff plugin](https://github.com/umputun/revdiff?tab=readme-ov-file#codex-plugin) or [Codex app](https://developers.openai.com/codex/quickstart?setup=app)
- [OpenCode](https://opencode.ai/docs/#install)
- [GitHub Copilot CLI](https://github.com/github/copilot-cli?tab=readme-ov-file#installation)

## [Skills](https://agentskills.io/)

To use `coding-harness/skills` in your projects, copy or symlink the `skills` folder to:

- For [Claude Code](https://code.claude.com/docs/en/skills#extend-claude-with-skills):
  - `project-folder/.claude/skills` or `~/.claude/skills`
- For [Pi Coding Agent](https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent#skills), [OpenCode](https://opencode.ai/docs/skills#place-files), [Codex](https://developers.openai.com/codex/skills#where-to-save-skills), [Copilot](https://docs.github.com/en/copilot/concepts/agents/about-agent-skills):
  - `project-folder/.agents/skills` or `~/.agents/skills`

## Usage and workflow

Ask your coding agent in natural language or use the skill command syntax supported by your host. The examples below use portable prompts; direct skill invocations use `/<skill-name>` explicitly.

### Check understanding and sharpen a task

These skills are manual-only. Claude Code uses `/<name>`; Pi uses `/skill:<name>`. In OpenCode, ask to use the skill by name; slash commands require the skill's `opencode/slash` metadata to be enabled.

- [`in-your-own-words`](skills/in-your-own-words): restate your goals and the problem to check understanding, without solving it.
- [`sharpen`](skills/sharpen): deepen a task's methods and evidence without broadening its scope, then rewrite the prompt.
- [`ketchup`](skills/ketchup): catch up on chat progress and every decision still waiting on you, without starting more work.

```text
/sharpen Review this migration plan for correctness, keeping its scope unchanged.
```

### Implement a user story

Activate the [`brainstorm`](skills/brainstorm) skill:
```text
let's brainstorm this user story: """User story description"""
```

If brainstorming produced an implementation plan, use the project-appropriate coding skill, such as [`java-coder`](skills/java-coder) or [`typescript-coder`](skills/typescript-coder):
```text
implement the plan YYYY-MM-DD-user-story-implementation-plan.md
  using the applicable project coding skill and provide human-verifiable evidence
```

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

### Blast-radius analysis

The [`blast-radius`](skills/blast-radius) skill is manual-only. Invoke it with a bounded local comparison:

```text
/blast-radius Analyze HEAD~1..HEAD.
```

It traces credible effects beyond the obvious diff and seeks executable proof for decision-critical safety assumptions.

### Session reflection

The [`reflect`](skills/reflect) skill is manual-only. Invoke it after a substantial session:

```text
/reflect Review this session and propose evidence-backed improvements.
```

It proposes evidence-backed improvements to existing skills and waits for individual approval before editing.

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

Activate the [`write-tests`](skills/write-tests) and [`test-coverage`](skills/test-coverage) skills:
```text
write tests for new and modified code
```
```text
add test and branch coverage for UserController
```

### Fix a bug

Activate the [`debug-error`](skills/debug-error) and/or [`clarify`](skills/clarify) skills:
```text
debug this error: """stack trace or errors in logs"""
```
```text
clarify why the response status is 500 instead of 201
```

For an explicit test-first bug fix, invoke [`tdd`](skills/tdd):

```text
/tdd Fix the parser bug and demonstrate a regression test failing before the fix and passing afterward.
```

It uses a focused existing test boundary, avoids broad harness setup, and reports missing execution evidence rather than claiming an unobserved result.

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
