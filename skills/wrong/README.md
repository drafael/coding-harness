# Wrong skill

Resets the active approach when the user rejects the assistant’s answer, plan, implementation, or problem-solving direction.

## Example requests

- "Your approach is wrong. Start over."
- "The implementation you suggested still fails. Re-investigate it."
- "Discard the previous answer and try again from the evidence."
- "That explanation does not match the code."

## Boundaries

- Use `wrong` when the assistant’s work or active solution path is rejected.
- Use `clarify` when the system, configuration, or documentation behaves incorrectly and needs explanation.
- Use `brainstorm` when the user wants several new designs or alternatives.
- Use `reflect` after the task when the correction may contain a durable lesson for future skills.

A rejection does not automatically require multiple proposals, formal planning, implementation, or comprehensive tests. The response should be proportional to the failed claim and the user’s request.

## Origins and license

Adapted for `coding-harness` from [Umputun's original wrong skill](https://github.com/umputun/cc-thingz/blob/a744764b2b73b6880c351d60c88a15356a971a78/plugins/workflow/skills/wrong/SKILL.md). See the [MIT notices](LICENSE).

Other sources for the recovery guidance:

- Cursor pstack: [Attack the Premise](https://github.com/cursor/plugins/blob/6e5454d3122958dd6a90e7299668a37cf2440ec3/pstack/skills/principle-attack-the-premise/SKILL.md), [Fix Root Causes](https://github.com/cursor/plugins/blob/6e5454d3122958dd6a90e7299668a37cf2440ec3/pstack/skills/principle-fix-root-causes/SKILL.md), and [Prove It Works](https://github.com/cursor/plugins/blob/6e5454d3122958dd6a90e7299668a37cf2440ec3/pstack/skills/principle-prove-it-works/SKILL.md).
- Superpowers: [Systematic Debugging](https://github.com/obra/superpowers/blob/522986dabe61efd8bee711a6ffe30df679cf6195/skills/systematic-debugging/SKILL.md), [Receiving Code Review](https://github.com/obra/superpowers/blob/522986dabe61efd8bee711a6ffe30df679cf6195/skills/receiving-code-review/SKILL.md), and [Verification Before Completion](https://github.com/obra/superpowers/blob/522986dabe61efd8bee711a6ffe30df679cf6195/skills/verification-before-completion/SKILL.md).
- Matt Pocock's [Diagnosing Bugs](https://github.com/mattpocock/skills/blob/6634aff3416b6cd9cc6ac825ab68349096ff35eb/skills/engineering/diagnosing-bugs/SKILL.md) and Addy Osmani's [Debugging and Error Recovery](https://github.com/addyosmani/agent-skills/blob/6d9652ef3c1d10676d2bd61284e66c86cd3c6b41/skills/debugging-and-error-recovery/SKILL.md).
- Wardrobe's [Course Correct](https://github.com/danmestas/wardrobe/blob/1d5ffdf742f9b576b999a5f8831223f492ea38e5/skills/course-correct/SKILL.md) and [Agent Introspection Debugging](https://github.com/mike-briggs/Claude-Skills/blob/8321021c54d670126ce3b2969d5deb880b4b0c2a/.agents/skills/agent-introspection-debugging/SKILL.md) from the Mike Briggs collection.
