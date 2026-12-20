# Worked examples

These are illustrative scenarios, not findings or test results. Choose the example closest to the change and use the project's actual contracts and checks.

## Java dependency upgrade

A library upgrade removes a method used by a separately packaged plugin. The main application compiles, but the plugin may still link against the old signature.

Check the resolved runtime classpath and call the affected operation through the supported plugin with each library version. A linkage failure only on the new version supports a compatibility finding. Compilation of unrelated modules does not clear it.

## TypeScript type-only change

An exported type now requires a field that was previously optional. The emitted JavaScript may be identical, but an existing consumer constructing the old shape can fail to compile.

Type-check the same consumer against both sets of published declarations with the supported compiler settings. A new diagnostic establishes a source compatibility issue, not a runtime validation failure. Check runtime payloads separately if the change also affects a parser.

## Database migration

A migration adds a required column without a default. Existing rows may be backfilled, yet an older writer can still omit the column during a rolling deployment.

Apply the migration to a disposable database with representative rows when authorized. Try the previous writer against the migrated schema. A successful migration alone does not establish that old writes or rollback will work.

## HTTP response

An endpoint stops returning a field on errors. The status code stays the same, but a supported client uses the field to decide whether to retry.

Feed equivalent old and new error responses to that client's real decoder and retry decision. Compare the action taken, not just whether decoding succeeded. If the client is unavailable, distinguish the response change from the unverified retry behavior.

## Queued messages

A consumer now expects a renamed field. An old message can still arrive after deployment through a retry or replay.

Run the changed decoder on a representative old payload and compare the decoded value with the baseline. An empty identifier can indicate silent loss even when parsing succeeds. This check does not prove that the broker delivers or acknowledges the message.

## Configuration default

A feature defaults to enabled instead of disabled. Environments with an explicit override may be unaffected.

Run the configuration loader with the setting absent and with each supported explicit value. Identify which branch is selected. Do not claim a deployment is affected until there is evidence of its effective setting.

## Cancellation and cleanup

A new timeout returns control to the caller while a write can still finish in the background.

Use an existing controllable operation to hold the write until the caller times out. Release it and observe the final state and resource cleanup. An early timeout error alone says nothing about a later write. If the operation cannot be controlled, do not treat one timing-dependent pass as proof.

## Build plugin

A packaging plugin changes how service registrations are merged. A unit test phase may never load the plugin.

Run the smallest build target that executes the plugin with the applicable profile. Inspect the packaged registrations. If the claim is that the application discovers a provider, exercise discovery from the package too. Distinguish artifact contents from successful startup.

## Behavior-preserving refactoring

A validation loop now saves records as it goes instead of validating the whole batch first. Both versions report an invalid second record.

Compare the stored state after the same failing batch on each revision. A new partial write violates an all-or-nothing contract. A mock that observed a save call cannot establish that the write survived rollback.
