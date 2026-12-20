# Brainstorm Skill

## Description
Collaborative design skill used before implementation. It turns ideas into practical designs by clarifying goals, comparing alternatives, and validating a chosen direction step by step. It can also accept a handoff from another active skill when consequential design decisions still need exploration. Use `explain-code` for neutral descriptions of current architecture, `architect` for a requested structural design, and `technical-writing`, when available, to structure an agreed design.

## Usage Examples
- "Let’s brainstorm a caching strategy for our API."
- "Help me design a new notifications module."
- "Explore options for multi-tenant auth in this project."
- "Think through this feature architecture before we implement."

Ask for a plan if you want one. It stays in the conversation unless you request a file. The fallback filename is `YYYY-MM-DD-<topic>.md`. Saved plans stay out of version control by default.

Approving a design doesn't authorize implementation. After implementation, check whether the change needs an architecture decision record or documentation updates. Once any needed work is complete, the agent suggests deleting the generated plan file, if any. It waits for your approval before deleting it.

Once the behavior and constraints are clear, ask for the API, types, or module boundaries in plain language or invoke `architect` directly. This optional step builds on approved decisions.

## Origin
- Original upstream skill: `plugins/brainstorm/skills/brainstorm/SKILL.md`
- Upstream repository: [umputun/cc-thingz](https://github.com/umputun/cc-thingz)

## Credits
- Original author: **Umputun**
- Local adaptation/usage in this repo: `coding-harness`

## License

The upstream skill is distributed under the MIT License. See `LICENSE` for the retained notice.
