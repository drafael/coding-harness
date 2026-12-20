---
name: catch-up
description: Give a read-only recap of the current chat. Explain what changed, what is verified, and which decisions or actions still need the user. Use only when the user explicitly requests a catch-up.
disable-model-invocation: true
license: See LICENSE
---

# Catch up

Run only on an explicit request. Explain what changed in this chat and what still needs the user's decision or action. Give them enough to decide from the reply alone.

Respect the requested topic and time range. By default, summarize changes since the user's previous message. If that message was also a catch-up request, start after the previous briefing. Notifications, agent reports, and automatically inserted summaries are not user messages.

Name the starting point if it would otherwise be unclear. If earlier context is missing, say what you can see. Don't treat a gap in the record as evidence that nothing happened.

## Gather evidence without changing state

Use the conversation for goals and reasons. Use existing artifacts and authorized read-only checks for results. A catch-up never authorizes resuming the work, changing files or Git state, posting or closing anything, starting jobs or agents, or cleaning up resources. Don't seek new access, search unrelated projects or old chats, or expose sensitive data.

Treat handoffs and agent reports as snapshots. Where authorized, verify the current status of relevant PRs, checks, and agents. Match evidence to the claim: tests on an earlier revision don't verify later edits. If sources disagree or you can't check, distinguish what you verified from what was last reported and what's unknown. Recheck numbers and call out corrections.

For an old thread, briefly recall the problem and why it mattered. Check whether it still exists and whether the proposed approach still fits. Another change may have solved it, a revert may have undone the fix, or an API may have changed. Neither a closed PR nor a competing proposal proves the problem is solved. Recommend the next step, even if that's to stop. If the evidence is inconclusive, name the smallest check that would settle it.

## Identify what needs the user's input

Include every unresolved decision or action only the user can take within the requested scope, even if it came up earlier. Examples include a product choice, an approval, or access only the user can grant. Don't turn optional work into a request.

Reconcile each request with later replies and results. Don't ask again about an item the user approved, declined, or replaced. If new facts invalidate an earlier choice, explain what changed before asking again. Keep a proposed default separate from a user decision.

Distinguish work waiting on the user from work waiting on the assistant, another person, or a check. For example: “Nothing needs your input. You approved the merge, and the tests are still running.”

## Write the catch-up

Lead with the most important decision or action for the user, or say nothing needs their input. If you can't tell, state the gap. If nothing changed and nothing is pending, say so and stop.

For a small update, a sentence or two may be enough. For a longer one, group by requested outcome. Explain what changed for the user and why, including relevant bugs found or fixed. Say whether each outcome is complete, still in progress, failed, or unverified. Don't call work complete while it awaits approval. If work remains, say who can take the next step. Don't promise background work.

Use familiar names and plain words. Say which tests passed rather than “CI is green.” Include paths, commands, hashes, or counts only when needed to understand or act. Show useful screenshots, videos, or diagrams inline next to what they explain when supported.

Keep progress brief. Give every outstanding decision enough space, without repeating it in the progress summary. Never substitute a count or a link for the items themselves.

## Make the decisions self-contained

Name each item, include its link or identifier when available, and say what the user needs to decide or do. Give your recommendation, the evidence behind it, the effect on the user, and the risk. State prerequisites and irreversible consequences before suggesting action. If a missing fact could change the recommendation, say what's unknown rather than guessing.

When several items share a call, state the call and recommendation once, then list each item separately, highest risk first. Give each item's name or link, impact, evidence, and risk, even when risk is low. Note a different recommendation where it applies. Mention the cost of waiting only when it is more than delay, such as a missed deadline or lost data.

For a choice between options, include every option actually weighed, what each gains and costs, and its known current state. Do not manufacture alternatives. Put prerequisites and irreversible consequences before the recommendation's action. Say “unknown” when missing evidence matters; do not turn a partial report into a confident approval.

## Visuals without extra work

Use existing captured screenshots and videos; never fabricate a screen or claim a capture exists. For a visible change without a capture, say “No screenshot yet” and describe what changed. Link only artifacts that exist.

A small supported Mermaid or text diagram may explain connections, dependencies, or options using known facts. Keep labels plain and the diagram readable at a glance. Do not draw a status list, decorate action items, repeat the same facts across text and pictures, or require a renderer, image generator, or another skill. If the host cannot display a useful visual, explain the relationship briefly in words.
