# Presenting an implementation-ready design

Choose the parts that affect implementation. Combine short answers and omit empty sections. Do not produce an implementation or a file unless authorized.

## Recommendation and constraints

State what should change, which caller benefits, and what must remain true. Cite the sources that constrain the decision. Make the status of each important claim clear in ordinary prose:

| Basis | Example wording |
|---|---|
| Inspected implementation | “The handler schedules the job after writing the record.” |
| Documented constraint | “The API contract requires retries to reuse the request ID.” |
| Executed check | “The integration test returned the same ID on a repeated request with this store.” |
| Proposal | “Keep the ID on the job so retries can reuse it.” |
| Assumption | “This relies on the queue preserving the ID during redelivery.” |
| Unknown | “We have not established whether replayed messages include the ID.” |

These examples illustrate wording, not findings. A proposed interface is not evidence of runtime behavior. For a decisive assumption, state how to test it and what a contrary result would change. Resolve blocking requirements with the user before calling a design ready.

## Caller, interface, and data

Show the caller first, then the types and signatures it needs. Include a failure case when it changes the interface. Check that the examples agree with the proposed return values, errors, and dependencies. Label pseudocode and incomplete implementations.

Explain how the main operations use the data structures and what the interface hides. Name the rules that must always hold and where the system enforces them.

## Ownership and flow

Trace a representative operation from input through state changes and side effects to the result. Identify who owns validation, shared state, resources, and cleanup where relevant. Show the difference from the current path. Name existing contracts that constrain the change.

## Decision and trade-offs

When alternatives mattered, explain the decisive difference, the cost accepted, and why the closest alternative lost. If the design combines ideas from several candidates, show how their assumptions fit together. Keep one coherent design. Do not generate alternatives to fill this section.

## Implementation and verification

Order the smallest useful steps by dependency. For each material change, connect the guarantee to an observation that could disprove it.

For example, a unit test can show that a job carries a request ID. It cannot show that a broker preserves the ID during redelivery. That requires observing the message after redelivery through the relevant broker configuration. If that check is unavailable, name the gap and keep the recommendation conditional where necessary.

Separate planned checks from results. Include compatibility, rollout, and recovery steps only when callers or stored state require them. Record unresolved decisions, the evidence needed, and who can supply it when known.
