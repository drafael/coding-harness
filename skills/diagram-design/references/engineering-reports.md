# Engineering reports: portable evidence and code-level explanations

Use this reference for code walkthroughs, implementation deep dives, migration reports, and evidence-rich architecture documents. Keep the diagrams' existing layout and source qualifications unless the request changes them.

## A single-file report must carry its evidence

A relative `evidence.json` link is still a dependency on a second file. Calling it “local-only” explains the limitation but does not make a standalone report portable.

- Keep claim-linked source excerpts visible in the HTML and retain confirmed HTTPS file/line permalinks, inspected revisions, dates, hashes, and execution limits.
- Embed supporting local evidence in the HTML when the report is meant to travel as one file. For JSON, a script-free download is sufficient:

  ```html
  <a download="evidence.json" href="data:application/json;base64,BASE64_OF_UTF8_JSON">Download embedded evidence</a>
  ```

  Generate the base64 from the real evidence bytes; do not paste a placeholder into the deliverable. This is encoding, not encryption. Review the payload for secrets before embedding it. Private source stays private: do not upload it just to obtain a public URL.
- A separate JSON copy may be convenient, but the HTML must not require that copy. Do not substitute `file://`, absolute workstation paths, a local web server, or a CDN.
- Avoid provenance hash cycles: an embedded bundle cannot contain the final hash of the whole HTML that contains that bundle. Hash the evidence payload, identify older report checks as historical, or keep the final HTML hash in a separate verification record. Do not carry a stale hash as the new report's verification.
- Test the actual download after copying **only the HTML** to a fresh directory, with networking blocked and JavaScript disabled. Parse the downloaded JSON and compare its bytes/hash with the intended payload. Check all local anchors too. Browser navigation to authenticated repository citations may still require access; distinguish that from the embedded report's offline usability.

## Highlight source without changing it

When requested, render language-aware syntax highlighting at generation time. Inline the small theme stylesheet and emit escaped token spans; a reader should not need a syntax-highlighting script, CDN, package installation, or network access. Reuse an available lexer rather than inventing a regex lexer for Java/XML.

- State the theme explicitly. IntelliJ IDEA-style light colours suit light reports; use Darcula when requested. These are lexical colours, not IntelliJ's project-aware semantic analysis.
- Scope theme CSS to code blocks. An IDE code theme does not replace the diagram palette, name font, or annotation typography.
- Preserve line numbers, whitespace, omissions, quoted identifiers and source links. Highlighting must never execute source text or turn it into HTML elements accidentally.
- Lex source separately from decorative line-number prefixes where practical. Keep omission markers distinct from source.
- Compare each highlighted block's DOM `textContent` with its original unhighlighted text. Inspect Java keywords, comments and strings, plus XML elements and attributes. Preserve the highlighter/theme attribution and applicable licence when redistributing its assets.
- Keep readable print and no-JavaScript output. Do not hide evidence in a default-closed panel to reduce page length.

## Prefer sequence diagrams for code execution

For an engineering audience asking how current or proposed code runs, start with sequence diagrams. Keep architecture diagrams for topology, flowcharts for a dense local decision, and tables for field-by-field mapping; do not force every concern into one visual type.

- Separate **current/source-confirmed** execution from **required/proposed** execution. A sequence reconstructed from code is not a captured runtime trace.
- Name actual callers, converters, dispatchers, queues, and external systems. Show the trigger, significant calls, transformations, asynchronous handoffs, and outcome. Put full symbols and source IDs beside the figure when arrow labels would become unreadable.
- Use the message kinds, fragments and budgets in `type-sequence.md`: solid filled calls; dashed filled returns; dashed open asynchronous events; explicit `alt`/`opt`/`loop` frames; at most five lifelines and twelve messages.
- Draw activation bars for modeled synchronous call/return intervals, including HTTP requests and internal method calls. Follow `type-sequence.md` for nested and branch-local activations; queue residence and TTL waiting are not method executions. If completion is untraced, state that boundary rather than inventing it.
- Never draw an ACK, commit, HTTP success, publisher confirmation, retry, or completion order just because a framework commonly supplies one. Mark an untraced boundary and say what would verify it.
- Split broker routing, XML construction, and HTTP dispatch when one view would exceed the budget. A proposed phase is not a requirement for a new production class.

## XML and message-broker detail

When transformations or messaging carry the change, include details beyond service boxes:

**XML:** source property → exact namespaced element/attribute path; current versus required value; defaults and missing-data rules; category/action selection; container versus parcel identity; omitted versus empty versus `xsi:nil`; event time versus sending time and timezone/DST; repeated parameters; examples of each materially different case. Label fragments, illustrative fixtures, schema checks, actual serialized output, and server-accepted requests accurately. Parsing well-formed XML is not JAXB/XSD or API validation.

**Broker:** exchange type/name, queue name, binding keys, routing-key word structure, retained bindings, declaration ownership and properties; fan-out to independent queues versus competing consumers; representative match/non-match examples; ACK/reject/requeue, DLX and TTL boundaries, prefetch, persistence, publisher confirms, and application-level retries. Distinguish a topic exchange routing to several queues from an exchange of type `fanout`. Do not infer end-to-end durability or HTTP completion from a durable queue, a requeue header, or an in-process handoff. Source-controlled defaults are not deployed configuration.

Use applicable official protocol/framework documentation for general semantics and inspected application source for actual configuration. Preserve unresolved queue/exchange names and version-specific gaps. Do not operate shared brokers, install services, or change application behaviour merely to complete a documentation example.
