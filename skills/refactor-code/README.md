# Refactor code

Use `refactor-code` to improve existing code without changing what callers observe. Identify the maintenance problem and the behavior that matters. You do not need to prescribe a pattern or a new architecture.

## Example requests

- “Simplify the nested checks in this handler. Keep the order of validation errors.”
- “Remove duplicate rounding logic from checkout and invoicing. Verify both callers.”
- “Extract the parsing step from this function without changing how it handles missing fields.”

## What to expect

The skill looks for the smallest useful change, checks existing behavior, and validates the result. It may recommend leaving the code alone when an extraction would add more indirection than it removes. A refactoring request does not authorize an unrelated bug fix or redesign.

## Related requests

- [Explain code](../explain-code/SKILL.md) walks through the current structure without changing it.
- [Code review](../code-review/SKILL.md) identifies risks and suggests improvements without editing.
- [Clarify](../clarify/SKILL.md) investigates an unexpected result.
- [Architect](../architect/SKILL.md) proposes a new structure when a local change is not enough and you request a design.

See the [refactoring workflow](SKILL.md) for the steps and scope limits.

## Origin (Custom Command Conversion)
This local skill was created by converting a custom slash command from the upstream repository.
- Original command: `.claude/commands/dev/refactor-code.md`
- Upstream repository: [qdhenry/Claude-Command-Suite](https://github.com/qdhenry/Claude-Command-Suite)

## Credits
- Original command author: **Quintin Henry**
- Converted/adapted into local skill format for this repo: `coding-harness`

## License
- Upstream repository README marks license as **MIT**: [qdhenry/Claude-Command-Suite](https://github.com/qdhenry/Claude-Command-Suite)
