# Decision exploration

Use this when several choices interact. You don't need a formal tree or a visible checklist.

## Find the prerequisite

For each open question, ask: would a different answer to another question make this one irrelevant, change its wording, or change my recommendation? If so, resolve the other question first. If two questions depend on each other, use one example that exposes the trade-off instead of assuming one answer.

Start with the choice that most affects scope, cost, or the ability to reverse course. Skip questions whose answers are already settled. Don't ask the user to pick routine implementation details that follow from the constraints.

## Example: “We need a cache”

First establish the outcome. Reducing latency, reducing upstream traffic, and serving during outages can lead to different choices.

- **Latency:** identify the slow path. If the delay is in rendering, caching API responses may not help.
- **Traffic:** distinguish concurrent duplicate requests from repeated reads over time. Combining requests in flight may be sufficient.
- **Availability:** determine which data may be stale during an outage and which operations must fail rather than use it.

Ask about storage and invalidation only if retaining data is still a credible option. If several outcomes matter, identify which one takes priority when they conflict.

## Follow the answer

Suppose the user first accepts stale prices for browsing, then adds that the same response powers checkout. Reopen the freshness guarantee for checkout. Don't silently apply the browsing policy to purchases or restart unrelated decisions.

If the user answers only part of a question, preserve what they settled. When a missing answer blocks one path, continue with independent work within scope, or explain which decision remains blocked. Don't expand a small choice into a full product specification.
