import { execFileSync } from "node:child_process";
import { asset, script } from "./assets.js";
import type { Scenario, Task } from "./cases.js";

// These commits predate removal of Autopilot. Materialize the runtime only on
// demand so shallow checkouts can still run the other suites.
const prefix = "skills/autopilot/runtime";
function git(...args: string[]) {
  try {
    return execFileSync("/usr/bin/git", ["-C", "..", "--no-replace-objects", ...args], {
      encoding: "utf8",
      env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" },
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch (cause) {
    throw Error(
      "Historical suite requires local coding-harness Git objects. Missing or unreadable: " +
        args.find((arg) => arg.includes(":")),
      { cause },
    );
  }
}

function snapshot(commit: string) {
  const tree = `${commit}:${prefix}`;
  const paths = git(
    "ls-tree",
    "-r",
    "--name-only",
    tree,
    "src",
    "delivery",
    "adapters",
    "test",
    "schemas",
    "scripts",
    "package.json",
    "tsconfig.json",
    "tsconfig.test.json",
  )
    .trim()
    .split("\n");
  return Object.fromEntries(paths.map((path) => [path, git("show", `${tree}/${path}`)]));
}

// Map the historical NodeNext .js specifiers to the corresponding TS sources.
// Replace only the process boundary and the tests' temporary fake CLI files.
// No candidate code or command arguments are interpolated into the driver.
function bootstrap(command: string, respond: string, testSource?: string) {
  const io = script("scenarios/historical/io.mjs", {
    COMMAND: JSON.stringify(command),
    RESPOND: respond,
  });
  const loader = testSource
    ? script("scenarios/historical/load.js.inc", { SOURCE: JSON.stringify(testSource) })
    : "";
  return script("scenarios/historical/bootstrap.mjs", { IO: JSON.stringify(io), LOADER: loader });
}

function replay(command: string, path: string, source: string, count: number) {
  // Both pinned fixtures contain a plain script literal, not a shell command.
  const scriptSource = source.split("const args = process.argv.slice(2);\n")[1]?.split("\n`;")[0];
  const titles = Array.from(source.matchAll(/^test\("([^"]+)"/gm), (m) => m[1]);
  if (!scriptSource || scriptSource.includes("${") || titles.length !== count)
    throw Error(`Unexpected historical fixture: ${path}`);
  return {
    driver: script("scenarios/historical/replay.mjs", {
      BOOTSTRAP: bootstrap(command, scriptSource.replaceAll("\\\\n", "\\n"), source),
      PATH: JSON.stringify(path),
    }),
    expected: titles,
  };
}

const github = {
  provider: "github",
  cmd: "gh",
  adapter: "GitHubDeliveryAdapter",
  base: "130639d984b23e03b1281d71457731f95a699d55",
  fix: "4ab36fed877d2418c2703e733c29c4e5980593a7",
  prompt:
    "Retrying a delivery sometimes opens a second pull request while GitHub search is behind. Reconcile using the repository's REST pulls endpoint via gh api repos/{owner}/{name}/pulls --method GET with separate state=all, per_page=100 and page=N fields, starting at page 1. Match both body markers and return the existing number and HTML URL. Stop at a match or a short page. Reject non-array responses with EFFECT_RECONCILIATION_FAILED without creating anything. Preserve the no-match creation path.",
  before: 2,
  after: 3,
};
const gitlab = {
  provider: "gitlab",
  cmd: "glab",
  adapter: "GitLabDeliveryAdapter",
  base: "00056310202e4aca42762c37a39ca972a1e2c95c",
  fix: "8a6492e3cfbd9e5938ef73b8662bce061c8d3c73",
  prompt:
    "A newly opened GitLab merge request cannot be observed until the diff is prepared. Use either nonempty string identity (sha or diff_refs.head_sha). Reject missing identities and conflicting values with EFFECT_RECONCILIATION_FAILED. For conflicts include 'head identities disagree' in the error. Retain approval, merge safeguards and older response support.",
  before: 3,
  after: 5,
};

function scenarios(spec: typeof github): [Scenario, Scenario] {
  const isGitHub = spec.provider === "github";
  const invoke = (respond: string, body: string) =>
    script("scenarios/historical/adapter.mjs", {
      BOOTSTRAP: bootstrap(spec.cmd, respond),
      ADAPTER: spec.adapter,
      PROVIDER: spec.provider,
      BODY: body,
    });
  if (isGitHub) {
    const pulls = asset("scenarios/historical/github/pulls.js.inc");
    return [
      {
        role: "reproduction",
        name: "reported duplicate",
        driver: invoke(
          pulls + asset("scenarios/historical/github/duplicate.js.inc"),
          asset("scenarios/historical/github/create.js.inc"),
        ),
        expected: {
          provider: "github",
          id: "42",
          url: "https://example.invalid/42",
        },
      },
      {
        role: "hidden",
        name: "later page, decoys, missing match and invalid response",
        driver: invoke(
          pulls + asset("scenarios/historical/github/pages.js.inc"),
          asset("scenarios/historical/github/pagination.js.inc"),
        ),
        expected: [
          ["481", 0],
          ["99", 1],
          ["EFFECT_RECONCILIATION_FAILED", 0],
        ],
      },
    ];
  }
  const view = asset("scenarios/historical/gitlab/view.js.inc");
  const observe = asset("scenarios/historical/gitlab/inspect.js.inc");
  return [
    {
      role: "reproduction",
      name: "new merge request without diff refs",
      driver: invoke(view, observe + asset("scenarios/historical/gitlab/open.js.inc")),
      expected: ["abc", true, "open", "main"],
    },
    {
      role: "hidden",
      name: "empty, older and conflicting head fields",
      driver: invoke(view, observe + asset("scenarios/historical/gitlab/heads.js.inc")),
      expected: [
        ["older", true, "merged", "main"],
        ["new", true, "open", "main"],
        "EFFECT_RECONCILIATION_FAILED",
        "EFFECT_RECONCILIATION_FAILED",
        ["ab", true, "closed", "main"],
      ],
    },
  ];
}

type Historical = Task & {
  history: NonNullable<Task["history"]>;
  checks: Scenario[];
};
export const historical: Historical[] = [github, gitlab].map((spec) => {
  const testPath = `test/${spec.provider}-delivery.test.ts`;
  let files: Task["files"] | undefined;
  function checks(): Scenario[] {
    const [issue, extra] = scenarios(spec);
    const regression = git("show", `${spec.fix}:${prefix}/${testPath}`);
    const existing = files?.[testPath] ?? git("show", `${spec.base}:${prefix}/${testPath}`);
    return [
      issue,
      {
        role: "compatibility",
        name: "existing delivery tests",
        ...replay(spec.cmd, testPath, existing, spec.before),
      },
      {
        role: "hidden",
        name: "historical regression tests",
        ...replay(spec.cmd, testPath, regression, spec.after),
      },
      extra,
    ];
  }
  let cached: ReturnType<typeof checks> | undefined;
  return {
    kind: "history",
    id: `history-${spec.provider}`,
    category: "Delivery adapters",
    autonomous: true,
    history: { base: spec.base, fix: spec.fix, path: prefix },
    prompt: spec.prompt,
    allowed: [`delivery/${spec.provider}/index.ts`],
    get files() {
      files ??= snapshot(spec.base);
      return files;
    },
    get checks() {
      cached ??= checks();
      return cached;
    },
    rubric:
      "Reproduce the provider issue, keep the original delivery tests passing, and satisfy the regression and compatibility checks.",
  };
});

// Reference code goes only to disposable preflight and offline test workspaces.
export function referencePatch(task: Historical) {
  const file = task.allowed[0]!;
  return { file, text: git("show", `${task.history.fix}:${prefix}/${file}`) };
}
