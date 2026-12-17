# Explanation patterns

Choose the smallest pattern that fits the question. These are structures, not mandatory templates.

## Small function or snippet

Explain:

1. purpose in one sentence;
2. inputs and outputs;
3. execution order;
4. non-obvious expressions or branches;
5. side effects and errors;
6. relevant callers or context.

For a line-by-line request, account for every requested line. Group related lines only if the explanation still covers each line. Explain the effect of declarations, conversions, branches, and state changes where relevant.

## Algorithm

Start with the problem and invariant. Then explain initialization, each repeated step, termination, and result. Use a small concrete input when it clarifies the state transitions.

State time and space complexity only when derivable from the actual loops, recursion, operations, and data structures. Name assumptions, such as average constant-time hash lookup. Do not repeat a textbook complexity merely because the algorithm resembles a known one.

## Worked execution trace

Use a concrete input to show where the result changes. Keep the example small enough to check by hand. Label it as illustrative unless it comes from a real execution.

For example, suppose a function starts with an empty set, accepts each identifier once, and preserves input order:

| Input | Decision | Output so far |
|---|---|---|
| `B` | First occurrence: append | `[B]` |
| `A` | First occurrence: append | `[B, A]` |
| `B` | Already seen: skip | `[B, A]` |

The last row explains why the result has two elements. If the reader asks why the result is not sorted, point to the order of insertion. Do not infer that the author rejected sorting.

## Changes between revisions

Compare the same input and relevant configuration on both sides. Identify the original behavior, the changed condition, its effect, and one relevant case that stays the same. Cite both revisions when available. If only a patch is available, say which conclusions require surrounding code, a build, or a runtime check.

For example, changing `count > limit` to `count >= limit` changes the branch at equality. With a limit of 10, counts of 9 and 11 still take their previous branches. The diff alone does not tell you whether that boundary was intended.

For dependency or configuration changes, check the resolved version or effective setting. For a refactoring, distinguish a change in structure from a demonstrated change in behavior. Leave recommendations to a requested review.

## Request or command flow

Trace:

- registration and entry point;
- parsed input;
- validation and authorization actually present;
- orchestration and domain calls;
- persistence or external calls;
- response or command result;
- error translation and cleanup.

Keep authentication, validation, and transport security separate. Do not infer one from another.

## Event-driven flow

Identify the producer, event shape, publication mechanism, consumer registration, handler behavior, state changes, acknowledgement semantics, and failure path. Explain ordering, duplication, and retry behavior only when established by code or configuration.

A sequence diagram is useful when several producers and consumers interact. A list is usually enough for one producer and one handler.

## Asynchronous or concurrent work

Explain who owns the task, when it starts, whether the caller waits, how results or failures propagate, what can run concurrently, and how cancellation and resources are handled.

Distinguish sequential syntax from actual scheduling behavior. Do not claim thread safety or race freedom without evidence.

## Database operation

Explain query construction, parameters, transaction boundary, execution, result mapping, and error handling. Mention pagination or locking when present.

Do not claim that indexes, pooling, prepared statements, isolation levels, or query optimization exist unless code, configuration, schema, or an execution plan establishes them.

## State machine or lifecycle

Name the states, transition triggers, guards, side effects, and terminal states. Note invalid transitions and recovery paths when implemented. A state diagram is helpful when prose would require repeatedly restating transitions.

## Component or subsystem

Use:

- overview;
- key concepts;
- trigger-to-result flow;
- component and ownership map;
- external boundaries;
- important files;
- gotchas and unresolved gaps.

Focus on the requested flow instead of inventorying every type.

## Diagrams

Use diagrams for relationships that are harder to hold in prose:

- sequence diagrams for interactions over time;
- flowcharts for decisions and transformations;
- state diagrams for lifecycle transitions;
- compact ASCII maps for simple containment or dependency relationships.

A diagram should add information or reduce cognitive load. Skip it when prose already makes the relationship clear. Reference real component and symbol names, and avoid decorative nodes.
