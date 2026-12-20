# Evidence and diagnosis

Use this when a failure has more than one credible explanation. Focus on one decision, not a replay of the session.

## Reconstruct the decision

1. Identify the applicable request, constraint, and expected outcome. Separate what the user said from what the agent inferred.
2. Establish what the agent could see at the time. A rule written later cannot explain an earlier action.
3. Identify the action and observed consequence. A successful command is not proof that the requested outcome occurred.
4. Ask what a different instruction would have changed. Look for evidence against that explanation, including later corrections or an unavailable capability.

## Choose the remedy that fits the cause

| Cause | Distinguishing evidence | Proportionate response |
|---|---|---|
| Missing guidance | No applicable rule addresses a recurring decision. | Propose a narrow trigger and action. |
| Ambiguous guidance | Two reasonable readings lead to different actions. | Clarify the condition or exception. |
| Buried guidance | The rule appears only after the step that needs it, or in a reference the trigger excludes. | Move or link the existing rule. |
| Conflicting guidance | Two applicable instructions disagree. | Identify precedence and correct the responsible instruction, if eligible. |
| Discovery failure | The intended skill wasn't available or selected. | Inspect availability and routing before changing prose. |
| Execution failure | The right rule was loaded, clear, and ignored. | Leave it alone. Consider a reliable mechanical check only if justified. |
| Tooling limitation | A tool cannot provide the required observation or guarantee. | Describe the limitation. Recommend tooling separately if needed. |
| Context limitation | The decisive turn or version is unavailable. | Report the uncertainty rather than reconstructing intent. |
| One-off event | The trigger depends on a transient condition with no reusable decision. | Do not persist it. |

Multiple causes can coexist. If you cannot distinguish them with current evidence, retain the uncertainty. Never obtain new access or reopen unrelated sessions just to strengthen a proposal.

## Test the alternative

Suppose the agent ran an outdated command. A new instruction naming today's command may drift just as quickly. If the repository already declares the supported command, ask whether the agent knew to look there, could read it, and used the result. Only a demonstrated gap in that decision supports an instruction change.
