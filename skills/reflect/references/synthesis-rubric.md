# Synthesis rubric

Use this rubric to reconcile reviewer findings and decide what deserves a persistent proposal.

## Acceptance criteria

A proposed existing-skill edit must pass every applicable criterion.

### Evidence

Label the basis of a claim when it matters:

- **Verified:** an observed result or inspected artifact establishes this specific fact.
- **Documented:** the user or an applicable source explicitly states the requirement or preference.
- **Supported:** distinct facts corroborate the conclusion.
- **Inferred:** a plausible interpretation still depends on an assumption.
- **Unknown:** available evidence cannot establish the claim.

Preserve a safe anchor to the original event. Summaries, digests, and reviewer reports are secondary. Without a retained turn or a verified original entry on the active branch, a summary alone cannot justify an edit.

### Durability

The lesson should remain useful after paths, identifiers, versions, model names, and code shapes change. Preserve the invariant, not the snapshot.

### Specificity

The rule is precise enough that a future agent can recognize its trigger and action. Reject advice such as “be careful,” “test thoroughly,” or “write better code.”

### Decision-changing effect

A future agent would do something observably different. Additional prose that merely restates values or explains motivation without changing behavior does not qualify.

### Applicability boundary

The proposal states when it applies and when it does not. Reject absolute guidance derived from a narrow incident.

### Find the owner

State where the lesson applies: one task, one project, a runtime, a particular workflow, a personal preference, or general practice. Preserve that scope even when the session spans several projects or skills.

Prefer the existing skill that governs the decision, not every skill mentioned. A project command belongs with the project. A personal writing preference belongs in personal guidance. A runner-specific assertion rule belongs in that runner's reference. A general testing principle should not be copied into every language skill.

Only propose a new skill when a recurring workflow has a distinct trigger and no credible home. Other destinations are suggestions, not permission to edit them.

### Current-content check

Read the target and any relevant reference. Compare what was available at the decision point with what the skill says now. If the session used an older version and the current rule already addresses the issue, don't propose it again.

Identify how the proposed edit would have changed that decision. For buried guidance, explain why placement mattered. For conflicting instructions, establish which rule governed before proposing a correction. A failure to follow clear instructions isn't by itself a reason to repeat them.

### Trigger relevance

A body edit needs a demonstrated link between the skill's guidance and the decision. For a missed workflow, find the first stage that could explain it:

1. **Availability:** Did the intended installation exist? Check the resolved path, symlinks, duplicates, and any shadowing.
2. **Discovery:** Did the host load it without diagnostics? Was it intentionally manual, disabled, or absent from the active configuration?
3. **Selection:** Did the request fit its trigger rather than a neighbor's? Was the description visible at that point?
4. **Loading:** Is there evidence that the agent received the actual instructions in time?
5. **Compliance:** If loaded, was the relevant rule clear and followed?

Do not infer historical state from today's installation. A loader check proves visibility, not model selection or compliance. If a stage is unobserved, label it unknown. Tune wording only for a demonstrated routing gap. Changing activation policy is a distinct decision, not a side effect of editing a description.

### Structural-mechanism check

If a script, validator, test, metadata rule, type system, or runtime control can enforce the lesson cheaply and more reliably, classify it as a structural candidate instead of a skill edit.

### Collision check

Compare the proposed trigger with neighboring descriptions. Identify both a request the target should own and a similar one the neighbor should keep. Preserve explicit-only boundaries. Do not broaden triggers to compensate for installation or loading problems.

### Proportionality and validation

The expected benefit must justify permanent prompt weight. Prefer a narrow wording change, deletion, or optional reference to another mandatory step.

Before proposing a consequential rule, describe how to tell whether it helps. Revisit the relevant cases after an approved edit:

- **Original incident:** what decision should change, and when?
- **Positive case:** would the rule help in another task with the same underlying condition?
- **Negative case:** would it stay out of a similar but unrelated task?
- **Exception:** would a legitimate user constraint or authorization still take precedence?
- **Neighbor and regression:** would nearby skills and previously correct behavior remain intact?

Use synthetic, non-sensitive examples. Match effort to risk, not a fixed case count. A static walkthrough checks the wording. A loader can check discovery. Neither predicts what a live model will do. Run live evaluations only within separate authorization and report their actual scope.

## Confidence in the lesson

Judge the proposed rule separately from the evidence for the incident.

- **High:** a clear, bounded instruction or independent observations support this action under the stated conditions.
- **Medium:** the remedy fits the facts but a plausible alternative remains. Narrow the claim and identify what could change it.
- **Low:** the cause, recurrence, or remedy is speculative. Don't persist it.

For example, a user may explicitly request cleanup for one task. That request is documented. Confidence that the user wants automatic cleanup in future sessions is low. Silence is not assent.

## Reconcile findings

Group by underlying event and cause. Count separate decision opportunities, not repeated descriptions, retries of one operation, or the number of reviewers. Agreement can clarify an interpretation but cannot turn a summary into direct evidence.

When findings conflict, compare the original evidence and the instructions that applied. Check for counterexamples and later corrections. Keep the narrowest supported conclusion, or report what is unknown if the evidence cannot decide it.

## Classifications

- **Proposed skill edit:** name the existing skill, section, and smallest justified change. Await approval.
- **Structural candidate:** describe the more reliable mechanical control without implementing it.
- **New-skill candidate:** describe the recurring need and distinct trigger without creating the skill.
- **Other destination:** identify the appropriate project, personal, or configuration owner. Do not edit it.
- **Clarification needed:** ask only if a user decision would materially affect a proposal.
- **No edit:** distinguish adequate guidance or a rejected proposal from an unknown conclusion. For the latter, name the missing evidence if useful.

Do not turn a past approval into a standing permission. A correction about the scope of one README edit does not establish a ban on restructuring documentation.

## Presentation

Start with what the user can decide. For a simple proposal, one numbered paragraph is enough:

> 1. **Check the selected case in the testing skill’s validation step.** A filtered run reported success without executing the regression. Require confirmation that the intended case ran. This applies to filtered test runs, not every shell command. High confidence: the runner can report success without selecting the intended case, and the existing rule doesn't check selection.

Name the actual target path and section for real proposals. Add any necessary caveat about scope, confidence, neighboring skills, or a better enforcement mechanism. Avoid repeating the same evidence for each reviewer.

Keep recommendations outside the current editing scope separate and unnumbered. When nothing needs editing, explain the decisive reason in a sentence. Don't request approval for an empty list.
