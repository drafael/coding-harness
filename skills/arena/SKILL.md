---
name: arena
description: Compare credible approaches, challenge a proposal, or produce competing versions of one deliverable to find the best-supported solution. Use directly or within another skill when alternatives could materially change the outcome. Skip routine edits, obvious fixes, cosmetic alternatives, and decisions already settled by requirements.
license: See LICENSE
---

# Arena

Help the user or calling workflow make one bounded decision. Recommend the best option the evidence supports, not a guaranteed optimum.

## Decide whether to use Arena

Honor an explicit request for a comparison, challenge, or competing artifacts. Otherwise use Arena only when there is a real choice and evaluating it could change the recommendation, reduce a meaningful risk, or avoid unnecessary complexity. A difficult task alone is not a reason to run Arena.

Skip automatic comparison when the answer is prescribed, the differences are cosmetic, or only one approach fits. If the user requested alternatives but only one is credible, explain why. Do not invent options.

When another skill calls Arena, use its constraints, evidence, approval requirements, and output format. The caller owns the decision and final response. Reuse any comparison already made. Never invoke Arena recursively, including through a candidate, judge, or another skill. Arena does not split a job into unrelated tasks.

## Frame the decision

Identify the goal, who will use the result, what must remain true, and what observation would distinguish the options. Reuse the current context. Ask a focused question only if a missing requirement would change the choice. Leave user-owned decisions to the user.

Consider keeping the current behavior, making a local correction, or reusing an existing capability when these are viable. Require concrete benefits for each extra dependency, abstraction, or operational burden. Keep the same constraints and acceptance criteria across options.

## Choose the lightest useful mode

- **Compare** (default): compare two or three credible approaches to the same problem. Explain the difference that matters without building complete artifacts. For competing diagnoses, identify the observation that separates them and check it when safe. A plausible explanation is not a confirmed cause.
- **Challenge**: test a proposed solution against its strongest objection and a credible alternative, if one exists. Look for a failing case, a simpler equivalent, and evidence that would change the decision. Recommend keeping, revising, or replacing the proposal. Keeping it unchanged is a valid outcome.
- **Compete**: produce complete attempts at the same deliverable when the user asks for them or when comparing finished work would resolve uncertainty that sketches cannot. Follow the procedure below.

Scale effort to uncertainty, consequences, reversibility, and the value of more evidence. Prefer a focused check over another candidate when it can settle the question. Escalate from Compare to Compete only within the authorized scope and budget. Stop when further exploration is unlikely to affect the decision, the budget is exhausted, or decisive evidence is unavailable. In the last case, state the gap and the smallest useful next check.

## Compete on one deliverable

1. Specify the artifact, consumer, required output, evidence, constraints, and verification criteria once. Use two complete attempts by default. Respect explicit count and budget limits. Without a requested count, add another attempt only if it could change the result.
2. Give each attempt the same task. Require a complete artifact, a concise rationale, and verification limits. Do not use an earlier attempt as a draft for the next one.
3. Prefer parallel, isolated contexts when available and authorized. Do not share drafts between contexts before judging. Otherwise make sequential attempts from the same description and disclose their weaker independence. Never share a writable destination. If separate locations are unavailable, keep drafts in memory.
4. Count complete attempts, not fragments. A weak but complete candidate can be evaluated and rejected. Replace a missing or partial attempt only when proportionate. Report any shortfall. With fewer than two complete attempts, mark Compete incomplete; do not claim a winning synthesis.
5. Read each completed artifact in full. An optional, separately authorized read-only judge may assess a close, consequential decision after generation ends. Give it the shared criteria and completed attempts. It may recommend, not edit or decide. No particular provider, model, or agent framework is required.

## Evaluate and verify

First reject options that violate a hard requirement, such as a behavioral contract, security boundary, or compatibility constraint. No advantage elsewhere offsets that violation. If none qualify, report the blocker rather than selecting a winner.

Compare viable options on the criteria that distinguish them: correctness, regression risk, simplicity, reliability, maintenance, performance, compatibility, reversibility, or testability. Prefer the simpler option when outcomes are otherwise comparable. Accept more complexity only when evidence justifies the trade-off. Avoid arbitrary weights and numerical scores.

Distinguish the basis for material claims:

- **Verified:** observed in a relevant check, limited to what it exercised.
- **Supported:** established by source, an authoritative document, or a contract.
- **Inferred:** a conclusion from stated assumptions that has not been checked directly.
- **Unknown:** evidence is missing or conflicting.

Agreement is not proof. If options diverge, distinguish a genuine trade-off from different assumptions. Revisit only the assumptions that affect the choice. For consequential decisions, check the strongest objection to the leading option before recommending it.

For Compete, select one coherent base. Adapt only compatible strengths from other attempts. Do not concatenate results or require every attempt to contribute. Verify the final result against the original criteria, even if the individual candidates passed. Prefer focused, non-mutating checks. If a check fails, isolate the cause before revising the decision or artifact. Do not add production hooks solely to manufacture proof.

## Preserve authority, privacy, and repository state

Invoking Arena grants no new permission to implement, delegate, use subagents or additional providers, access networks, or change files. Follow user and host limits. Without delegation permission, work in the current context.

Keep evidence local by default. Do not send project content to remote sources, new providers, or running environments unless the user requested it and the established privacy boundary permits it. Give each candidate and judge only the minimum relevant context.

Do not reproduce credentials, tokens, private keys, cookies, sensitive personal data, or unrelated proprietary content. Use redacted placeholders and report exposures.

When a repository is involved:

- record its initial state before commands that may generate files;
- keep tracked files unchanged unless persistent artifact creation or implementation was explicitly authorized;
- never reset, clean, overwrite, stage, or delete pre-existing work;
- remove only temporary resources created by the arena;
- compare final state with the initial snapshot and report unexpected output;
- do not commit or push unless separately requested.

Keep drafts temporary. Only the owning workflow applies the synthesis to an authorized destination. Do not save separate candidate files unless requested.

## Return the result

For a lightweight comparison, give the recommendation and decisive reason in the caller's answer. No separate announcement or scorecard is needed. For consequential choices, include the main alternative, trade-off, decisive evidence, and what remains uncertain. Offer a conditional recommendation when the evidence cannot settle the choice.

For Compete, return the synthesis and briefly identify the execution mode, completed attempts, shortfalls, selection rationale, material adaptations or rejections, any judge disagreement, and verification limits. Show the individual artifacts or a full comparison matrix only when requested.
