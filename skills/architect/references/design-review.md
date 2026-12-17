# Design review

Use this guide when the design spans several responsibilities or a choice is hard to reverse. Focus on a real caller and the decisions that affect it. The signals below prompt questions, not automatic rejections.

## Interface depth

Compare the capability and policy hidden by a public surface with the size and complexity of that surface.

Look for:

- callers coordinating several methods to complete one operation;
- public options that expose internal stages or implementation choices;
- an interface that requires callers to understand the implementation;
- a broad API whose implementation merely forwards requests elsewhere.

A deep module concentrates useful capability behind a small surface. It is not the same as a deep call chain, which spreads one operation across layers.

## Information leakage

Check whether multiple modules depend on the same internal representation, policy, protocol, or framework decision.

Common signs include:

- transport or wire types crossing into domain callers;
- storage schemas or framework objects appearing in public signatures;
- the same parsing, normalization, ordering, or retry rule repeated in several modules;
- one internal change requiring coordinated edits across unrelated owners.

Parse or adapt external representations at their boundary when the domain can own a stable internal form. Do not hide a detail that callers genuinely need to control.

## Cohesion and dependency direction

Identify the decision each component owns and the reasons it might change. Keep rules together when one requirement must change them together. Similar code can serve independent policies.

Trace which component imports, calls, or configures the other. If replacing a storage adapter would force unrelated changes to the domain rule, find the detail that crossed the boundary. Move it back to the adapter before introducing a new interface. Prefer an existing boundary when it already provides that separation.

## Responsibilities split by execution order

Check whether modules are divided by execution order rather than by the knowledge and invariants they own. Separate load, validate, transform, and save stages can scatter one representation and its rules across several boundaries.

Keep operations together when they protect the same domain decision, even if their methods execute at different times. Retain a pipeline when its stages are independently meaningful, replaceable, or observable contracts rather than arbitrary time slices.

## Pass-through layers

Find methods or modules that forward the same arguments and result without adding policy, adaptation, ownership, or a distinct abstraction.

Consider removing the layer or moving responsibility to the component that completes the operation. First check for policy outside the method body. A forwarding method may be the transaction boundary through a framework proxy, or the only supported public entry point. Preserve authorization, translation, compatibility, and observability where required.

## Data and access patterns

Trace each dominant operation through the proposed structures:

- lookup and membership;
- ordered iteration;
- insertion, update, and deletion;
- grouping, aggregation, and merge;
- persistence and serialization.

If a required index, cache, or parallel structure is deferred without an ownership or consistency story, reconsider the primary shape. Do not optimize an access pattern that is not demonstrated or consequential.

## Data models

Use an actual input and result to test the representation:

- Which combinations of values are invalid? Can a result contain both a value and an error, or neither? Model partial success only if it is a real outcome.
- Does equality mean the same entity, the same contents, or the same instance? What should an update preserve?
- Is an absent value different from an empty value or an explicit request to clear it?
- Who can mutate a collection? Does the caller receive a snapshot or a live view? Are order and duplicates significant?
- Which state transitions are legal? Where does the system reject an invalid transition, including input from outside the type system?

Keep a simple representation when it expresses the rules. An extra hierarchy is not a substitute for checking incoming data.

## Sources of truth and invariants

For each important invariant, ask:

- Which module owns it?
- Which representation is authoritative?
- Can another value be derived instead of synchronized?
- Which boundary validates it?
- What prevents an invalid transition or partial update?

Duplicated mutable representations need an explicit synchronization contract. Prefer one source of truth when derivation is practical.

## State, concurrency, and lifecycle

Identify every writer and resource owner. If more than one actor can write, define ordering, conflict, retry, and failure semantics rather than assuming coordination will work.

Check creation, cancellation, shutdown, cleanup, and partial failure for stateful or resource-owning components. Separation and merge may be clearer than shared mutation when the domain permits it, but do not force that pattern when the state is inherently shared.

## Cost of understanding and changing the design

Trace one representative operation end to end. Reconsider the shape when understanding it requires reconstructing one decision across many files, pass-through calls, or duplicated configuration points.

Short call chains are not a numeric rule. Add a boundary when it hides meaningful complexity; remove one when it only relocates navigation.

Trace a likely change through the affected components. For example, if a supported import format changes a field name, which parsers, callers, and stored records must change? Distinguish a real protocol change from an internal detail that spread unnecessarily.

Check reversibility. A private mapping is usually easy to replace. A published field or persisted identifier may outlive the release that introduced it. Identify the evidence needed before committing to a hard-to-reverse choice.

## Speculative structure

Challenge:

- extension points with no current extension;
- generic services with one consumer;
- protocols introduced for hypothetical substitution;
- configuration for choices the product does not support;
- new lifecycle or ownership machinery created only for tests.

Prefer composition of existing capabilities to a new framework. Share an abstraction when several current consumers need it or an established contract requires it. A private helper may serve one caller when it names a coherent rule or reduces nesting.
