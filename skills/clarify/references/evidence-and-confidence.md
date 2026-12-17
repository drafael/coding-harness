# Evidence and confidence

Use this guide when sources disagree, the reason for a decision is indirect, or the answer could affect a consequential change.

## Match each claim to its evidence

| Evidence | What it can establish |
|---|---|
| Source code | What the inspected revision implements under specific conditions. |
| Configuration file | A declared value, not necessarily the effective value after overrides. |
| Test source | What the test expects and which dependencies it replaces. |
| Passing test | What passed with those inputs, dependencies, and assertions. |
| Runtime observation | What happened in the observed environment for that execution. |
| Documentation | What a particular version specifies or describes. |
| Decision record | The rationale recorded for a decision, not necessarily why it still applies. |

A null check shows what that branch does when the value is null. It does not establish how every caller handles null, whether the branch ran, or why the author added it.

## Choose wording that fits the claim

Use these distinctions to guide the answer. Do not add a confidence label to every sentence.

- **Verified:** a relevant check demonstrated the claim. “The integration test rejected a batch of 101 items with this configuration.”
- **Documented:** an explicit source states the contract or reason. “The decision record says the team chose 100 to match the upstream limit.”
- **Supported:** the implementation or corroborating evidence establishes the conclusion within a stated scope. “In this revision, the handler rejects batches larger than the configured limit.”
- **Inferred:** the evidence suggests an explanation without directly establishing it. “The timing and regression test suggest the incident prompted the change, but the commit does not say so.”
- **Unknown:** evidence is missing or conflicting. “I found the commit that introduced the limit, but no explanation for choosing 100.”

These are examples, not findings about a particular repository. One answer can contain several kinds of evidence. Reproducing the behavior does not verify historical intent. Omit unsupported guesses unless a competing hypothesis points to a useful check.

## Cite the evidence

Cite the smallest source that supports each material claim. Use paths and line ranges for implementation, a revision and test result for execution, or a specific decision, review, ticket, or dated comment for intent. Preserve source attribution without repeating private data.

Check whether apparently independent sources repeat the same original account. Treat a proposed explanation from the user or a later comment as a lead. Look for evidence that would contradict it as well as support it.

## Resolve discrepancies

Compare revisions, environments, dates, and the scope of each source. A proposal may differ from what shipped. A valid decision may have been superseded. If chronology explains a conflict, show the sequence. Otherwise report both accounts and the missing evidence.

For a consequential gap, record what you searched, the relevant identifiers or time period, and any access or retention limits. Distinguish an empty search from an inconclusive result or an unavailable source. Do not claim that a decision was never discussed.
