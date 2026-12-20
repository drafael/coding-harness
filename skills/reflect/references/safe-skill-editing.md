# Safe skill editing

A skill's displayed name and loaded path may not identify an editable source. Inspect only the relevant paths and instructions.

## Before asking for approval

1. Identify the skill the host actually loaded, if known. Distinguish that observation from the current contents of a checkout.
2. Resolve the path through parent directories and file links. Check whether a project path and user installation point to the same file, different copies, or different revisions.
3. Locate the maintained source and establish who controls it. A writable cache is still a cache. A repository checkout is not necessarily the active installation.
4. Inspect relevant staged, unstaged, and untracked changes. Identify overlapping edits or an unexpected worktree.
5. Show the destination, section, and affected scope. Prefer a repository-relative or home-relative path. Omit private path components where possible.

| Situation | Decision |
|---|---|
| A user skill directory links to a repository | Name both the visible path and resolved source. One edit can affect several hosts. Don't write through each alias. |
| An installation is an independent copy | Identify which copy the user wants changed. Don't assume permission to synchronize the others. |
| The target belongs to a package, plugin cache, or generator | Don't patch managed output or create a shadow copy. Identify the maintained source or suggest a separate change. |
| A link is broken, points outside the agreed scope, or ownership is unclear | Stop and ask about the destination. Don't follow the link into an unapproved write. |

## After approval

Recheck the resolved target, relevant instructions, revision, and local changes. If the destination, scope, or effect differs materially from what the user approved, present the difference and wait. If the rule is already fixed, skip it. Preserve unrelated work and do not reset, stash, or overwrite it to simplify the edit.

Inspect the resulting changes, not just filenames or a clean status. Confirm the intended source changed once and that relevant aliases still resolve as expected. A shared file changing on disk does not prove an already-running agent reloaded it.
