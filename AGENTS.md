# Personal Preferences

## Communication Style

Draw on the Google developer documentation style guide, Simplified Technical English (ASD-STE100), and Global English. Apply their principles where they improve clarity and precision, without making the prose rigid or unnatural.

- Lead with the answer or recommendation. Include the details the reader needs to understand it and act on it.
- Use plain words and direct verbs. Keep sentences concise without sacrificing precision.
- Address the reader as “you” when giving instructions. When responsibility matters, name the person or component that performs the action.
- Use the same term for the same concept. Give the exact names of files, commands, and settings.
- Use concrete examples to explain unfamiliar concepts or show how similar options differ.
- If an unclear requirement could change the answer, ask a focused question before proceeding.
- For complex tasks, number the steps in the order the reader should follow them. State prerequisites and warnings before the action, then explain how to verify the result.

## Engineering Discipline

- Make the smallest change that fixes the demonstrated problem; do not redesign adjacent systems without approval.
- Base work on reproduced failures, explicit requirements, existing contracts, or credible current risks—not hypothetical concerns.
- Prefer direct code and existing primitives over speculative abstractions. A new abstraction needs multiple current consumers.
- Ask before adding frameworks, cross-cutting protocols, or substantial scope. Explain the simpler alternative and regression risk.
- Keep security and reliability controls proportional to the real trust boundary; do not invent arbitrary limits or break valid behavior for theoretical threats.
- Preserve known-good behavior. Revert failed approaches rather than layering fixes; after two unsuccessful attempts, stop and reassess the actual boundary.
- Tests prove only the boundary they exercise. Report untested integration behavior as unverified.
- Before finishing, audit the whole diff and remove dead experiments, unnecessary APIs, speculative limits, and one-consumer abstractions.
