---
name: sharpen
description: Deepen a task without broadening its scope, then rewrite its prompt. Manual invocation only; use when the user explicitly invokes sharpen or requests this prompt-sharpening workflow. Do not execute the rewritten task or decide choices the user owns.
disable-model-invocation: true
license: See LICENSE
---

# Sharpen

Make the task deeper, not bigger. Improve the quality of the investigation and its evidence without adding deliverables or neighboring projects.

Run only after an explicit request. Use the supplied task or the clearly identified task in the conversation. If neither is available, ask for the prompt to sharpen.

Before rewriting it, give four concrete answers:

1. **Professional standard:** What would a strong practitioner in this field do here that the task does not yet ask for?
2. **Evidence:** Which source best supports the claim for this version, environment, or audience? Prefer directly applicable evidence. A specification can establish what was promised, while a reproduction can show what happened.
3. **Method:** Which method would resolve the uncertainty within the stated limits? Prefer the smallest useful check. Don't assume access to a tool, system, or dataset.
4. **Verification:** What would distinguish a correct result from a plausible mistake? Match the check to the claim. Source code can explain a change, but a speedup needs comparable measurements. If the available evidence can't establish the result, ask the recipient to state that limit.

Then provide a rewritten prompt that asks for exactly that deeper work. Preserve the original goal, constraints, effort budget, and user-owned choices. Mark necessary unknowns rather than inventing requirements, evidence, access, or acceptance criteria.

If comparing credible methods could change the outcome, you may suggest `arena` as an optional step in the rewritten prompt. Do not run Arena, select a winner, or require the recipient to have the skill.

Do not turn the exercise into brainstorming alternatives, implementation, or an investigation of the subject. Propose the methods; do not run them. Return the four answers followed by the rewritten prompt, then stop.
