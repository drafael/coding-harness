---
name: sharpen
description: Deepen a task without broadening its scope, then rewrite its prompt. Manual invocation only; use when the user explicitly invokes sharpen or requests this prompt-sharpening workflow. Do not execute the rewritten task or decide choices the user owns.
disable-model-invocation: true
license: See LICENSE
---

# Sharpen

Make the task deeper, not bigger. Improve the quality of the investigation and its evidence without adding deliverables or neighboring projects.

Run only after an explicit request. Use the supplied task or the clearly identified task in the conversation. If neither is available, ask for the prompt to sharpen.

## Choose what to improve

Start with the user's goal, scope, and unresolved decisions. Use the questions below only where they help. They guide the rewrite, not the response format or a list of new requirements.

1. **Professional standard:** What would a strong practitioner in this field do here that the task does not yet ask for?
2. **Raw material:** What primary evidence would they start from instead of an already-digested account? Name the relevant source code, records, observations, data, or original sources.
3. **Methods and tools:** Which specific techniques and available tools fit this task? Distinguish suggestions from capabilities or access actually available.
4. **Independent check:** What observable result, reproducible check, external criterion, or qualified review would establish correctness beyond either person's opinion?

Then provide a rewritten prompt that asks for exactly that deeper work. Preserve the original goal, constraints, effort budget, and user-owned choices. Mark necessary unknowns rather than inventing requirements, evidence, access, or acceptance criteria.

If comparing credible methods could change the outcome, you may suggest `arena` as an optional step in the rewritten prompt. Do not run Arena, select a winner, or require the recipient to have the skill.

## Return the prompt

By default, return one copy-ready prompt and nothing else. Address the intended recipient in the requested language, or preserve the prompt's language. Include the relevant supplied context instead of relying on phrases such as “as discussed above.”

If the user requests an explanation, put the rewrite first and briefly explain the material changes. For a requested assessment, identify the important weaknesses, missing evidence, and unresolved decisions, then give the rewrite. Follow any explicit output format.

Propose methods without running them. Don't investigate the subject, brainstorm solutions, or carry out the task. Stop after the requested output.
