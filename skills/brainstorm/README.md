# Brainstorm

Use `brainstorm` to decide what should change through a conversation. Start with an idea or bring a proposal you want challenged. You don't need to choose a mode.

## Examples

- **Explore:** “Let's brainstorm how customers should resume a failed import.”
- **Challenge:** “Grill me on my plan to split the billing service. Start with the riskiest assumption.”

Ask in plain language on hosts that support automatic selection, or select `brainstorm` explicitly. An ordinary code review, debugging request, or walkthrough doesn't start an interview.

The skill writes an implementation-plan file only when the user requests an artifact and the host supports file editing. Otherwise, it returns an approved plan in the response.

Once the behavior and constraints are clear, ask for the API, types, or module boundaries in plain language or invoke `architect` directly. This optional step builds on approved decisions.

## Origin and licenses

Adapted from [Umputun's brainstorm skill](https://github.com/umputun/cc-thingz/blob/a744764b2b73b6880c351d60c88a15356a971a78/plugins/brainstorm/skills/brainstorm/SKILL.md) in [cc-thingz](https://github.com/umputun/cc-thingz). See the [original MIT notice](LICENSE).

Matt Pocock's [grill-me](https://github.com/mattpocock/skills/blob/6634aff3416b6cd9cc6ac825ab68349096ff35eb/skills/productivity/grill-me/SKILL.md), [grilling](https://github.com/mattpocock/skills/blob/6634aff3416b6cd9cc6ac825ab68349096ff35eb/skills/productivity/grilling/SKILL.md), [grill-with-docs](https://github.com/mattpocock/skills/blob/6634aff3416b6cd9cc6ac825ab68349096ff35eb/skills/engineering/grill-with-docs/SKILL.md), [domain-modeling](https://github.com/mattpocock/skills/blob/6634aff3416b6cd9cc6ac825ab68349096ff35eb/skills/engineering/domain-modeling/SKILL.md), and [prototype](https://github.com/mattpocock/skills/blob/6634aff3416b6cd9cc6ac825ab68349096ff35eb/skills/engineering/prototype/SKILL.md) informed the interview and design guidance. See his [MIT notice](LICENSE-Matt-Pocock).

This adaptation for `coding-harness` doesn't require those skills or a host-specific skill tool.
