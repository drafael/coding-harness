# Host adapters

Start with the parent conversation. Read more only to resolve a material gap in the current session, and only through a trusted, read-only view of its active branch. Do not scan history, search for transcripts, or assume the latest record is active.

## Context for authorized review

Keep the review in the parent when possible. Otherwise prefer a fresh reviewer with a minimal digest. Consider a fork only when the reviewer needs information that cannot be conveyed reliably in a digest and the entire inherited context is safe to share.

Account for provider changes, automatic fallback, context summarization, retained session copies, access to tools, and inherited instructions. If the privacy boundary is uncertain, don't share even a redacted digest.

Reviewers should be read-only or least-privilege where the host supports capability restriction. Reviewer prompts must include the lens, evidence boundary, no-project-write rule, no-external-action rule, and expected finding format. Verify that reviewer execution does not introduce an unapproved provider boundary; use a redacted digest or parent-only review when that cannot be established. Do not hardcode model or provider identifiers.

## Pi adapter

Invoke the manual skill with `/skill:reflect`. Pi honors `disable-model-invocation: true`, so the skill is not advertised for automatic model activation.

### Fresh context by default

For an authorized reviewer receiving a digest, explicitly select fresh context when supported. A profile or global default can otherwise select a fork. Check the installed host's behavior rather than assuming that a fresh conversation isolates tools or repository access.

Before delegation, load the local `pi-subagents` guidance and list available executable agents. Confirm the selected reviewer stays within the approved provider boundary and that inherited context is safe to share; otherwise use a redacted digest or parent-only review. Use one parent-owned workflow with three distinct review-only lanes. Set `mission: false`, `artifacts: false`, and disable child output files where supported so reflection does not create optional project artifacts. Each lane receives one lens from `review-lenses.md`; the parent synthesizes their outputs. Do not allow reviewers to modify project or skill files or launch nested subagents.

### What to share

Give reviewers only the relevant decision, observed result, correction, and safe anchors. Include prior reviewer outcomes only when material. Label summaries as secondary. Omit raw credentials, private content, and irrelevant tool output. A digest cannot by itself justify a persistent change.

### Exceptional use of a fork

Pi forks require a persisted parent session and current leaf. They can inherit more than the visible messages, including system instructions, and can omit some earlier orchestration details. Verify the full material and retention policy before sharing. If you cannot do so, stay in the parent.

In pi-subagents 0.90.0, a fork creates a child session copy even when optional missions and artifacts are disabled. Check the installed version's context and retention settings. If that copy isn't authorized, don't fork. Never export transcripts or manage session files as part of reflection.

### Session-file fallback

Commands launched through Pi’s callable shell may receive `PI_SESSION_FILE` for the current persistent session. Prefer this exact path over any directory search.

Pi session files are JSONL trees, not necessarily one linear conversation. They may contain alternate branches, compaction entries, branch summaries, custom entries, and tool results. Do not analyze every line as though it belonged to the active branch.

When programmatic access is available, use Pi’s session manager to open the file and build the active context entries. This honors parent links and compaction, but a compaction summary remains secondary evidence rather than an original turn. If active-branch reconstruction cannot be established reliably, abandon raw parsing and use a scoped digest.

Never glob `~/.pi/agent/sessions/` or inspect another working directory’s sessions. Do not persist copied transcript data under the skill directory.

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
