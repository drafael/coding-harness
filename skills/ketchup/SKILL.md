---
name: ketchup
description: Catch the user up on changes in the current chat and every decision or action still waiting on them. Manual invocation only; use when the user explicitly invokes ketchup or requests this catch-up workflow. Read-only; distinguish verified state from reports and unknowns.
disable-model-invocation: true
license: See LICENSE
---

# Ketchup

Catch the user up on what changed since their last message before this invocation. Assume they remember that message and nothing after it. Then explain every outstanding call they own well enough to decide from this reply alone.

Run only after an explicit request. Notifications, tool output, and agent reports are not user messages. If the baseline or earlier context is missing, state that limit rather than claiming a complete account.

## Gather evidence without changing state

Keep this turn read-only. Use the current conversation, work already performed, available agent reports, and existing artifacts. Do not change files, start apps or jobs, launch agents, post messages, or take an action on the user's behalf.

Check the current state of PRs, checks, or agents this chat touched when authorized read-only access is available. Otherwise label the information as last reported or unknown. Do not search unrelated projects or old conversations, obtain new access, or imply a status check ran when it did not. Recheck numbers against their evidence and explicitly identify any correction to a previously reported number. Do not expose secrets or sensitive personal data.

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
