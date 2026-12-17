# Concurrency and resource ownership

Start with the existing execution model. Identify who starts the work, who can cancel it, and which component owns each resource. Preserve [Swing EDT rules](desktop-apps.md#swing-and-the-edt) in desktop applications.

## Choose the execution model

- For many independent tasks that spend most of their time waiting on blocking I/O, consider [one virtual thread per task](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html) on Java 21+. Do not pool virtual threads to limit concurrency. Limit the scarce resource directly, for example with a connection pool.
- Virtual threads do not add CPU capacity. Keep CPU-intensive work on an appropriately sized executor and off UI and event-loop threads.
- Check the target JDK before applying version-specific advice about virtual-thread pinning. Do not introduce preview APIs without project support.

## Propagate completion and cancellation

- Give blocking calls a timeout appropriate to the operation. A timeout while waiting for a result does not by itself stop the work.
- Propagate `InterruptedException` when possible. If translating it at a boundary that cannot throw it, restore the interrupt status with `Thread.currentThread().interrupt()` and stop the interrupted operation.
- Observe failures from submitted tasks. For [`CompletableFuture`](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html), non-async continuations may run on the completing thread. Choose an explicit executor when blocking work needs isolation. Cancelling a future does not guarantee interruption of its underlying I/O.
- Prefer immutable inputs or thread confinement. Protect shared invariants as a unit; a thread-safe collection does not make a sequence of separate operations atomic.

## Release what you own

Use try-with-resources for owned `AutoCloseable` resources. Close or shut down executors at the end of their owning scope, not after each use of a shared pool. Do not close caller-owned or framework-managed resources. Avoid waiting for shutdown on the EDT or on the executor that must finish the work.

Check failure, interruption, and cleanup at the layer that actually owns the operation. Use coordination primitives rather than sleeps to reproduce ordering.
