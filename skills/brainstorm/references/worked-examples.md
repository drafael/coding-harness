# Worked examples

These are fictional conversations. Adapt the next question to the user's answer, not to a script.

## Start with the outcome

“Let's add notifications” doesn't specify who needs to act. Ask: “What should someone be able to do after receiving the notification that they can't do today?” If the answer is to resume a failed import, start there rather than choosing an email provider.

## Challenge a proposed fix

“Grill me on adding a queue to fix timeouts.” If the caller must receive the completed result immediately, a queue alone won't meet that need. Ask whether a receipt followed by a later result is acceptable. If not, examine where the synchronous path spends time.

## Check a term against a scenario

“Delete inactive accounts.” The product calls the paying organization an account, but support uses the word for an individual login. Ask what should happen to the organization when its last administrator leaves. Don't infer permission to delete data from an ambiguous word.

## Decide what can be asked together

If the export must match a particular importer, check its contract first. It may already dictate the date format and whether to include a header. If both choices are open and independent, a user who wants a short round could answer by number:

1. Which date format should we use? I recommend `YYYY-MM-DD` to avoid confusion between day and month.
2. Should the file include column names? I recommend a header for people reading the file directly.

A sketch can explain why the next choice depends on an earlier one:

```text
Proposed export
  Existing importer required? ── yes → follow its file contract
                              └─ no  → decide who consumes the file
```

## Recognize when discussion isn't enough

“Which checkout flow feels faster?” Describe a small trial of both flows with the same task. Decide whether completion time, errors, or perceived effort matters before comparing them. A sketch can reveal a missing step but can't establish how users perform. Don't start building or recruiting participants on the strength of a brainstorm.

## Revise only what changed

The user changes an export from internal use to distribution outside the company. Revisit which fields may leave the organization and who approves access. Keep the agreed date format unless the new consumer requires another one.

## Finish without implementation

An existing report already answers the intended question, and the user confirms a saved filter is sufficient. Summarize the decision and why a new dashboard isn't needed. Don't create the filter, a plan, or a decision record unless requested.
