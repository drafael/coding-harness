# Brainstorm Skill

## Description
Collaborative design skill used before implementation. It turns ideas into practical designs by clarifying goals, comparing alternatives, and validating a chosen direction step by step. It can also accept a handoff from another active skill when consequential design decisions still need exploration. Use `explain-code` for neutral descriptions of current architecture, `architect` for a requested structural design, and `technical-writing`, when available, to structure an agreed design.

## Usage Examples
- "Let’s brainstorm a caching strategy for our API."
- "Help me design a new notifications module."
- "Explore options for multi-tenant auth in this project."
- "Think through this feature architecture before we implement."

The skill writes an implementation-plan file only when the user requests an artifact and the host supports file editing. Otherwise, it returns an approved plan in the response.

Use `arena` for a comparison or critique that doesn't require an interview. Ask `architect` for an API, types, or module boundaries once the requirements are clear. Use `technical-writing` for a substantial document. These skills are optional. You can brainstorm in a conversation without a repository or additional tools.

## Origin
- Original upstream skill: `plugins/brainstorm/skills/brainstorm/SKILL.md`
- Upstream repository: [umputun/cc-thingz](https://github.com/umputun/cc-thingz)

## Credits
- Original author: **Umputun**
- Local adaptation/usage in this repo: `coding-harness`

## License

The upstream skill is distributed under the MIT License. See `LICENSE` for the retained notice.
