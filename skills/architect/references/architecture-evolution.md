# Evolving an existing system

Start with one caller and the problem it faces. Describe the current path, the required difference, and what must stay observable throughout the change. Use real dependency and release boundaries. Packages in one repository do not necessarily ship together.

## Choose the smallest change

| Need | First question |
|---|---|
| Extend behavior | Can the existing owner handle the new case without changing other callers? |
| Restructure | Can a rule move closer to its data without changing results or side effects? |
| Replace an implementation | Which contracts must the replacement satisfy, including failure and cleanup? |
| Migrate in stages | Which versions and data formats must coexist, and for how long? |

If all affected code changes together and no durable data or external consumer depends on the old form, prefer a direct change and focused checks. Do not introduce a compatibility layer just to remove it later.

## Check the transition

1. Trace the current entry point through readers, writers, persisted state, and downstream callers. Use contracts and deployment evidence to identify supported combinations. A local search cannot rule out external consumers.
2. Compare the old and proposed behavior for the same input. Include a failure case if it affects a guarantee. Identify who owns the rule before, during, and after the transition.
3. Order the changes so that every supported combination works. State what each step enables, how to check it, and what would prevent proceeding.
4. Check what happens if a rollout stops or a component rolls back. Distinguish reverting code from recovering data. Identify irreversible steps before proposing them.
5. Name the obsolete code, configuration, or data and the evidence that makes removal safe. Do not retire a supported contract on a guessed date.

Use an isolated check for a consequential compatibility assumption when authorized. Otherwise label the assumption and identify the smallest check that could disprove it.

## Example: renaming a field in queued messages

Suppose old producers send `customerId`, old consumers require it, and retained messages can be replayed. The proposed wire name is `accountId`. First establish that the identifiers mean the same thing. If only the internal name needs to change, map it at the consumer and keep the wire format.

If the wire name must change and consumers can deploy first:

- Release a reader that accepts either name and maps it to one internal value. Define how to handle missing or conflicting values. Check it against representative old and new messages.
- Keep the old producer until all supported readers accept the new field. Then switch the writer. Check the message a real reader receives, not only the producer's in-memory object.
- Once new messages exist, rolling a reader back to the original version can break delivery. Keep a compatible reader available during rollback. Reverting the writer does not rewrite queued messages.
- Remove the old read path only when supported writers, retained messages, replay sources, and rollback requirements no longer need it.

This sequence assumes control over consumer rollout. If a consumer cannot upgrade, keep the existing contract or resolve compatibility before selecting a transition. The example is a proposed sequence, not evidence that a deployment succeeded.
