# Ketchup

Summarizes chat progress and every decision or action still waiting on the user.

## Usage

```text
/ketchup
```

In Claude Code, use `/ketchup`; in Pi, use `/skill:ketchup`. In OpenCode, ask “Use the ketchup skill”; `/ketchup` is available only when the skill's `opencode/slash` metadata is enabled.

You can narrow the request: “Catch me up on the export fix since the last review. Is the workaround still needed?” The reply can recommend a next step, but it won't resume the work or change anything.

## Credits

Adapted from [Cursor pstack `ketchup`](https://github.com/cursor/plugins/blob/eb4db2b55b2b7dec3d9282754cddf0a56bf4ff10/pstack/skills/ketchup/SKILL.md) by Lauren Tan. [MIT License](LICENSE).

Other sources of ideas:

- [Theo Browne’s Tstack `catch-up`](https://github.com/t3dotgg/tstack/blob/b4260d887cf22bd26617cdf86847138577d46414/skills/catch-up/SKILL.md) ([current version](https://github.com/t3dotgg/tstack/blob/main/skills/catch-up/SKILL.md)): check whether old work is still needed.
- [Pete Petrash’s `catch-up`](https://github.com/petekp/claude-code-setup/blob/fa49f36ccea7b90a110f0b4a138a6ce88b94c5f0/skills/catch-up/SKILL.md): use the previous briefing as a starting point and explain why a change matters.
- [Danny Harding’s `catch-up`](https://github.com/withoutfanfare/agent-skills/blob/bec6340836cc8929891ad7b1cfdf149b4cd06d5a/skills/workflow/catch-up/SKILL.md): look for reversals and work that never landed.
- [Matt Pocock’s `handoff`](https://github.com/mattpocock/skills/blob/6634aff3416b6cd9cc6ac825ab68349096ff35eb/skills/productivity/handoff/SKILL.md): treat earlier reports as snapshots.
- [Todd Fraser’s `session-recap`](https://github.com/toddfraser/codex-session-recap/blob/bb85cfcb81cc40cc4699d7fa85955908146dcf9e/skills/session-recap/SKILL.md): avoid claims about unseen activity.
- [Tatsuo Fujimoto’s `session-recap`](https://github.com/bsj-fujimoto/agent-skills/blob/4c883288d6dc2dd72c24627730a88795e5b2ed2f/skills/session-recap/SKILL.md): distinguish inserted summaries from user messages.
