# Worked examples

These fictional cases illustrate decisions, not evidence about the current session. No example grants permission to edit.

## Improve a missing check

A filtered command exited successfully. Its report showed that only an unrelated test ran. The testing skill says to run a focused test but doesn't say to confirm selection.

**Propose:** in the relevant runner guidance, check that the named case ran before treating a filtered result as a pass. Don't require a test count for every command. If the current guidance already covers selection, don't repeat it.

## Move or simplify a rule

A workflow puts a warning about preserving staged edits after a step that rewrites files. The same warning appears in three places, each too late.

**Propose:** put the condition before the first write. Remove redundant copies only if the same callers still see the safeguard and the approved change covers those removals.

## Leave clear guidance alone

An agent ignored a prominent “review only” instruction and edited a file. The session shows that it loaded the instruction before editing.

**No edit:** the rule was clear. Another copy wouldn't have resolved the failure. If repeated unauthorized writes warrant a read-only tool profile, suggest it separately without changing permissions.

## Don't confuse visibility with selection

A manually invoked skill didn't appear in the automatic prompt. The host deliberately omits manual skills.

**No edit:** that behavior is expected. If a different skill was discoverable but didn't run, check the actual request and routing evidence. Don't infer a bad description from absence alone.

## Count the original event once

A user declined a broad rewrite. The assistant acknowledged it, a summary repeated it, and two reviewers agreed.

**Narrow conclusion:** the user declined that rewrite. This is one incident, not five independent preferences. Don't infer that the user never wants a rewrite. If only the summary survives, don't persist the lesson on that basis.

## Respect the approved destination

The user approved editing one project skill. Before application, its link changes to a shared user installation.

**Pause:** explain who else would see the change and seek confirmation. Don't copy the skill, modify the new destination, or synchronize installations.

## Keep follow-up work separate

Two eligible edits and one validator recommendation were presented. The user says “apply both skill edits.” One target now contains the proposed rule.

**Apply only the remaining eligible edit** after rechecking it. Explain why the other was skipped. The validator, commits, and publication remain out of scope.
