# Sharpen

Deepens a task's methods and evidence without broadening its scope, then rewrites the prompt.

## Usage

```text
/sharpen Review this migration plan for correctness, keeping its scope unchanged.
```

In Claude Code, use `/sharpen`; in Pi, use `/skill:sharpen`. In OpenCode, ask “Use the sharpen skill”; `/sharpen` is available only when the skill's `opencode/slash` metadata is enabled.

## When to use Sharpen

Use `sharpen` when the deliverable is a better prompt. Use `in-your-own-words` to check understanding, `brainstorm` to explore undecided goals, `technical-writing` to produce a guide, or `unslop` for a style edit.

A rewrite can describe a future investigation (`clarify`), comparison (`arena`), runtime check (`verify-and-show-evidence`), or test-first change (`tdd`) if the original task warrants it. Describe the work in plain language so the recipient doesn't need these skills. Sharpen doesn't run them or grant permission to start the work.

## Credits

Adapted from [Cursor pstack `sharpen`](https://github.com/cursor/plugins/blob/eb4db2b55b2b7dec3d9282754cddf0a56bf4ff10/pstack/skills/sharpen/SKILL.md) by Lauren Tan. [MIT License](LICENSE).
