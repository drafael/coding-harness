# Sharpen

Rewrite a task so the recipient knows what to do and how to judge the result, without expanding the scope. See [before-and-after examples](references/worked-examples.md).

## Usage

```text
/sharpen Review this migration plan for correctness, keeping its scope unchanged.
```

- Claude Code: `/sharpen`
- Pi: `/skill:sharpen`
- OpenCode: “Use the sharpen skill.”

Provide the prompt or identify it in the conversation. Keep any limits you care about in the request, such as “review only” or “use the supplied data.” Sharpen rewrites the task without carrying it out.

## When to use Sharpen

Use `sharpen` when the deliverable is a better prompt. Use `in-your-own-words` to check understanding, `brainstorm` to explore undecided goals, `technical-writing` to produce a guide, or `unslop` for a style edit.

A rewrite can describe a future investigation (`clarify`), comparison (`arena`), runtime check (`verify-and-show-evidence`), or test-first change (`tdd`) if the original task warrants it. Describe the work in plain language so the recipient doesn't need these skills. Sharpen doesn't run them or grant permission to start the work.

## Credits

Adapted from [Cursor pstack `sharpen`](https://github.com/cursor/plugins/blob/eb4db2b55b2b7dec3d9282754cddf0a56bf4ff10/pstack/skills/sharpen/SKILL.md) by Lauren Tan. [MIT License](LICENSE).

The [later pstack revision](https://github.com/cursor/plugins/blob/bf0c7cd80abdbf7fe47b634978a7d1b4071f71a7/pstack/skills/sharpen/SKILL.md) distinguishes questions an experiment can answer from preferences the user decides. [OpenAI’s prompt generation guide](https://developers.openai.com/api/docs/guides/prompt-generation) discusses minimal changes and preserving user content.
