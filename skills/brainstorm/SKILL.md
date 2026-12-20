---
name: brainstorm
description: Explore unresolved future behavior, architecture, ownership, features, or substantive alternatives through collaborative dialogue before implementation. Use when the user explicitly asks to brainstorm, explore options, or think through a future change, or when another active skill identifies consequential decisions that still need exploration. Use explain-code for neutral current-code walkthroughs, architect when the user asks for a concrete structural design, and technical-writing when available to structure an agreed design.
license: See LICENSE
---

# Brainstorm

Turn ideas into designs through collaborative dialogue before implementation.

## Process

### Phase 1: Understand the Idea

Check project context first, then ask questions one at a time:

1. **Gather context** - check files, docs, recent commits relevant to the idea
2. **Ask questions one at a time** - prefer multiple choice when possible
3. **Focus on**: purpose, constraints, success criteria, integration points

Do not overwhelm with multiple questions. One question per message. If a topic needs more exploration, break it into multiple questions.

### Phase 2: Explore Approaches

Once the problem is understood, consider `arena` for comparisons that could change the recommendation, if the skill is available. Reuse the user's constraints and any alternatives already explored. Keep the discussion interactive: present the trade-offs below and leave the decision to the user.

1. **Compare 2-3 approaches when several are credible** and explain their trade-offs
2. **When one approach is clearly supported**, explain why alternatives do not fit instead of inventing options
3. **Lead with the recommendation** and present it conversationally, not as a formal document

When comparing approaches, put each option label on its own plain-text line in the form `Option A: Name (recommended)` or `Option B: Name`, followed by bullets for how it works and its trade-offs. Do not prefix option labels with Markdown heading markers, bullets, numbering, backticks, or emphasis markers, and do not wrap the response in a code fence. The labels must remain readable without Markdown rendering.

### Phase 3: Present Design

After approach is selected:

1. **Break design into sections** of 200-300 words each
2. **Ask after each section** whether it looks right
3. **Cover relevant concerns** - for example, architecture, components, data flow, failure handling, and validation
4. **Be ready to backtrack** if something doesn't make sense

Do not present entire design at once. Incremental validation catches misunderstandings early.

### Phase 4: Next steps

Brainstorming is read-only by default. Design agreement alone doesn't authorize planning, writing files, or implementation. Honor work explicitly requested up front once material choices are settled. Otherwise wait for approval.

#### Implementation plans

Create a plan only when requested or approved. Return it in the conversation unless the user asks for a file and the host permits writing. Use the user's filename first, then project conventions. If needed, suggest `YYYY-MM-DD-<topic>.md`.

Keep plan files out of version control by default. Verify that the approved destination is outside version control or both ignored and untracked. If the path doesn't qualify, you can't verify it, or a file would be overwritten, explain and ask before writing. Never change ignore rules, stage, commit, or publish the plan without explicit permission.

#### After implementation

Include a final documentation check in the plan. Compare the implemented behavior with existing guidance. Suggest updates where guidance on behavior, usage, or operations is missing or stale. Consider an architecture decision record (ADR) for each lasting trade-off whose rationale would be hard to recover.

Reuse existing records and project conventions. Skip unnecessary updates. Write ADRs only with explicit approval and other docs only within scope. Document the implemented outcome, not the working plan.

If you generated a plan file, include this final step in the plan: once implementation is complete and any needed ADRs and documentation updates are finished, suggest deleting the plan file. Name its path and wait for explicit approval before deleting it.

When the user asks for a structural design and `architect` is available, pass along the agreed behavior and constraints. A design request can be in plain language. Do not make this handoff mandatory or reopen approved choices.

When `technical-writing` is installed and loadable, apply it to a substantial plan without reopening approved design decisions.

## Key Principles

- **One question at a time** - do not overwhelm with multiple questions
- **Multiple choice preferred** - easier to answer than open-ended when possible
- **YAGNI ruthlessly** - remove unnecessary features from all designs, keep scope minimal
- **Explore real alternatives** - compare credible options without inventing choices to fill a quota
- **Incremental validation** - present design in sections, validate each
- **Be flexible** - go back and clarify when something doesn't make sense
- **Lead with recommendation** - have an opinion, explain why, but let user decide
- **Duplication vs abstraction** - discuss the trade-off only when both options are credible; prefer the simplest option that meets current needs

