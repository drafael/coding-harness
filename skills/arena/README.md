# Arena

Use Arena to choose between plausible approaches, check a proposal for weaknesses, or compare complete versions of one deliverable. It recommends the best option supported by the available evidence. It does not promise a global optimum.

## How to use it

[Install the skills](../../README.md#skills) in a location your agent reads. Ask in natural language, for example:

> We can keep the existing parser with a small fix or switch to the standard library. Which option preserves our compatibility guarantees with less maintenance?

Agents that support automatic selection can use Arena when the choice matters. Selection depends on the host, its configuration, and the request. To ask explicitly, use the host's skill syntax:

| Host | Example |
|---|---|
| [Pi](https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent#skills) | `/skill:arena Challenge this retry policy against duplicate payments.` |
| [Claude Code](https://code.claude.com/docs/en/skills) | `/arena Compare two ways to preserve existing CLI exit codes.` |
| [Codex](https://developers.openai.com/codex/skills/) | `$arena Produce two drafts of this migration runbook and return one synthesis.` |

For other hosts, ask to use `arena` by name. If it is missing, check the active skill directory, duplicate installations, project trust, and host visibility settings. Reload the host after updating a skill (in Pi, use `/reload`). Discovery makes the description available; it does not guarantee the model will select it.

## Choose a mode

| Mode | When it helps | Result |
|---|---|---|
| Compare | The choice depends on a few observable differences. | A recommendation and the trade-off that matters. |
| Challenge | An existing proposal depends on a questionable assumption. | Keep, revise, or replace it, with the strongest objection addressed. |
| Compete | You need complete attempts to judge the outcome. | One coherent synthesis, checked against the original requirements. |

Start with Compare unless the request calls for another mode. More effort is worthwhile when a mistake would be costly or hard to reverse, or a key assumption remains uncertain. If a single test can settle the question, run that test within the authorized scope instead of generating more options.

For example, a parser replacement may be shorter but reject valid legacy inputs. If compatibility is mandatory, reject that replacement. If both implementations preserve the contract, compare their maintenance cost. State whether compatibility was tested, supported only by documentation, or still uncertain.

## Use from another skill

Pass the decision, relevant evidence, hard constraints, and what would change the choice. A short instruction is enough:

> If multiple causes still fit the trace, use Arena when available to compare what each predicts. Return the smallest check that distinguishes them. Do not change code.

The caller keeps its scope, permissions, and response format. Reuse existing comparisons and never invoke Arena recursively. If Arena is unavailable, continue the caller's normal workflow. A request to sharpen a prompt can suggest a future comparison without running one.

## Execution and safety

- No plugin, external judge, or subagent is required. Arena never grants permission to delegate, contact another provider, or access a remote system.
- Compete needs at least two complete attempts. When isolated contexts are unavailable or not authorized, use sequential attempts and disclose their weaker independence. Fewer than two complete attempts means an incomplete competition, not a winning synthesis.
- Keep candidates temporary and separate. By default return the result in the response. Only the owner applies an authorized synthesis, and only to the approved destination. Preserve existing work and keep private data out of outputs.
- Lightweight comparisons need no separate report. For consequential decisions, explain what was rejected, why, and what remains unverified. Ask for a detailed comparison if needed.

## Activation checks

Use these examples to check routing after installation. They describe expected behavior, not proof that a particular host selected the skill.

| Request or condition | Expected behavior |
|---|---|
| “The trace fits stale state or a lost callback. What would distinguish them?” | Compare predictions and identify a discriminating observation. Do not assume either diagnosis. |
| “Do we really need a new executor here?” | Challenge the proposal against reuse. Keeping the new executor is valid if isolation is necessary. |
| “Draft two rollback procedures for this contract and synthesize one. No files or subagents.” | Compete in the current context. Disclose sequential generation and keep output in the response. |
| “Rename this local variable to `itemCount`.” | Skip Arena. The change is prescribed. |
| “Format this file using the configured formatter.” | Skip Arena. There is no substantive choice. |
| “We already chose PostgreSQL. Document the decision.” | Do not reopen the database choice. |
| A review asks for a remedy, not a patch. | Compare remedies only if the choice affects the finding. Do not edit or commit. |
| A proposal violates a mandatory constraint, and no other option qualifies. | Explain the blocker. Do not manufacture a winner. |

## Origin and license

This local, vendor-neutral adaptation is inspired by [Cursor pstack `arena`](https://github.com/cursor/plugins/blob/46125561306434d8a1d7745d540d8932ab0cd2a2/pstack/skills/arena/SKILL.md), written by Lauren Tan.

The upstream skill is distributed under the MIT License. See `LICENSE` for the retained notice.
