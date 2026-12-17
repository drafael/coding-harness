---
name: clarify
description: Investigate unexpected behavior, suspected defects, or why a design decision was made. Use when a result differs from expectations or the user asks whether it is correct. Use explain-code for ordinary walkthroughs and wrong when the user rejects the assistant's approach.
license: See LICENSE
---

# Clarify

Explain what caused the result, whether it matches the applicable contract, or why someone made a decision. Start with the question the user actually asked. Do not assume either the user or the software is wrong.

## Identify the question

The word “why” can mean different things:

| Question | What to establish |
|---|---|
| Why did I get `null` instead of a user? | The input, condition, and branch that produce the result. |
| Shouldn't it throw instead? | What the caller expects and what the relevant contract promises. |
| Why did we choose `null`? | What the decision record or contemporaneous evidence says. |
| Do we still need that behavior? | Which callers or constraints still depend on it today. |

Answer mixed questions separately. A current dependency does not explain the original decision. An original reason may no longer apply.

Use the conversation to identify the target. Ask one focused question if the answer depends on a missing detail, such as the deployed version. Do not ask for an expected result when the user only wants the history.

## Work with other skills

- Use `explain-code` for a neutral walkthrough, or to trace the mechanism needed for a diagnosis. Use `wrong` when the user rejects the assistant's answer or approach.
- If another skill requested an investigation, return the findings to it. Reuse prior evidence, respect the requested scope and format, and do not route the question back to the caller.
- If a companion skill is unavailable, continue locally. No skill grants additional permission to access systems, delegate work, or change files. Redact secrets and private data from evidence.

## Investigate current behavior

1. Identify the expected and reported results, if known. Distinguish what the user observed from what you reproduced.
2. Check the relevant input, caller, version, configuration, and environment. Locate the contract that applies there.
3. Trace the path to the first point where behavior differs from the expectation. Check implementation, defaults, callers, and tests. Inspect history only if the question or evidence warrants it.
4. When competing explanations would change the next action, use `arena` if available to compare their predictions. Choose the smallest safe check that distinguishes them. A plausible cause is not a confirmed diagnosis.
5. For consequential runtime claims, use `verify-and-show-evidence` when available and permitted. If you cannot exercise the relevant path, state what remains unverified and which observation would settle it.

For example, a retry loop in the source does not establish that a production request reached it. Check which version ran, whether retries were enabled, and whether the error qualified.

## Investigate rationale

For questions about original intent, rejected alternatives, or the history of a regression, use [Historical rationale](references/historical-rationale.md). Start from a symbol, threshold, or change and look for a source that explains the decision.

Separate the reason recorded at the time from later explanations. If no record answers the question, name the gap. A search that finds nothing does not prove nobody documented the decision.

Use [Evidence and confidence](references/evidence-and-confidence.md) for indirect, conflicting, or consequential evidence. Routine mismatches rarely need either reference.

## Assess the result

Choose the narrowest conclusion the evidence supports:

- **Matches the contract:** name the applicable rule. If the expectation came from another version or a different default, explain the difference without assigning blame.
- **Configuration issue:** identify the effective setting and its source, or say what you could not verify.
- **Documentation issue:** show where the description is stale, incomplete, or misleading.
- **Implementation defect:** identify the violated contract and the affected cases.
- **Design concern:** distinguish a current trade-off from a defect. Do not assume the user wants a redesign.
- **Unknown:** name the unresolved question and any conflicting evidence.

## Explain

If the mismatch remains unclear, try a different example or show the expected and actual paths side by side and mark the first difference. Use an inline table or diagram when it helps. Label unconfirmed steps; a trace reconstructed from source is not a recorded execution.

If `diagram-design` is available and a report would help, offer to show the discrepancy in a self-contained HTML report. Wait for an explicit request or confirmation before generating HTML. A request for more detail is not permission to create a file.

Follow the skill's profile checks and `references/engineering-reports.md`. Cite the evidence, redact sensitive data, and check that the report works offline. If files are not permitted or the skill is unavailable, explain the comparison inline.

Match the response to the complexity of the question. A simple misunderstanding may need only a short paragraph. Use sections only when they improve navigation.

Lead with the finding. Show the condition that explains the outcome and cite the relevant path, symbol, or lines. For intent, cite the decision record, commit, review, or other source that states the reason. Label inference and keep unresolved contradictions visible.

## When a change is warranted

An explanation request is not permission to edit. If a change would help, say what would change, who could be affected, and how to verify the correction. Compare remedies only when a real trade-off matters.

If the user already requested a fix, use the appropriate debugging or implementation workflow within that scope. Ask before expanding the change or deciding an unresolved requirement. Do not repeat the investigation or require a separate plan for a small, understood correction.
