---
license: See LICENSE
name: wrong
description: Reassess when the user rejects the assistant's answer, plan, implementation, or approach, asks to start over, or evidence shows the active approach has failed. Use clarify for unexpected system behavior. Ordinary debugging, expected test failures, requests for clearer wording, and reviews of this skill alone do not trigger a reset.
---

# Wrong: reset and re-evaluate

Stop extending or defending the rejected direction. For an isolated error, verify and correct it directly. Otherwise use only the steps needed to revisit the disputed decision, investigate a failed fix, or rethink the approach.

## Boundaries

Look for rejection of your work or evidence that your approach failed. The word “wrong,” a command error, an expected test failure, or a request for clearer wording isn't enough. Reviewing this skill doesn't activate it.

- “Your fix still fails” → reassess the fix.
- “That explanation contradicts the code” → check the disputed claim.
- “This endpoint returns the wrong status; why?” → investigate the behavior, not a prior answer.
- “Explore three designs” → explore options without assuming a previous decision failed.

Honor a stop request immediately. A rejection alone grants no new permissions. If the user asked only for an explanation or proposal, correct it without editing files. If they already requested implementation, continue within that scope unless they narrow or withdraw it. Don't infer permission to roll back, delegate, or access external systems.

## Workflow

### 1. Identify what changed

Was it a fact, interpretation, explanation, design choice, implementation, or claim of completion? Distinguish a new requirement from a mistake. If only the caching strategy was rejected, keep the agreed API and revisit only choices that depended on caching.

For a substantial restart, recover the original goal, constraints, settled decisions, and what the attempts established. Resume from the last decision the evidence still supports. Use the conversation. Don't ask the user to repeat known context, require a fresh session, or save a recovery file without permission.

### 2. Keep what still holds

Stop building on the rejected premise. Recheck conclusions that depend on it. Keep independent evidence, including what failed and any known cause. If earlier context is incomplete, flag material gaps rather than guessing.

Before undoing edits, compare your changes with the known starting state and current contents. A diff alone doesn't establish ownership. Within scope, remove failed edits you can isolate rather than keeping workarounds for them. Preserve unrelated changes, concurrent edits, and the user's staging. If ownership or intent is unclear, ask before reverting.

“Start over” doesn't authorize resetting history, cleaning a worktree, or restoring whole files. For overlapping edits or uncertain state, see [Recovery and rollback](references/recovery-and-rollback.md).

### 3. Determine what failed

- If the original symptom persists, reconsider the cause. If a different symptom appears, check for a regression before treating it as a separate issue.
- A check that missed the relevant behavior or couldn't run is inconclusive. Correct the check within scope or report the blocker. Don't count it as evidence for or against the fix.
- If evidence conflicts, say what remains unknown and what would settle it.

Recheck the relevant source, contract, or prior evidence. For technical failures, compare expected and observed behavior. Trace the actual inputs, version, configuration, and callers to the first divergence. Compare working and failing cases when possible. Check whether the system or the observation method caused the discrepancy.

After two unsuccessful or unverified attempts at the same issue, stop editing. What did both assume? Trace the full path, including who owns the behavior and how success was measured. Identify a check that would disprove the shared assumption or distinguish the remaining explanations.

Run the smallest permitted check that can settle the question. Resume editing only when new evidence justifies a materially different action and you know how to verify it. Otherwise report the gap and the next useful check.

Before repeating an action, identify what changed and why another attempt would help. Check the checkout, build, or service state if results look stale. Return to the original goal if you've drifted or reintroduced the rejected approach under another name.

A timeout doesn't mean an operation failed. Before retrying a write or external action, check whether it already took effect. If repeating it could duplicate an effect and you can't tell, stop and ask.

### 4. Choose the proportional next step

- **Clear correction:** acknowledge it briefly and provide or apply the smallest corrected answer requested.
- **Missing decisive context:** ask one focused question.
- **Concrete failure:** reproduce it when permitted and use only the investigation needed.
- **Design reset:** explore options if consequential decisions remain open.
- **Consequential change:** explain scope and obtain approval before expanding it.

Do not force option lists when one correction is clearly supported.

Use optional skills only when relevant:

- `clarify` for mismatches, `debug-error` for technical failures, `explain-code` for existing behavior.
- `brainstorm` for open choices, `architect` for requested structural design, `refactor-code` for behavior-preserving changes.
- `arena` to challenge a disputed premise or compare credible replacements, `blast-radius` for concrete rollback risks, `verify-and-show-evidence` for consequential checks.

Respect settled decisions. Reuse evidence and comparisons. Don't invoke the caller again. If a skill is unavailable, continue locally. A handoff doesn't authorize edits, delegation, or external access. Use `reflect` only for a separately requested retrospective.

### 5. Validate the new direction

Recheck the original claim with fresh evidence. Check facts against the source, designs against the disputed constraint, fixes against the user's symptom, and performance against a comparable baseline. For code, run focused checks within scope and check affected behavior for regressions.

Confirm the check ran against the intended artifact and could detect the original error. Don't weaken acceptance criteria to get a pass. Limit claims to what you verified. Name any gaps.

## Explain the correction

When useful, sketch the assumed and observed paths inline. A sketch isn't proof. Offer a self-contained HTML walkthrough for complex cases only when useful. Generate it only on explicit request or confirmation. See [Worked examples](references/worked-examples.md) for difficult resets.

- Lead with the correction. A brief acknowledgment is enough. Skip ritual apologies and a recap of every attempt.
- For substantial corrections, explain what changed your conclusion and what remains uncertain. If blocked, name the smallest useful next step.
- Keep the reset focused; do not turn a small correction into a redesign.
- Respect user preferences and requirements. Ask if they conflict with a binding constraint.
- Separate what the user observed from what you reproduced. Verify material technical claims and evaluate proposed remedies against the goal. If evidence conflicts with the user's premise, explain why and suggest a decisive check instead of pretending agreement.
