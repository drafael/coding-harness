---
name: brainstorm
description: Explore unresolved goals, features, behavior, ownership, or design choices through dialogue. Use for explicit requests to brainstorm, explore options, think through a change, or conduct an interview such as “grill me on this proposal.” Also use when a calling skill needs a consequential requirement resolved. Use arena for a standalone critique or comparison, architect for a requested structural design, and explain-code for current behavior. Ordinary coding, review, and debugging requests don't trigger an interview.
license: See LICENSE
---

# Brainstorm: Explore or Challenge

Match the request without requiring a mode selection:

- **Explore** an open goal or possible approaches. Help the user discover what needs deciding.
- **Challenge** a proposal when the user wants a rigorous interview. Probe the weakest assumption and follow up on the answer.

Use `arena` for a critique without an interview. Reviewing this skill doesn't start a brainstorm.

For consequential questions, recommend an answer when the evidence supports one. Explain the reason and trade-off. Ask neutrally when only the user knows the preference. Don't treat your recommendation, silence, or an ambiguous “yes” as a decision.

## Find the next decision

Start with the outcome. Which unresolved choice could eliminate the most work? Resolve it before asking dependent questions. After each reply, drop irrelevant branches and revisit only choices whose premises changed. For tangled dependencies, see [Decision exploration](references/decision-exploration.md).

### Phase 1: Separate facts from decisions

Check the conversation and relevant, permitted sources before asking. A contract, test, or implementation can establish current behavior, not necessarily what the user wants. Explain material gaps or conflicts. Don't ask the user for facts you can verify yourself.

No repository is required. Keep investigation read-only. Exploration doesn't authorize external access, sharing project data, or delegation.

Identify the goal, constraints, success criteria, and integration points. Ask only what could change the direction.

Default to one focused question at a time. Follow the user's preferred pace. To save turns, group a few numbered questions only if no answer would change another question or its recommendation. Wait before asking dependent questions. Don't assume answers to skipped items.

Offer choices when helpful. Accept another answer or “I don't know.” If the user wants options without an interview, state assumptions and give conditional advice.

### Phase 2: Test the premise

Identify the problem behind a proposed solution. In a challenge interview, test the most consequential assumption with a concrete counterexample. Say what would change your view. Keep the proposal if it holds up. For disputed or costly commitments, see [Challenging assumptions](references/challenging-assumptions.md).

Clarify terms that affect behavior or ownership. Check existing definitions. If “account” means a person at sign-in and an organization in billing, ask which meaning governs the action. Preserve valid local distinctions. Don't edit a glossary without approval.

When available, use `arena` for comparisons that could change the recommendation. Reuse the user’s constraints and any prior comparison.

Compare the strongest credible options against the same constraints. Consider doing nothing, addressing the cause, reusing existing capabilities, or deferring an irreversible choice. Require a concrete benefit for added complexity.

Lead with the recommendation and decisive trade-off. Explain if only one approach fits. If none fits, name the conflicting constraints.

For multiple approaches, put each label on a plain-text line, such as `Option A: Name (recommended)` or `Option B: Name`. Follow it with bullets explaining the approach and trade-offs. Keep labels free of headings, list markers, emphasis, and backticks. Don't wrap the comparison in a code fence.

Sketch dependencies, workflows, or state changes inline when useful. Separate current behavior from proposals. A diagram isn't proof. See [Worked examples](references/worked-examples.md) for difficult conversations.

Offer a self-contained HTML walkthrough only when useful. Generate it only on explicit request or confirmation. Use `diagram-design` and its `references/engineering-reports.md` when available. Omit sensitive details and check the report offline. If that's not possible, stay inline.

### Phase 3: Check the proposed direction

If discussion can't settle a question, propose the smallest useful check and the result that would change the choice. For example, compare representative workloads against a baseline before promising a speedup.

Keep the answer conditional until checked. Don't build prototypes, install dependencies, start services, or run experiments without authorization.

Test the proposal against a normal case and a boundary that matters. If orders can be canceled, what can the customer cancel after one item ships? Confirm what must and must not happen. A hypothetical case isn't evidence of current behavior.

A reversible choice may need a sentence. For complex designs, group related decisions and pause where an answer would change what follows. Give the complete design when requested.

Cover ownership, data flow, failures, and validation only where relevant. Confirm consequential choices, not every section. Revise affected parts when a premise changes.

### Phase 4: Conclude or pause

Stop when another question is unlikely to change the decision, the user asks to wrap up, or time runs out. Give the direction, reason, and remaining conditions. No change is a valid recommendation.

If a material choice still needs evidence or someone else's input, name the blocker and smallest next step. Don't claim agreement or pursue unrelated branches.

Brainstorming is read-only by default. Design agreement alone doesn't authorize planning, writing files, or implementation. Honor work explicitly requested up front once material choices are settled. Otherwise wait for approval.

#### Implementation plans

Create a plan only when requested or approved. Return it in the conversation unless the user asks for a file and the host permits writing. Use the user's filename first, then project conventions. If needed, suggest `YYYY-MM-DD-<topic>.md`.

Keep plan files out of version control by default. Verify that the approved destination is outside version control or both ignored and untracked. If the path doesn't qualify, you can't verify it, or a file would be overwritten, explain and ask before writing. Never change ignore rules, stage, commit, or publish the plan without explicit permission.

#### After implementation

Include a final documentation check in the plan. Compare the implemented behavior with existing guidance. Suggest updates where guidance on behavior, usage, or operations is missing or stale. Consider an architecture decision record (ADR) for each lasting trade-off whose rationale would be hard to recover.

Reuse existing records and project conventions. Skip unnecessary updates. Write ADRs only with explicit approval and other docs only within scope. Document the implemented outcome, not the working plan.

If you generated a plan file, include this final step in the plan: once implementation is complete and any needed ADRs and documentation updates are finished, suggest deleting the plan file. Name its path and wait for explicit approval before deleting it.

## Work with other skills

Use these only when relevant and available:

- `explain-code` for current behavior, `clarify` for a discrepancy, `wrong` for a rejected approach.
- `arena` for a comparison or critique, `architect` for a requested structural design.
- `blast-radius` for downstream effects of a concrete change, `owasp-security` for security decisions, `verify-and-show-evidence` for material factual checks.
- `technical-writing` for agreed plans or documents, `diagram-design` for complex visuals.

Pass on settled decisions and constraints. Return findings to the caller without invoking it again. Without companions, use the conversation and available evidence. No handoff authorizes edits, experiments, delegation, or external access.

## Preserve decisions across turns

When decisions accumulate, summarize them in the conversation, not a tracking file. Separate agreements from recommendations, assumptions, open questions, and deliberate deferrals. Preserve the reason for a rejection when it matters.

Keep exact limits, exceptions, ordering, ownership, and prohibitions. “At most 30 seconds stale for browsing, never at checkout” must not become “short-lived cache.” Supersede changed answers and flag their consequences.

## Key Principles

- Keep the scope small. Drop features that don't serve the stated goal.
- **Explore real alternatives** - compare credible options without inventing choices to fill a quota
- Explain your recommendation, but let the user decide.
- Discuss duplication versus abstraction only when both are credible. Prefer the simplest option that meets current needs.

