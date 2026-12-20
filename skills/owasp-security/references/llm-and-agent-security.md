# LLM and agent security

Separate what the model may read, what it may propose and what the system may execute. [OWASP LLM Applications 2026](https://genai.owasp.org/top-10-for-llm-applications-2026/) covers model-integrated applications. [OWASP Agentic Applications 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/) addresses agents that plan, delegate and act. Cite the edition and the correct risk family when a mapping is useful.

## Information entering and leaving the model

- **Retrieval:** enforce access for the current principal and tenant before adding content to context. Include indexes, caches, citations, attachments and conversation history. Check permission changes on reuse.
- **Instructions:** distinguish trusted policy from retrieved text, images, documents and tool results. Prompt formatting and filtering may help interpretation but cannot enforce authority.
- **Disclosure:** minimize context sent to models and providers. Check retention, traces, feedback, analytics and training settings against the data policy. Do not put secrets in prompts.
- **Output:** validate fields and business constraints outside the model. Apply destination-specific escaping or parameterization. A schema-valid response may still request an unauthorized action or contain an unsupported claim.
- **Provenance and capacity:** establish the source of models, adapters, datasets and updates. Bound repeated calls, context growth and cost according to the service's exposure. Keep human judgment where an incorrect answer has serious consequences.

## Actions and delegation

1. Identify the actor, permitted operation, target, arguments, data and consequences. Expose only the tools needed. Prefer scoped, short-lived credentials held by the executor.
2. Authorize at execution time using trusted policy. Do not accept a model's assertion that the user approved an action. When confirmation is required, show the concrete effect and bind approval to that actor and exact operation. Enforce expiry and single use where required.
3. Apply the same constraints to delegated tasks. Authenticate the sender and verify the task context. A peer's message cannot expand scope. Keep memory isolated by owner and source. Do not let generated content become durable policy.
4. Plan for interruption. Stop further actions when permissions expire or an agent departs from the approved task. Check completed effects before retrying non-idempotent work. Record decisions without retaining sensitive arguments.

## Coding agents and MCP

- Distinguish project conventions from permission grants. Untrusted workspace files, tool descriptions and generated instructions must not change host access rules, auto-approval settings or credential scope.
- Check the identity, source, transport and permissions of each tool server. Restrict filesystem roots, network destinations and forwarded credentials to the approved task.
- Inspect relevant hooks, plugins, build scripts and executable configuration before running unfamiliar workflows. Isolate generated code from unrelated files, credentials and services. A workspace path alone does not guarantee isolation.
- Separate local drafting from committing, publishing, deployment or external communication. Do not rely on the model to police its own permissions.

## Example: approval for a file edit

A user approves editing one local document. The model proposes a different destination after reading a project note. The executor must check the new destination against the original grant and decline an out-of-scope write. A convincing explanation in the note is not permission.

In an isolated fixture, check that the approved operation succeeds and the unrelated file stays unchanged. A simulated policy decision cannot prove that the real filesystem tool enforces it.

Source: [OWASP AI Agent Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/AI_Agent_Security_Cheat_Sheet.html).
