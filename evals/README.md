# Harness Eval

Compare Pi and Codex CLI on synthetic coding tasks, or evaluate Pi on historical bugs. In closed-book suites, each CLI sees the prompt and fixture text and proposes changes. In the `autonomous`, `historical` and `upstream` suites, Pi inspects and edits a disposable repository and can run public tests. A separate grader checks results. No model judge is used.

## Set up

Run these commands from `evals/`. Use macOS with `/usr/bin/sandbox-exec`, Git, Node.js LTS (tested on 26.15.1), npm, a managed Pi installation under `~/.pi/agent/install`, and a native or npm-installed Codex CLI on `PATH`. Sign in with the CLIs before live use. The Codex adapter reads the local model catalog in `~/.codex/models_cache.json`. The browser test uses an existing Google Chrome installation.

```sh
npm ci --ignore-scripts
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm run test:browser
node dist/cli.js doctor
```

`npm run build` compiles the CLI and uses Vite to bundle `web/report.ts` and `web/review.ts` separately. Each HTML file embeds its own script and styles. No server or companion files are needed. Both test commands rebuild the scripts. Before running Vitest directly on a clean checkout, run `npm run build:reports`.

`npm run lint` runs Biome without editing files. Warnings and errors fail the check. Biome also checks cognitive complexity in `src/`, `web/` and `grader/` (maximum 15). Template style and non-null assertions are advisory; run `npm exec -- biome lint --diagnostic-level=info` to see them.

Use `npm run format` to apply Prettier with the settings in `evals/.editorconfig`. It skips build output, dependencies and the lockfile.

The tests use offline responses. The historical tests require the local Git objects listed below. `doctor` checks local CLI interfaces, advertised models and sandbox restrictions without sending prompts. It does not establish account access. An unavailable isolation check blocks execution. Run only against trusted harness installations on a local development machine.

## Benchmark files

- `fixtures/` contains the source files shown to the agent or copied into its disposable repository. Some contain deliberate bugs.
- `scenarios/` contains checks the evaluator runs in isolation. Files ending in `.js.inc` are JavaScript fragments, such as an async function body. Expected answers stay in the trusted catalog. Repository checks declare their role: `reproduction` and `compatibility` are public; `hidden` runs only during independent verification. Check order does not control access.
- `test-fixtures/` holds independent reference repairs, sample submissions, and stand-in CLIs for offline tests. These files are not part of the benchmark catalog or the approved build.
- `executors/` contains scripts for the sandbox checks and the code that runs each submission. The evaluator reads these files as text. It replaces markers such as `__BODY__` with trusted code or encoded data before launching the isolated process.

Run from `evals/` and keep these directories beside `dist/`. The build hash covers paths and contents under `fixtures/`, `scenarios/`, and `executors/`. Formatting a fixture or scenario can change its suite revision, even if the code behaves identically. The formatting and lint commands skip revision-sensitive inputs.

## Choose a suite

- `smoke` (default) checks the pipeline with eight tasks. Five have executable checks; three need human review. Do not use this suite to rank models.
- `standard` compares models on 32 fresh, automatically graded tasks. Twenty-four require TypeScript implementations covering precision, parsing, time intervals, state, dependencies and integration. The other eight ask for the exact output of Node.js 26 modules covering async behavior, events, iteration, buffers and serialization. Explanations remain available for blind review. The automated result measures behavior, not prose quality or static types.
- `advanced` is a calibration pilot with eight multi-file tasks. Seven require TypeScript repairs: configuration inheritance, concurrent cache invalidation, atomic transfer replay, stream parsing, indexed lookups, pagination and deployment planning. The eighth asks for four execution traces of an async generator. The four Hard and four Expert labels reflect intended difficulty, not measured model performance.
- `autonomous` tests Pi’s tool loop on eight multi-file repairs. It requires an explicit turn budget. See [Plan an autonomous pilot](#plan-an-autonomous-pilot).
- `historical` replays two bugs from this repository’s Git history with the same Pi tools and budgets. See [Replay historical bugs](#replay-historical-bugs).
- `upstream` asks Pi to diagnose 12 bugs in five open-source projects from symptoms. See [Prepare upstream repairs](#prepare-upstream-repairs).
- `probe` checks connectivity with a single short prompt per configuration.

To **plan** the `advanced` pilot (up to 48 trials, no model calls):

```sh
node dist/cli.js plan --harness pi --model gpt-6.2-sol,gpt-6-luna \
  --effort medium,high,xhigh --profile controlled --suite advanced --repeat 1 --seconds 120
```

Each `advanced` task has four independent behavior checks. Repairs must also compile against a fixed consumer with the pinned native TypeScript compiler in a restricted process. The executor runs each scenario separately. The lookup task counts source accesses, not elapsed time; passing does not prove asymptotic complexity. The trace task compares submitted JSON with outputs verified against Node.js. All submissions must preserve file scope, the Git index and untracked files.

Use **Overview** and the **difficulty** filter to see partial behavior scores separately from mandatory passes. For example, a type error can fail a repair even if all four runtime checks pass. A single repetition cannot estimate consistency. The pilot is descriptive only: use it to identify easy, ambiguous or unreasonably difficult tasks before expanding the suite.

For a head-to-head model comparison, use one harness that reports model, provider and effort, and hold the other settings constant. The following **plans** 192 trials: two models × 32 tasks × three repetitions. It makes no model requests. One repetition costs 64 invocations and measures less about run-to-run consistency.

```sh
node dist/cli.js plan --harness pi --model gpt-6.2-sol,gpt-6-luna \
  --effort high --profile controlled --suite standard --repeat 3 --seconds 120
```

To compare reasoning levels, change `--effort high` to `--effort medium,high,xhigh`. That plans up to **576 trials** in one shuffled run. Do not combine the new levels with a previous run: the harness, time of day or task versions may differ.

Decide the repetitions before running. Do not add attempts until a preferred model wins. Use Pi first: the tested Codex CLI did not report effective settings.

## Plan an autonomous pilot

This example **plans** 16 Pi trials without sending prompts: eight repositories × two models at high effort. Use the approval step below only after reviewing the manifest.

```sh
node dist/cli.js plan --harness pi --model gpt-6.2-sol,gpt-6-luna \
  --effort high --suite autonomous --profile controlled --repeat 1 --turns 10 --seconds 240
```

The tasks cover replica conflicts, partition ownership changes, seat exchanges, sharded pagination, incremental formula updates, mixed wire formats, shared resource lifetimes and deployment planning. Each repository has an application and a second caller of a shared module. The public reproduction covers the reported symptom. A fix can pass it and still break other callers or recovery paths.

The two original pilot tasks are not part of new plans. You can still rebuild their saved reports. Do not pool those results with the new revision.

Before sending any prompts, the runner compiles all eight starting repositories and checks that each public reproduction fails with a wrong result. A type error, a thrown exception or an unexpected pass stops the run.

Each trial starts with an issue description, not the source tree. A temporary Pi extension exposes only `repo_list`, `repo_read`, `repo_edit` (unique exact replacement) and `repo_test` (strict compilation and a public reproduction). The runner validates requests, restricts edits to named source files and runs tests outside Pi. The CLI has no shell, built-in tools or direct repository writes. The extension is not installed in your profile.

`--turns` limits assistant turns per trial, including the final answer. Several tools can run in a turn. A turn limit or timeout leaves the trial ungraded. The time limit covers the whole CLI session, including tools. Neither limit caps billing: one trial can involve multiple provider calls and transport retries. Usage sums reported turns; missing values stay unknown.

The grader checks the final files, not code in the reply. It reruns the public reproduction and three hidden regressions, checks strict compilation and verifies file scope and Git state. A passing public test alone is insufficient. **Overview** shows test use, recovery and turn limits. **Evidence** shows the tool sequence and changed filenames. Inspect the before/after files in the trial's local JSON. This pilot measures scoped tool use, not unrestricted shell access or performance on your own repositories.

## Replay historical bugs

Use a checkout with the following commits available locally. The runner reads Git objects without fetching or checking out branches. Each trial starts from a 77-file snapshot of `skills/autopilot/runtime` before the fix, without generated code or Git history. Only the affected delivery adapter is editable.

| Incident                                          | Base      | Verified fix |
| ------------------------------------------------- | --------- | ------------ |
| GitHub: duplicate pull requests while search lags | `130639d` | `4ab36fe`    |
| GitLab: missing or conflicting merge request head | `0005631` | `8a6492e`    |

Plan four trials without sending prompts:

```sh
node dist/cli.js plan --harness pi --model gpt-6.2-sol,gpt-6-luna \
  --effort high --suite historical --profile controlled --repeat 1 --turns 10 --seconds 240
```

Before sending a prompt, the runner checks that the bug reproduces on the base and that the original adapter patch passes. `repo_test` checks the issue, strict compilation and the original provider test file. Final grading adds the provider test file from the fix and independent edge cases. The dashboard counts these as four groups, not four individual assertions.

The runner uses this package’s compiler and Node declarations with the historical test configuration. It runs the original Node test assertions with in-memory substitutes for temporary files and fake CLI processes. It does not run the entire historical test suite or contact GitHub or GitLab. **Evidence** lists the source revisions. These two related fixes may have appeared in training data; use them to check the workflow, not to rank models.

## Prepare upstream repairs

These tasks use selected files from MIT-licensed packages, not whole repositories. Each snapshot contains the pre-fix source, package metadata, license and relevant existing test files. The public issue describes the symptom without giving the fix.

| Task                | Base                                                                                                                            | Reference change                                                                             | Behavior under test                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `query-gc`          | [TanStack Query `b09d8e9`](https://github.com/TanStack/query/tree/b09d8e997c220db9939e749403c6e4eacbd6302b/packages/query-core) | [#12683](https://github.com/TanStack/query/commit/89bb0820d8cf4b0ffd4819af6534c8c4057607db)  | Cleanup timers after cache removal, cancellation and observer teardown     |
| `parallel-conflict` | [XState `d8efa4e`](https://github.com/statelyai/xstate/tree/d8efa4e4cbafed57491c7df05e859d1245852c2d/packages/core)             | [#6051](https://github.com/statelyai/xstate/commit/093100fbfd796404563f95b7bbd36af2d6f5bb85) | Parallel transition conflicts, nesting, reentry and compatible actions     |
| `stream-cancel`     | [TanStack Query `d0ff9ae`](https://github.com/TanStack/query/tree/d0ff9aef5417e0ff5ffcdd23853901d59d30abbf/packages/query-core) | [#12481](https://github.com/TanStack/query/commit/af0e0ef5fc04e9d232fdc3aebd24ffe528b256d7)  | Late chunks, deferred producers and replacement fetches after cancellation |
| `draft-alias`       | [Immer `fb670b2`](https://github.com/immerjs/immer/tree/fb670b2a08077575a6d3fc2124d25627b1392eb4)                               | [#1359](https://github.com/immerjs/immer/commit/342a7ef24913dcb3398c1a10404cf86a982e69e3)    | Repeated draft references and reversible patches                           |
| `map-upsert`        | [Immer `055be82`](https://github.com/immerjs/immer/tree/055be821910b341edcf38243feff9fee081c92a0)                               | [#1348](https://github.com/immerjs/immer/commit/896e6eda10080479f7db39e0b45ce88a8c975128)    | Map insertion, reentrant callbacks and frozen results                      |
| `storage-switch`    | [Zustand `e76346b`](https://github.com/pmndrs/zustand/tree/e76346b36c1e29e4de747996748fda3b22cda6d9)                            | [#3615](https://github.com/pmndrs/zustand/commit/9b9223e003b0b45c648676e89ebb93e429cdfaf0)   | Hydration when a key or storage provider changes                           |
| `migration-order`   | [Zustand `382d29c`](https://github.com/pmndrs/zustand/tree/382d29c485e67018c06e75ec7235130d0968522c)                            | [#3583](https://github.com/pmndrs/zustand/commit/e33b194cb216f400bd5a54f8e428103d449b1c64)   | Thenable reads, migrations, writes and failure ordering                    |
| `late-dependency`   | [Jotai `9de9377`](https://github.com/pmndrs/jotai/tree/9de9377d10a5ac01388764b89458e2d7091d29d4)                                | [#3391](https://github.com/pmndrs/jotai/commit/9f4992c2e6368f3121694a9330f92c75d45ee602)     | Superseded promises and dependency pruning                                 |
| `nested-notify`     | [Jotai `d8ed488`](https://github.com/pmndrs/jotai/tree/d8ed488ce2c2e67aecb853f73aab4ae34e0fa63d)                                | [#3354](https://github.com/pmndrs/jotai/commit/bc273fd1044d8010b95a2df5a1e9571bb1bd735c)     | Reentrant writes and subscription changes                                  |
| `array-undo`        | [Immer `f64fcb9`](https://github.com/immerjs/immer/tree/f64fcb954af1709f0a8342334e554aa2a0258b48)                               | [#1356](https://github.com/immerjs/immer/commit/7f2fb744f5aaf3f03275335fbbb694c3eef19901)    | Array truncation, regrowth and undo                                        |
| `context-compose`   | [Xstate `374005a`](https://github.com/statelyai/xstate/tree/374005a09a2669e6c13f91e03dad7ca6a5ae39a8/packages/core)             | [#5967](https://github.com/statelyai/xstate/commit/5adbadfaaa142c9c22513475691384a6c5d0b473) | Ordered JSON assignments across parallel regions                           |
| `shared-fetch`      | [TanStack Query `af0e0ef`](https://github.com/TanStack/query/tree/af0e0ef5fc04e9d232fdc3aebd24ffe528b256d7/packages/query-core) | [#12489](https://github.com/TanStack/query/commit/b6576b388f2784839081358fa82744b0aacdeecd)  | Shared requests through successive invalidations                           |

After building, run `node dist/cli.js prepare-upstream` to download the pinned files and reference changes from `raw.githubusercontent.com`. This opt-in command verifies each snapshot against its SHA-256 digest before saving it under `~/.local/share/harness-eval/upstream/`. It does not install dependencies or run package scripts. Planning, replay and reporting require the verified local files and never fetch them automatically.

Run `npm test` after preparation to include the offline replay tests. They check the buggy revisions, partial repairs and reference patches. Without the cache, the replay tests are skipped. If you have only the original three snapshots, run preparation again to add the other nine. To plan 24 trials without sending prompts:

```sh
node dist/cli.js plan --harness pi --model gpt-6.2-sol,gpt-6-luna \
  --effort high --suite upstream --profile controlled --repeat 1 --turns 16 --seconds 300
```

Before a live run, the evaluator checks both revisions of each task. `repo_test` checks the selected package sources with strict TypeScript and runs a public reproduction and a compatibility check. Final grading adds two hidden groups. The evaluator controls event ordering with promises and timer callbacks. It uses independent scenarios based on the upstream regressions, **not** the upstream test runners. The original tests are read-only context. The reference changes stay outside the agent’s repository.

The Immer fixtures declare only the `process.env.NODE_ENV` global they need. This avoids adding Node-specific requirements to standard collection iterators. Existing `@ts-ignore` directives are allowed only with their original following lines. The compiler writes JavaScript only to a fresh temporary directory. The restricted executor reads that output without access to the cache or credentials. The original three-task pilot remains available for report replay. New plans include those three tasks and nine new ones. Do not pool the two revisions or count the repeated tasks as fresh evidence. Several tasks share a library, and models may have seen public fixes. Report per-project results alongside totals rather than treating the 12 bugs as independent samples.

## Compare instructions in Pi

Use `--profile controlled,agents,skills,combined` to test four versions of each prompt in one shuffled run. Review the files **before authorizing a run**. The evaluator sends their text to the provider. It does not load referenced files, install skills, enable discovery or grant extra tools.

| Profile                | Text added before the task                                           |
| ---------------------- | -------------------------------------------------------------------- |
| `controlled` (default) | None                                                                 |
| `agents`               | The checkout’s `AGENTS.md`                                           |
| `skills`               | `skills/typescript-coder/SKILL.md` and `skills/debug-error/SKILL.md` |
| `combined`             | `AGENTS.md` and both skills                                          |

To isolate one skill, use `--profile controlled,typescript-coder` or `--profile controlled,debug-error`. These names select the corresponding `SKILL.md` alone. The existing `personal` profile is **not** the same as `combined`: on Pi it adds only `AGENTS.md` and `typescript-coder`.

After [preparing the upstream tasks](#prepare-upstream-repairs), this command **plans** 144 trials without sending prompts:

```sh
node dist/cli.js plan --harness pi --model gpt-6.2-sol,gpt-6-luna \
  --effort medium,high,xhigh --profile controlled,agents,skills,combined \
  --instructions-at high --suite upstream --repeat 1 --turns 16 --seconds 300
```

The 72 controlled trials compare efforts. The instruction comparison reuses the 24 high-effort controls from **this run** and adds 72 trials at high. For the instruction comparison alone, use `--effort high` (96 trials). Without `--instructions-at`, every selected profile runs at every selected effort (288 trials for three efforts). Check the file lists and prompt-prefix hashes in the plan. The runner stops if the selected text changes before a trial.

## Plan and run a comparison

```sh
node dist/cli.js plan --harness pi,codex --model gpt-6.2-sol,gpt-6-luna \
  --effort high --profile controlled --suite smoke --repeat 1 --seconds 120
```

This plans up to 32 trials. Use `--suite probe` with a single shared model to check connectivity first. Effort accepts a comma-separated selection of `medium,high,xhigh`. Use exact advertised GPT-6 IDs. `--seconds` applies per CLI invocation. Review the printed count, exclusions and manifest **before running**. Every live invocation can consume quota or incur charges, including provider retries. The runner limits trials, not dollars.

- `controlled` supplies the same task to both CLIs without project context or user skills. Built-in system prompts, provider routing and token accounting can still differ.
- `personal` sends the contents of this checkout's `AGENTS.md` with the prompt. Pi also gets `skills/typescript-coder/SKILL.md` to approximate automatic TypeScript guidance. Review those files before sending them. This profile does not execute personal plugins or reproduce a complete interactive session.

To authorize a live run, replace `PLAN_PATH` and `APPROVAL_SHA256` with `path` and `approval` from `plan`:

```sh
node dist/cli.js run --plan PLAN_PATH --approve APPROVAL_SHA256
```

New manifests store the task prompts without private instruction prefixes. The suite revision covers these prompts, the task definitions and the grading specification, including the hidden standard test vectors. The runner sends the saved task prompt with the checked instruction prefix. Reports for legacy runs label prompts reconstructed from local fixtures.

The hash identifies the reviewed manifest. A changed build, catalog, fixture, CLI version or selected instructions requires a new plan. Before each trial, the runner rechecks the selected instructions, evaluator build (including the browser bundles and benchmark files) and the path and contents of the managed Pi entry point or native Codex executable. It uses the checked copy of the Pi tool bridge. These checks do not cover every dependency of the CLI.

If an approval check fails, the runner stops before sending the next prompt and keeps the recorded trials. Each plan runs once, in the shuffled order recorded in the manifest. A blocked or unsupported setting stops further trials for that setting. Interrupt with Ctrl-C to retain partial results.

Unlike Next Shift, Harness Eval measures one CLI invocation per planned trial. The runner never replaces a lost worker or resubmits a failed answer. The Pi tool bridge exits if it loses its connection to the runner. The CLI can still retry provider requests internally. A clean exit alone does not count as a completed answer.

## Read the results

The run directory is `~/.local/share/harness-eval/runs/RUN_ID/`. Keep its contents private. Open **`review.html` first** for anonymous human review. Score each answer using the task rubric. Leave unknown scores blank and unfinished decisions pending. Equal ratings are ties. Download the ratings, then import them with:

```sh
node dist/cli.js report --run RUN_ID --ratings ~/Downloads/ratings.json
```

Import replaces the run's rating set, not its measurements. Omit `--ratings` to rebuild from saved data without contacting a provider. `report.html` works offline. Filter the charts, select a segment or task cell, and expand trial details to see answers, checks and usage. Sorting only reorders evidence rows. It preserves expanded details and simulator settings. `results.jsonl` holds raw outcomes. Per-trial JSON files record measured before/after state and observations for evaluated responses.

**Overview** summarizes the selected trials. Use **Head-to-head** in larger runs to compare two configurations that differ in one setting. Choose **Explore** to focus on one workload, or **Reset** to clear the filters. Filters apply across tabs but never change the full-run conclusion. With JavaScript disabled, all sections appear together.

- **Instructions:** Leave the profile filter open. Compare `controlled → agents` with `skills → combined` to see how adding `AGENTS.md` changed results without and with the skills. Compare `controlled → skills` with `agents → combined` for the reverse question. Each card matches the model, effort, harness, provider, turn budget, task and repetition. Check coverage: timeouts and unconfirmed settings are not failed repairs. Automated pass rates exclude human overrides. Rating changes use only criteria scored on both responses. Select a task cell for evidence. A difference measures the observed results with supplied text, not whether a skill activated automatically.
- **Reasoning:** Leave the effort filter open. Each model block uses the intersection of confirmed, graded task repetitions across its measured levels. Compare rescues (fail → pass) with regressions (pass → fail), latency and estimated cost. Changes are descriptive. [Reasoning effort](https://developers.openai.com/api/docs/guides/reasoning/) is a setting, not measured token usage. Neither time to first text nor output length measures reasoning tokens.
- **Correctness:** Compare task wins, the resampled gap and agreement. Following [Anthropic’s evaluation guide](https://www.anthropic.com/research/demystifying-evals-for-ai-agents), distinguish passing at least once (`pass@k`) from passing every time (`pass^k`). The report counts tasks with all `k` matched repetitions in the selection. Clear the outcome filter before interpreting reliability.
- **Performance:** Set a deadline to count timely passes, or a tolerance to ignore small speed differences. Both times must be available. The deadline denominator includes failed answers. P95 uses rank `ceil(0.95 × count)`. The timeline follows saved record order, not the evidence sort order.
- **Efficiency:** Compare estimated costs and token use for the same tasks, as in [Artificial Analysis’s coding evaluations](https://artificialanalysis.ai/methodology/coding-agents-benchmarking). The frontier marks options that no alternative beats on one measure without losing on the other. Cost per additional pass describes the observed difference, not the price of a retry.
- **Simulator:** Choose a model and effort for each category within one harness. Each strategy uses the same confirmed, graded trials. Weight correctness, speed and savings to see how your preferences affect the scores. Changing filters rebuilds the simulation. Validate a chosen route on separate tasks before relying on it.
- **Evidence:** Inspect checks, submissions, timing and usage. Select a failure count on **Correctness** to jump to the failed submissions and, for tracing tasks, the expected output.

### What the results measure

- Five smoke cases use executable checks: active configuration, pagination, validation behavior, a regression example and preservation of staged and unstaged changes. The runner tests the submitted example before and after applying the proposed fix. This does not prove the model followed a test-first process. Runtime checks do not establish the submitted code's static types or readability.
- Smoke-suite explanation, code review and architecture require human decisions. A human rating can reject a pass but cannot overturn an automated failure or supply a missing grade. A pending review is neither a pass nor a failure. Truncated Pi responses remain ungraded. If the executor cannot start, times out or is interrupted, grading is inconclusive. An invalid submission, a program that throws or incorrect output can still fail a check.
- Pass rate uses graded cases. Passes per start and completion count include operational failures in their denominators. Medians include startup and provider delays for completed calls. Pi cost is an estimate from its price table, not a bill. Unknown cost stays unknown.
- Requested settings are not evidence of effective settings. The matched comparison includes only graded pairs with CLI-reported provider, model and effort, matching the same task and repetition. It resamples task-level differences, not individual repeats. Sorting the evidence does not change the resampled range. Small suites cannot establish a general ranking. Codex JSON may lack the fields needed for confirmation.

## Interpret the full-run comparison

For `standard` with exactly two models and one profile, the HTML report and terminal show one conclusion per harness and effort. Filters change the exploratory charts, never the full-run conclusion. If any planned pair is missing, ungraded, mismatched or unconfirmed, the comparison is inconclusive.

Each task contributes one vote to the model with the higher pass rate across repetitions. Equal rates tie. The report uses an exact two-sided sign test on non-tied tasks, with a Bonferroni adjustment across planned harness and effort combinations. It reports a task advantage only when the adjusted p-value is at most 0.05 and the overall pass-rate difference points the same way. For one comparison, five wins and no losses are insufficient even with many repeats. Six wins and no losses give p = 0.03125. Ties provide no evidence of superiority, and an inconclusive result does not establish equivalence.

This is a fixed set of engineering examples, not a random sample of your work. The test assumes independent task directions under the null; related tasks may violate that assumption. Inspect the failures and the size of the pass-rate difference before switching models.

## Isolation boundary

The signed-in clients need network access and access to their own configuration directories. The adapters disable agent shell tools, external integrations and subagents, use ephemeral sessions, and restrict child execution and access to the checkout. They do not copy a home directory. The personal profile passes selected text explicitly. A separate Node process runs submitted source in a disposable fixture with no provider credentials, network, writes or child-process permission. The trusted Vitest grader sees observations, not executable submissions. Do not use the suite to run arbitrary hostile code or evaluate confidential repositories.
