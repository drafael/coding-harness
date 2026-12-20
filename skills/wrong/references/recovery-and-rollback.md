# Recovery and rollback

Use this when a rejected approach has already changed files or external state. Rethinking a decision and undoing its effects are separate actions.

## Establish what changed

1. Check what the user wants undone. If they asked you to stop, stop. A request for an explanation doesn't authorize cleanup.
2. Compare the known starting contents, the edits you made, and the current contents. Look for later user edits, generated output, and changes from other tools. A summary of the session isn't a record of who wrote each line.
3. With Git, inspect the relevant worktree and branch. Compare staged changes against HEAD and unstaged changes against the index. Check untracked paths separately. A combined diff can hide changes that cancel each other out.
4. If you can't separate the edits reliably, leave them intact. Describe the overlap and ask which result the user wants.

## Undo only the failed part

Within the authorized work, remove failed experiments rather than building compatibility code around them. Prefer a targeted edit to restoring a file. Check the current contents again before writing. A pre-attempt copy may predate someone else's work.

For example, suppose each row describes the same line at a different time:

| State | Limit | Retries | Header |
|---|---:|---:|---|
| Staged by the user | 15 | 0 | off |
| Before your attempt | 20 | 0 | off |
| After your attempt | 20 | 3 | off |
| After another edit | 20 | 3 | on |
| After removing only your retry change | 20 | 0 | on |

Restoring the staged line loses two edits. Restoring the starting line loses the header change. If someone also changed the retry count, don't guess whose value should win.

## Confirm the result

Compare the resulting diff and contents with the intended correction. Verify that unrelated changes and staging remain intact. Check affected behavior when permitted. Report anything you couldn't safely undo.

A local edit doesn't undo a published commit, migration, or remote write. Establish what took effect and obtain approval for any separate recovery action outside the original scope.
