# Language notes

Use these prompts only when a language feature changes the explanation. Check the version and execution path used by this project. Consult applicable coding guidance or authoritative documentation when semantics are unclear. Do not turn the explanation into a style review.

## JavaScript and TypeScript

- Separate what the type checker accepts from what validates a value at runtime. A type assertion does not parse network data.
- Trace the import that the runtime or bundler resolves. A TypeScript path alias alone does not establish that the deployed program can load the module.
- Identify when work starts, which promise the caller awaits, and who handles rejection. A timeout can stop waiting without stopping the underlying operation.
- Explain closure capture, `this`, or scheduling only when they change a value or the order of events.

## Java

- Distinguish compiler-generated code, annotation processing, and runtime interception. For a framework proxy, trace whether the call crosses the proxy before claiming that advice runs.
- Identify which terminal operation triggers a lazy stream. Do not assume every intermediate operation runs for every element.
- For concurrent work, locate the executor, resource owner, completion signal, and cancellation path. A virtual thread does not remove a database connection limit.
- Check the configured release and runtime type information before explaining generics, erasure, records, sealed types, or pattern matching.

## Python

Distinguish creating a generator from consuming it. Trace when decorators run, when a default argument is evaluated, and when a closure looks up a variable. For managed resources, show which context manager handles cleanup and whether it suppresses exceptions.

## Go

Starting a goroutine does not show who waits for it. Trace channel direction, blocking and closure, and where code observes context cancellation. A cancellation signal alone does not prove the worker exited.

## Rust

Distinguish moving a value from borrowing it. For asynchronous code, identify what polls or spawns the future and what happens when the caller drops its handle. Compiler checks do not prove domain rules.

## Other languages

Focus on the semantics that change control flow, data representation, ownership, errors, or runtime behavior. State what the available evidence cannot resolve.
