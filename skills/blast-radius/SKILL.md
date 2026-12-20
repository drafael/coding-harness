---
name: blast-radius
description: Trace what a concrete change could break when the user asks about its blast radius, downstream impact, compatibility, or rollback safety. Use a local diff, commit, branch comparison, or patch. Do not trigger on ordinary review, explanation, implementation, or refactoring requests alone. Analyze without fixing.
license: See LICENSE
---

# Blast radius

Find what a specific change could break beyond the edited lines. Start with the behavior that changed, follow it to the people or systems that depend on it, and check the assumptions that matter to the decision.

For a local change, one caller and one focused check may be enough. Expand the investigation only when evidence points to another affected boundary. Stop when further tracing would not change the assessment or the next useful check requires unavailable evidence.

## Invocation and target

Run when invoked directly or when the user explicitly asks for impact analysis in natural language. “What could this change break?” and “Can older clients still read this output?” qualify when tied to an identifiable change. A risky-looking diff alone does not trigger this skill.

Require a bounded, locally available target:

- an uncommitted or staged diff;
- a commit or commit range;
- a branch comparison;
- a locally available patch or PR ref.

For a hypothetical change, suggest a design discussion instead of analyzing a nonexistent diff. If the user means an existing change but the target is missing, ask for the diff or local reference.

Identify the base, target, changed files, and relevant environment. Distinguish new behavior from existing behavior. Resolve moving references to commit IDs. For a patch, establish the base it applies to. Ask one focused question if different comparisons would change the answer.

| Requested change | What to compare |
|---|---|
| Unstaged tracked edits | `git diff`: index to working tree. |
| Staged edits | `git diff --cached`: normally HEAD to index. |
| All uncommitted tracked edits | `git diff HEAD`: HEAD to working tree. |
| Two endpoints | `git diff A..B`: tree at A to tree at B. |
| Branch contribution | `git diff A...B`: merge base of A and B to B. |

Staged and unstaged edits can cancel each other in `git diff HEAD`. Check untracked files separately when they could affect execution. Do not silently include unrelated edits.

For a merge commit, identify which parent to compare with the result. If a rename affects your conclusion, inspect both paths. Git can infer a rename from identical content even when the files are unrelated.

## Preserve the repository

Keep tracked files unchanged. Do not fix, refactor, stage, or commit changes. Persistent tests, scripts, fixtures, or production hooks require separate approval and an implementation workflow.

- Record the initial repository state before running checks. Isolate checks that could overwrite existing work. Where a check might modify an already changed file, compare its contents before and after, not just its status.
- Prefer existing tests. Keep temporary harnesses outside the checkout when practical. Never reset, clean, overwrite, or delete pre-existing work to isolate a target.
- Do not run destructive, privileged, remote, or externally mutating checks without explicit authorization.

## Use companion skills selectively

Keep responsibility for the impact assessment. Reuse the caller's scope, constraints, and prior evidence. Use available skills only when they help answer the question:

- `explain-code` can trace current behavior. Use `clarify` for disputed expectations or historical constraints.
- Follow project coding guidance. Reuse documented design constraints from `architect`, behavior checks from `refactor-code`, and findings from `code-review` without starting another design, edit, or review.
- Use `arena` to challenge a consequential assumption or compare competing explanations only when that could change the decision.
- Use `test-coverage` to identify a material gap and `write-tests` to design a focused, temporary reproduction. Use `verify-and-show-evidence` to check a runtime claim when permitted.
- Use `unslop` only for a substantial report that needs editing.

Do not invoke the caller again. If a skill is unavailable, use local evidence and the smallest equivalent check. A companion cannot expand permissions. Do not start infrastructure, download dependencies, use the network, or contact other environments unless explicitly authorized for this analysis.

## Trace the change to a consumer

Read both sides of the diff. State the difference in behavior, not just the symbols that changed. Follow this chain until you can explain the consequence or name the missing evidence:

**Change → affected contract → consumer → observable consequence → check**

Start with a real caller, implementation, override, or registration. Cite the code or contract that connects the consumer to the change.

When a path crosses components or a symbol search misses an implicit dependency, use [Impact tracing](references/impact-tracing.md). Check only the surfaces the change could affect:

- API fields, serialized data, event names, stored values, and migrations;
- feature flags, defaults, environment variables, and configuration keys;
- async ordering, concurrency, caching, shutdown, and cleanup;
- reflection, dependency injection, plugin registration, and generated code;
- resolved dependencies, lockfiles, local patches, and packaged classpaths;
- shipped notices, license manifests, software bills of materials (SBOMs), and dependency inventories the project maintains;
- consumers in other languages or release cycles.

### Check compatibility across releases

When versions can coexist or data outlives a release, check the combinations the project actually supports:

| Writer | Reader | What to establish |
|---|---|---|
| Old | Old | Baseline behavior for the same input. |
| Old | New | Can the new reader handle existing records and delayed messages? |
| New | Old | Can a consumer that upgrades later or rolls back read the new output? |
| New | New | Does the current pair meet the intended contract? |

Use this reasoning for APIs, migrations, queues, configuration, CLI output, and plugin contracts where relevant. Testing only the latest versions cannot establish backward compatibility.

Trace what survives a partial rollout or rollback. Reverting code does not undo a schema change, restore overwritten data, or recall a published event. Check whether the previous version can resume safely with the state left behind. Use isolated fixtures, not a live rollback.

Stop when you can show that a boundary preserves the contract, or identify the next unverified link. A search with no matches rules out only the references covered by that search. Do not invent consumers or assume that an external consumer is unaffected.

## Identify assumptions and risks

State only the assumptions that could change the decision. Keep unrelated assumptions separate. For examples of how to connect a risk to a focused check, see [Worked examples](references/worked-examples.md).

For each credible risk, identify the condition that triggers it, who is exposed, the observable impact, and how difficult recovery would be. Cite the path and evidence. Describe likelihood using actual deployment or usage conditions, not numerical guesses.

Prioritize by the action needed:

- **Blocker:** the evidence shows a consequential violation of a supported contract or an unacceptable risk, such as loss of supported data.
- **Needs verification:** a specific unanswered question could change whether it is safe to proceed.
- **Decision required:** the difference is real, but the desired behavior or supported scope is unclear.
- **Non-blocking:** the concern is supported, but its impact does not prevent proceeding. Explain why.
- **Cleared:** evidence rules out the concern for the cases examined.

A behavioral difference alone is not a blocker. Do not downplay security failures, data loss, or established incompatibilities. Omit speculation and distinguish unresolved risks from confirmed defects.

## Separate evidence from outcome

For each assumption, say what you checked and what the result means. Use the strongest **relevant** evidence, not the most elaborate test:

- **Source evidence:** cite the implementation, contract, or pinned dependency that bears on the claim.
- **Path analysis:** trace the conditions that reach or exclude the affected behavior.
- **Focused execution:** run a check that exercises the real code and can detect the suspected difference.
- **Runtime reproduction:** observe the result at the application or integration boundary in question.

Report the outcome separately:

- **Verified:** the evidence supports the assumption within the checked boundary.
- **Disproved:** the evidence contradicts the assumption.
- **Inconclusive:** the checks conflict or cannot distinguish the cases.
- **Unverified:** the relevant check did not run.

A source diff can establish that a public field disappeared. It cannot establish how a deployed client reacted. Mark runtime claims supported only by inspection as **unverified by execution**. Preserve conflicting observations.

## Run focused checks

Decide what observation would contradict each important assumption. Run the smallest safe, representative check that could produce that observation. Do not run the entire suite by default.

Bind each command to the intended checkout and verify the inputs it will use. A correct working directory alone is not enough. An unstaged fix can hide a staged regression. For a staged target, exercise an isolated snapshot of the index if the working tree differs in a way that matters. A fresh worktree at HEAD omits staged edits too.

Check for shared build output, databases, ports, and configuration when comparing checkouts. If you cannot exercise the exact target, state what actually ran and leave the target-specific claim unverified.

1. Use the smallest existing test or command that reaches the affected behavior. Verify the active configuration and resolved dependencies. For a build plugin, confirm that the selected task, phase, and profile actually run it.
2. When attribution matters, compare the same input and observation on the baseline and target under equivalent conditions. Inspect results, errors, and side effects, not just exit codes.
3. Record the command, relevant output, and what it exercised. Mocks establish only what happened at the simulated boundary. Do not claim packaged, native, external, or end-to-end behavior from a narrower check.

For ambiguous results, custom checks, or failures on either revision, see [Verification strategies](references/verification-strategies.md). Never add production hooks solely for verification. If a representative check is unsafe, unavailable, or disproportionate, explain the gap rather than substituting an unrelated passing test.

After checks, compare against the initial state. Remove only resources you created. Report unexpected changes or generated files you cannot safely remove.

## Scale the investigation

Use one investigator by default. Delegate only when the user or applicable instructions authorize it and the change warrants independent investigation. Tool availability is not authorization.

Give each reviewer one distinct, read-only question and only the context needed to answer it. Keep access limits intact. Reconcile conflicting evidence yourself and do not treat repeated speculation as corroboration.

## Show an impact path when it helps

Use an inline dependency sketch, sequence, or compatibility table if it makes the consequence easier to follow. Label observed behavior separately from inferred paths. If a step remains unclear, trace one affected input through it.

For a complex change, offer a self-contained HTML report when `diagram-design` is available and a visual comparison would help. Wait for an explicit request or confirmation before generating HTML. A request for more detail is not permission to create a file.

Treat an approved report as a separate deliverable, not a project edit. Follow the skill's profile checks and `references/engineering-reports.md`. Show the assessment, relevant paths, supporting evidence, and gaps. Redact sensitive data and check the report offline. A diagram does not prove execution. If files are not permitted or the skill is unavailable, continue inline.

## Protect access and privacy

Use local evidence by default. Access remote PRs, dependency sources, services, or running environments only when the user explicitly requested it and the access and privacy boundary permits it.

Do not reproduce credentials, tokens, private keys, cookies, sensitive personal data, or unrelated proprietary content. Use a redacted placeholder and report an exposure without restating the value.

## Lead with the assessment

Answer the user's question first. Name the affected behavior and the most important consequence or remaining uncertainty. A narrow change may need only a paragraph.

For a wider change, give the comparison and affected consumers, then list findings in order of impact. For each, connect the trigger to the consequence, cite the location, and describe the evidence and outcome. Include cleared concerns only if the reader needs to know why they were ruled out.

Finish with the smallest check or decision that could change the assessment. Name any inaccessible boundary or conflicting evidence. Do not approve a merge on the strength of a passing suite.

Example: “Needs verification before merge. The current HTTP client passed the response tests, but the previous client was not exercised. Run its decoder against the new error payload before rolling out the server.”

Keep the final answer concise. Preserve exact commands, relevant output, technical terms, and limits on the evidence.

Check that the answer names the comparison, connects each risk to a credible path, and distinguishes what you inspected from what you ran. Confirm that the user's work remains intact.
