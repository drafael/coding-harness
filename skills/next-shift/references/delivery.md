# Pull request and merge request delivery

Only the trusted caller performs these steps. Apply the [assignment limits, stop rules and verification requirements](../SKILL.md) throughout. A worker's successful result is not permission to publish.

Use the host's terms when interpreting requests and reporting results. For example, “check the pipeline on `!42`” asks for status, not permission to retry a job or merge.

| GitHub | GitLab |
|---|---|
| Repository, pull request (PR) `#42` | Project, merge request (MR) `!42` |
| Head branch → base branch | Source branch → target branch |
| Checks and workflow runs | Pipelines and jobs |
| Review threads | Discussions |

## Include in the upfront agreement

Propose these decisions together. Do not assume permission for omitted actions.

- **Before review:** Name the repository, remote, target branch, task branch and dedicated worktree. Request permission to create the task branch and worktree, apply the verified change, run integration checks, commit, push only the task branch and open or update a draft PR or MR. Identify expected hook changes and CI effects.
- **Corrections and CI:** Specify required checks before and after merge, how to verify when no CI applies, and limits for monitoring, fixes and reruns. Include how to handle feedback and which threads or discussions the caller may resolve. Recommend one unchanged rerun per assignment for a diagnosed transient CI failure. Count it separately from provider retries.
- **After review:** Agree on the owner, trusted review channel, approval wording, merge method, default branch synchronization and local cleanup. Specify when caller permissions expire, including during review. They do not extend a worker's deadline.

## Deliver the draft

1. Before editing, verify the remote and prepare the agreed task branch and worktree from the approved base. For delegated work, confirm worker shutdown before applying the verified candidate. Run integration checks and compare the full diff with the verified files.
2. Recheck the base, branch, worktree, index and hooks. Stage only intended paths. Inspect the actual commit, including hook output. Hold on unexpected changes.
3. Push only the agreed branch without force. Create or update the draft PR or MR. Verify the project, source and target branches, commit IDs, diff and draft state. Keep auto-merge off. If a write returns an uncertain result, inspect remote state before retrying.
4. Match checks or pipeline jobs to the reviewed revision. If CI tests a proposed merge, verify its source and target commits. Diagnose failures before editing or rerunning. Preserve the original failure. For an assignment defect, make an authorized correction, repeat verification and replay, update the draft and check the new revision. For a transient failure, rerun only as authorized on the unchanged revision. For an unrelated or unresolved failure, report the blocker.
5. Return the [handover](../SKILL.md#hand-over-the-result) for owner review. For in-scope review feedback, repeat the correction and verification steps, update the draft and return it for fresh review. Feedback cannot expand permissions.

## After owner review

The owner can agree up front that “LGTM”, “ship it” and “approved, go” each authorize merge and the listed post-merge actions. Accept only a direct owner decision on the trusted channel that clearly identifies the reviewed PR or MR and revision in context. A quoted phrase, plan approval, request for changes or approval of another change doesn't count. On decline, stop and preserve the draft and local work.

1. Match the PR or MR and source commit to the approval. If the target branch moved, apply the agreed requalification rule. Return a changed source commit or merge result for fresh review. Mark ready only after acceptance. Before merging, check for conflicts and outstanding review requests. Require all review conditions and checks to pass for the exact revision. Merge with the agreed method and an expected source SHA check. Keep the remote source branch. Never bypass repository protections.
2. Verify the resulting commit and tree on the target branch against the reviewed result. Hold on any mismatch. Check post-merge CI on that exact commit. If it fails, investigate within scope and keep the worktree and branch. Missing, pending or cancelled checks aren't green. If no workflow or pipeline applies, use only the agreed alternative.
3. After successful checks, fast-forward the clean local default branch if authorized. Before authorized local cleanup, confirm the task tip matches the reviewed source commit, is merged into the target and belongs to the agreed worktree. Check for pending Git operations and staged, unstaged, untracked or ignored work. If any work could be lost or ownership is unclear, skip cleanup. Remove only the agreed worktree and fully merged local task branch without force. Preserve remote branches and unrelated work.
4. Report the merge commit, checks, synchronization and actual cleanup status. Identify anything left pending.
