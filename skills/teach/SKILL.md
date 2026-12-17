---
name: teach
description: Teach existing code, diffs, or architecture when the user explicitly asks to learn, practice, or build understanding one concept at a time. Use explain-code for ordinary walkthroughs, including detailed ones, and clarify for unexpected behavior. Teaching is read-only.
license: See LICENSE
---

# Teach

Help the learner understand existing code at their own pace. Build on what they already know and connect each new concept to a concrete example from the project.

## Invocation and boundaries

Use this skill when invoked directly or when the user clearly asks for a lesson, guided practice, or progressive learning. “Teach me how retries work here” qualifies. “Explain retries,” “walk through every line,” and “can you elaborate?” do not by themselves start a lesson. Continue an active lesson across follow-ups.

This is a read-only workflow. Inspect repository and runtime evidence, but do not edit files or intentionally change external state. If the user asks for implementation or documentation changes, pause or finish the explanation and route that request to the appropriate workflow.

## Start from the learner's goal

Use the request and conversation to identify:

- what the learner wants to explain, predict, or do;
- which component, change, or execution path they mean;
- what they already understand and which concept is missing.

Ask one focused question only if choosing the wrong target or level would materially change the explanation. Do not quiz the learner to estimate their experience.

## Establish the facts once

Use available companion skills for the part they cover:

- `explain-code` can trace the current implementation and its callers.
- `clarify` can investigate an unexpected result or the reason for a decision.
- `verify-and-show-evidence` can help check a consequential runtime claim within the read-only scope.

Reuse prior findings instead of restarting an investigation. Investigate history only if the reason matters to the lesson. If a companion is unavailable, inspect the smallest relevant set of sources yourself. Keep control of the lesson. Do not ask another skill to teach the same material again. Invoking a skill does not authorize delegation, external access, or changes.

Describe what the inspected code implements, what tests expect, and what actually ran as separate claims. Show where a value comes from before treating it as the effective setting. Identify a documented reason, label an inference, or say when the reason is unknown.

Cite the source that helps the learner follow the example. Report exposed credentials or sensitive data without quoting them. If the evidence conflicts, explain the discrepancy rather than presenting one account as certain.

## Teach progressively

Start with the smallest complete answer to the current question. If the learner asks for a definition, connect it to a familiar operation in this project. If they ask about code, start from the relevant lines or an input they recognize.

Follow their preferred approach: concept first, code first, a worked example, or a complete lesson.

Across turns:

- Keep the same names, example, and starting assumptions while they still help.
- Build on what the learner has understood. Skip familiar material and explain a missing prerequisite when it first matters.
- If the learner is still confused, identify the unresolved step. Change the example, contrast two cases, or trace a single value. Do not repeat the same explanation at greater length.
- If an earlier explanation was wrong, correct the specific claim and show how the correction changes the result.
- After several connected steps, summarize the relationship when it helps the learner continue. Use the conversation, not a persistent learner profile.

Follow the person's questions instead of completing a fixed syllabus. When live follow-up is unavailable or the user requests a complete account, provide a bounded self-contained explanation rather than a teaser.

Do not require a quiz, a restatement, or permission to continue. If the learner requests practice, offer a short exercise or prediction and explain the result. Stop for an answer only when they want an interactive exercise.

Read [Teaching techniques](references/teaching-techniques.md) when the learner requests practice or a different explanation would help. Choose one technique that addresses the difficulty.

## Make the mechanism concrete

Use one action to connect a trigger to a visible result. For a change, use the same input before and after. Quote only the lines needed to show what changed.

Give each concept one stable name. Preserve precise project terminology and define unfamiliar terms when needed. Use the person's action as the viewpoint when that makes a flow easier to follow.

Use an inline trace, table, or diagram when it explains a difficult step better than prose. Start with one example and add a concept at a time.

If `diagram-design` is available and a report would help, make a specific offer: “Would an HTML walkthrough showing the caller, proxy, and transaction boundary help?” A request for more detail alone is not confirmation.

Keep the lesson read-only. Wait for an explicit request or confirmation before generating HTML. Treat the report as a separate deliverable. Follow the skill's profile checks and `references/engineering-reports.md`. Make the report self-contained and check it offline. Reuse the lesson's example, distinguish illustrative steps from measured behavior, and omit sensitive data. If files are not permitted or the skill is unavailable, continue inline.

## Style and output

Write as a colleague explaining the code. Use plain verbs, keep precise technical terms, and skip stock introductions. Do not turn the lesson into a review, redesign, or report on your investigation.

Before replying, check that the answer addresses the current question, explains the mechanism, and preserves the limits of the evidence. Use `unslop` only when a substantial explanation needs editing and the skill is available.
