# Test-driven development

Use TDD for a test-first bug fix or a new feature. For example: “Use TDD to warn users when access expires in less than 48 hours. Start with a user who has one day left.”

## Usage

For example: “Use TDD to fix this parser bug: a quoted comma must stay inside its field.”

To invoke the skill directly, start your request with:

- Claude Code or GitHub Copilot CLI: `/tdd`
- OpenCode v2: `@tdd`
- Codex CLI: `$tdd`
- Pi: `/skill:tdd`

The reply identifies the check and what happened before and after the change. If the fix already exists, ask for a comparison with the affected version. That can show whether the test catches the bug, but not whether the test came first.

For tests alone, use `write-tests`. For coverage gaps, use `test-coverage`. To investigate an unexpected result without changing code, use `clarify`.

## Credits

Adapted from [Cursor pstack `tdd`](https://github.com/cursor/plugins/blob/eb4db2b55b2b7dec3d9282754cddf0a56bf4ff10/pstack/skills/tdd/SKILL.md) by Lauren Tan. [MIT License](LICENSE).

[Matt Pocock’s TDD skill](https://github.com/mattpocock/skills/blob/6634aff3416b6cd9cc6ac825ab68349096ff35eb/skills/engineering/tdd/SKILL.md) informed the guidance on independent expectations, realistic test doubles, and one behavior per cycle.
