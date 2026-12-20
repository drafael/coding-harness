# Task-specific guidance

Use only the row that helps resolve a weakness in the prompt. These are examples of how to make the existing task clearer, not extra assignments or instructions to run tools.

| Task | What to clarify | What not to assume |
|---|---|---|
| Debugging | Identify the symptom, expected behavior, and smallest reproduction that could distinguish plausible causes. | A suspected cause is proven, or investigation includes a fix. |
| Implementation | Describe the observable outcome, constraints, existing contracts, and a representative check. | A particular design, dependency, or deployment is required. |
| Review | Name the artifact or comparison. Ask for evidence of the defect, the conditions that trigger it, and the consequence. | The reviewer may edit files, post comments, or approve a change. |
| Refactoring | Specify the maintenance problem and behavior that must remain unchanged. Compare equivalent cases before and after. | Cleanup includes bug fixes or a public API change. |
| Architecture | Identify callers, constraints, compatibility needs, and which decisions are open. | A design request authorizes implementation. |
| Performance | Identify the operation, workload, baseline, and metric that matter. Compare under equivalent conditions if measurement is in scope. | An improvement target, production access, or a benchmark budget. |
| Testing | Describe the contract, relevant inputs, and observable result. Use an expectation independent of the implementation. | Test writing requires production changes, test-first development, or a coverage target. |
| Research | Specify the question, relevant version or period, and allowed sources. Distinguish stated guarantees from observed behavior. | A source for the latest release applies to an older one, or the user authorized an external search. |
| Documentation | Identify the reader, task, prerequisites, and how the reader can recognize success. | A small correction requires a new guide or a broader audience. |
| Decision support | Preserve settled constraints. Compare credible options on the user's criteria and identify evidence that could change the recommendation. | The recipient may choose the user's priorities or act on the recommendation. |

## Match the check to the claim

A document review can establish whether a migration plan describes rollback. It cannot establish whether rollback restores data. If the user requested only a document review, ask the reviewer to identify missing recovery evidence, not to run a migration.

If a request spans several kinds of work, preserve the relationship between them. “Investigate, then wait for my approval before fixing” still requires a pause even if the diagnosis looks conclusive.
