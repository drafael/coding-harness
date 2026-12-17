# Teaching techniques

Pick the technique that helps the learner answer the question in front of them. These are alternatives, not a lesson sequence. Adapt the example to the inspected code. Label invented inputs and do not present a hand trace as a captured execution.

## Worked example

Suppose a client allows **two retries** after the initial request. Assume every attempt fails with an error that qualifies for a retry.

| Attempt | Retries used | What the client does next |
|---|---|---|
| Initial request | 0 | Tries again |
| First retry | 1 | Tries again |
| Second retry | 2 | Reports failure |

The client made three requests. The initial request was not a retry.

## Change the explanation

- **Contrast:** compare “two retries” with “two attempts.” The first permits three requests; the second permits two. Check which meaning the project's setting uses.
- **Progressive disclosure:** first count requests. Introduce backoff or error classification only when the learner asks about timing or eligibility.
- **Counterexample:** if the first request succeeds, there is only one request. A limit is not a promise that the client will use every retry.
- **Reconstruction:** sketch a loop with one stopping condition. Add the actual error check and cancellation path one at a time. Mark the sketch as simplified and show where it differs from the real code.
- **Analogy:** a retry is like redialing after a call fails. Explain where the analogy stops: a server might have processed a request even though its response never arrived.
- **Transfer:** find another caller with a similar setting. Check what it counts before applying the same rule. If no second caller exists, use a clearly labeled hypothetical example.

## Practice and feedback

When the learner asks for practice, offer one small prediction based on the example:

> The first request fails and the next one succeeds. With two retries allowed, how many requests does the client make?

For interactive practice, wait for the learner's answer. For a self-contained exercise, include the answer below the question.

**Answer:** Two requests. Success ends the operation, leaving one retry unused.

If the learner predicts three, point to the first step where the prediction differs: the second request succeeded, so the client never schedules a third. Show the corresponding condition in the real implementation when available. Do not grade the learner or require another exercise.
