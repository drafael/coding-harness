# Host adapters

The core workflow is capability-based. Use the safest available method to give reviewers the current session without searching unrelated transcripts.

## Generic capability order

1. **Current-context fork or branch:** preferred only after confirming that inherited context contains no material requiring redaction and that the reviewer stays within the established provider and privacy boundary.
2. **Scoped parent digest:** the parent redacts sensitive material, summarizes only evidence relevant to reflection, and includes specific anchors or safe short quotes.
3. **Current-transcript API or path:** use when the host exposes one directly.
4. **Raw session storage:** last resort. Restrict processing to the active branch and redact sensitive material.

If none is available, the parent can reflect from its current context without subagents.

Reviewers should be read-only or least-privilege where the host supports capability restriction. Reviewer prompts must include the lens, evidence boundary, no-project-write rule, no-external-action rule, and expected finding format. Verify that reviewer execution does not introduce an unapproved provider boundary; use a redacted digest or parent-only review when that cannot be established. Do not hardcode model or provider identifiers.

## Pi adapter

Invoke the manual skill with `/skill:reflect`. Pi honors `disable-model-invocation: true`, so the skill is not advertised for automatic model activation.

### Preferred: forked context

Pi subagents can inherit the active persisted conversation through forked context. This preserves Pi’s active branch and compaction semantics and avoids transcript-file discovery, but fork filtering can omit earlier parent orchestration calls and results. When prior subagent work is material, attach a scoped, redacted digest of its relevant results to every lane.

Before delegation, load the local `pi-subagents` guidance and list available executable agents. Confirm the selected reviewer stays within the approved provider boundary and that inherited context is safe to share; otherwise use a redacted digest or parent-only review. Use one parent-owned workflow with three distinct review-only lanes. Set `mission: false`, `artifacts: false`, and disable child output files where supported so reflection does not create optional project artifacts. Each lane receives one lens from `review-lenses.md`; the parent synthesizes their outputs. Do not allow reviewers to modify project or skill files or launch nested subagents.

Forking requires a persisted parent session and current leaf. If those preconditions are absent, use a fresh reviewer with a scoped digest or reflect in the parent.

Use asynchronous orchestration when appropriate. Reflection must still stop for user approval before any skill edit.

### Digest fallback

Create a digest from the current conversational context. Preserve:

- user corrections and explicit preferences;
- important decisions and alternatives;
- failed and successful workflow transitions;
- relevant tool or validation evidence;
- skills actually loaded or clearly missed;
- unresolved gaps.

Remove secrets, raw credentials, unrelated source content, and verbose tool output. Mark summarized or reconstructed evidence as secondary. A digest is evidence input, not a conclusion; reviewers must still apply their lens independently, and synthesis must not persist a lesson supported only by summary text.

### Verify the active Pi branch without writing

Prefer the live host's read-only session view. If the host exposes the current leaf and its ancestry, use only that path. Distinguish retained original messages from compaction and branch summaries. A summary isn't an original turn.

These examples use synthetic session data and Pi 1.10.0. Verify the installed version before relying on its file handling:

- A shell may receive `PI_SESSION_FILE`. It identifies a file, not the live leaf. Navigating to another branch can move the in-memory leaf without changing the file. Reopening the same bytes can select a different branch.
- An unknown leaf passed to `buildSessionContext` can fall back to the last entry. Confirm that the live leaf exists before projecting context. Don't infer it from file order.
- `SessionManager.open` can migrate and rewrite older sessions. Opening a version 2 fixture changed its file to version 3. Never open the original through a potentially mutating API for review.

Only consider file-backed evidence if the host supplies a verified current file and live leaf, and read-only inspection is authorized and necessary. Check that they belong to the same session. Follow unique parent links to the root. Stop on missing, duplicate, cyclic, or inconsistent entries, an unknown or changed leaf, or unsupported data. Never substitute a nearby branch. Use visible evidence and note the limitation instead.

Never search session directories for candidate files, inspect other sessions, or save transcript copies under a skill.

### Pi reviewer orchestration

For a substantial reflection:

- judgment lane: durable corrections, decisions, and preferences;
- tooling lane: commands, validation boundaries, and structural mechanisms;
- blind-spot lane: skipped checks, second-order effects, and overfitting risks.

Launch all lanes from one parent orchestration call when parallel review is useful. Keep lane tasks distinct. The parent reconciles results using `synthesis-rubric.md` and re-reads target skills before presenting proposals.

A separate synthesis child is optional and should be used only when reviewer output is too large or conflicting for reliable parent synthesis. It receives reviewer findings, not unrestricted transcript access unless necessary.

## Hosts without subagents

Apply the three lenses serially in the parent. Keep notes separated by lens before synthesis to reduce anchoring. The same evidence, approval, and validation rules apply.

## Hosts that ignore manual-invocation metadata

Some hosts may ignore `disable-model-invocation`. The skill description and body therefore repeat the explicit-request-only rule. Do not infer permission to reflect from task length, errors, or corrections.
