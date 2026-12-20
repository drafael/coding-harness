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

### Existing-home-first

Route to the skill that owns the demonstrated workflow. A new-skill candidate is justified only when no existing skill is a credible home and the pattern is stable enough to deserve its own activation boundary.

### Current-content check

Read the target and any relevant reference. Compare what was available at the decision point with what the skill says now. If the session used an older version and the current rule already addresses the issue, don't propose it again.

Identify how the proposed edit would have changed that decision. For buried guidance, explain why placement mattered. For conflicting instructions, establish which rule governed before proposing a correction. A failure to follow clear instructions isn't by itself a reason to repeat them.

### Trigger relevance

A body edit normally requires that the target skill was used in the session. A skill that should have activated but did not may receive a description-tuning proposal. Do not route generic findings to skills unrelated to the session.

### Structural-mechanism check

If a script, validator, test, metadata rule, type system, or runtime control can enforce the lesson cheaply and more reliably, classify it as a structural candidate instead of a skill edit.

### Collision check

Compare the target description and behavior with neighboring skills. The proposal must sharpen ownership rather than create overlapping triggers or contradictory workflows.

### Proportionality

The expected benefit must justify permanent prompt weight. Prefer a narrow sentence change over a new section, and a lazy reference over expanding every activation.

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

### Proposed existing-skill edit

Passes the rubric and targets an existing skill body or description. Pending individual user approval.

### Structural candidate

Better enforced mechanically. Describe the suggested mechanism, but do not implement it in the first version.

### New-skill candidate

No credible existing home. Describe the activation boundary and repeated need, but do not create it in the first version.

### Rejected

Use one concise reason:

- weak evidence;
- one-off or overfit;
- already covered;
- duplicate finding;
- vague or non-decision-changing;
- drifting implementation detail;
- wrong target;
- structural mechanism preferred;
- activation collision;
- outside current-session scope.

### Unknown

The session raises a useful question but cannot support a durable conclusion. Name the missing evidence rather than inventing it.

## Presentation format

Present proposed edits as a numbered list:

```text
1. <short proposal title>
   Evidence: <session anchor, redacted where needed; label secondary evidence>
   Target: <skill path and section>
   Change: <intended behavior change>
   Why durable: <reason>
   Confidence: <level>
   Boundary: <applies / does not apply>
   Checks: <collision and mechanism assessment>
```

Then summarize structural candidates, new-skill candidates, rejected findings, and unknowns. Ask the user to approve proposal numbers and stop before editing.
