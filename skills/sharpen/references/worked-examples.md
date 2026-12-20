# Before-and-after examples

The labels distinguish inputs from possible rewrites. They aren't required parts of a response.

## Keep a review read-only

**Original:** Review this migration plan for correctness. Use only the plan. Don't run anything.

**Rewrite:** Review the supplied migration plan for correctness using only its contents. Check whether each step's prerequisites follow from the preceding steps and whether any stated recovery procedure accounts for the data changes. Point to the relevant steps and distinguish contradictions from claims the plan doesn't substantiate. Don't run anything.

## Keep an explanation separate from a fix

**Original:** Explain why the export is slow. I think the database is the problem. No code changes.

**Rewrite:** Explain what's slowing the export without changing code. Treat the database as a hypothesis. Use available evidence to distinguish query time from time spent processing and writing the results. If the evidence doesn't isolate the cause, identify the missing observation.

## Compare only what an experiment can settle

**Original:** Recommend one of these two parsers for lower latency. You can run a short local comparison on the supplied files. I decide whether extra memory is acceptable.

**Rewrite:** Recommend the lower-latency parser for the supplied files. Use existing comparable measurements if sufficient. If needed, you may run a short local comparison with the same inputs and settings. Compare timings only for equivalent results. Explain whether the observed difference supports a recommendation. Flag any known memory trade-off and leave its acceptability to me.

## Preserve the output format and publication limit

**Original:** Draft a release note for `{version}` from the attached changelog. Spanish, under 80 words. Don't publish it.

**Rewrite:** Draft a release note in Spanish for `{version}` in fewer than 80 words. Use the attached changelog as the source. Don't publish it.

## Ask when the assignment is unclear

**Original:** Improve authentication.

**Clarification:** What outcome do you want from the authentication work, such as fewer sign-in failures or stronger account protection?

The answer changes the task. Don't choose a goal or rewrite the prompt yet.

## Leave a precise prompt alone

**Original:** In the supplied JSON, rename only the top-level key `colour` to `color`. Return only the updated JSON.

**Rewrite:** In the supplied JSON, rename only the top-level key `colour` to `color`. Return only the updated JSON.

The rewrite preserves the recipient's output format. Sharpen itself does not transform the JSON.
