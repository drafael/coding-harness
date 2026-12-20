# Verification strategies

Choose a check that could disprove the specific assumption. For example, “the old reader accepts messages from the new writer” requires the old reader and the new output. A new writer reading its own message answers a different question.

## Make the comparison meaningful

1. Identify the baseline and target inputs, including any local edits that affect execution. Confirm which checkout, build output, configuration, and dependency versions each command uses.
2. Choose a representative input and the expected observable result. Include errors, ordering, stored state, and external effects only when they matter to the decision.
3. Use the same check and equivalent initial conditions on both sides. Preserve intentional differences such as a dependency upgrade. A test added by the change may need a separate harness to run against the old version.
4. Confirm the check ran and reached the changed path. Look for skipped tests, cached results, inactive profiles, and assertions that pass even if the operation never happens.
5. Compare the observations. Report which differences the change explains and which remain unresolved.

Do not require two executions for every finding. A removed public symbol can be established from the published interface. A runtime claim about a client that loads the symbol needs a check at that boundary.

## Interpret paired results

| Baseline | Target | Interpretation |
|---|---|---|
| Pass | Pass | Both satisfy the checks performed. Compare any important effects that the assertions omit. |
| Pass | Fail | Candidate regression. Confirm equivalent setup and trace the failure to the change. |
| Fail | Pass | Candidate correction. Rule out a weakened or skipped check and confirm the new result matches the contract. |
| Fail | Fail | Compare failure modes. A shared setup failure may hide the changed behavior entirely. |

If an old test fails because the requirement deliberately changed, check which consumers still depend on the old behavior. A changed expectation alone does not establish a defect.

If a result varies, investigate relevant differences such as clock, scheduling, shared state, or fixtures. Report the conflicting results. A successful retry does not erase a failure.

## Isolate the check

- Prefer an existing test that exercises the relevant code. If necessary, use a disposable harness outside the project. Verify that it loads the intended build rather than a globally installed copy.
- Use independent data and output locations when state could leak between runs. Do not execute a patch or build script against shared services just because the command starts locally.
- For a staged change, an unstaged correction may make the working copy pass. A checkout of the last commit omits the staged change too. Verify the staged contents in isolation or say which version was actually tested.
- Do not edit tracked sources to force a failure. Use a known contrasting input or an isolated fixture when a control would show whether the check can detect the difference.
- Report any verification blocker and the smallest remaining check. Never expand access or persist a reproduction without permission.

## Report the boundary, not just the result

Example: “The consumer test accepted both payloads and read the same ID. The test calls the decoder directly, so broker routing and redelivery remain unverified.”

If the target fails before the decoder starts, the decoding assumption remains unresolved. Name the setup failure separately from the suspected incompatibility.
