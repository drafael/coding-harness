import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { criteria, shuffle } from "./model.js";
import { loadRun } from "./evidence.js";
import { rows, conclusions, type Row } from "./analysis.js";
import { summarize, pairs } from "./statistics.js";
import { levels } from "./comparisons.js";
import { filtersFor, render, type Filter } from "./panels.js";
import { esc, unique } from "./report-format.js";

const dashboardScript = readFileSync(new URL("../dist/report.browser.js", import.meta.url), "utf8");
const reviewScript = readFileSync(new URL("../dist/review.browser.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../report.css", import.meta.url), "utf8");
const policy =
  "default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';base-uri 'none';form-action 'none'";

function page(title: string, body: string, js: string) {
  const heading = esc(title);
  return `<!doctype html><html lang="en">
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="${policy}">
    <title>${heading}</title>
    <style>${css}</style>
    <body>
      <small>HARNESS EVAL / OFFLINE</small>
      <h1>${heading}</h1>
      ${body}
      <script>${js}</script>
    </body>
  </html>`;
}

function filterField(data: Row[], field: Filter) {
  const values = [...new Set(data.map((row) => row[field]))];
  if (field === "effort") {
    const order: readonly string[] = levels;
    values.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  } else {
    values.sort();
  }
  const options = values.map((value) => `<option>${esc(value)}</option>`);
  return `<label>${field}<select name="${field}"><option value="">All</option>${options.join("")}</select></label>`;
}

function pairFilter(data: Row[]) {
  if (new Set(data.map((row) => row.key)).size <= 2) return "";
  const options = pairs(data).map(
    ({ left, right }) =>
      `<option value="${esc(left + "|" + right)}">${esc(left)} vs ${esc(right)}</option>`,
  );
  if (!options.length) return "";
  return `<label>Head-to-head<select name="pair">
    <option value="">All configurations</option>
    ${options.join("")}
  </select></label>`;
}

const tabs = [
  "Overview",
  "Reasoning",
  "Instructions",
  "Correctness",
  "Performance",
  "Efficiency",
  "Simulator",
  "Evidence",
]
  .map(
    (id) =>
      `<button type="button" id="tab-${id}" role="tab" aria-controls="panel-${id}">${id}</button>`,
  )
  .join("");

function suiteDescription(data: Row[], note: string) {
  if (data.some((row) => row.history?.repository) || note.startsWith("upstream · "))
    return "Upstream Pi repairs · pinned package sources · independent offline scenarios, not full upstream suites. Evidence includes repository and revisions. Public fixes may have appeared in training data.";
  if (data.some((row) => row.history) || note.startsWith("historical · "))
    return "Historical Pi repairs · pinned repository snapshots · offline CLI fixtures. Evidence includes base and fix commits. Public fixes may have appeared in training data.";
  if (data.some((row) => row.turns) || note.startsWith("autonomous · "))
    return "Autonomous Pi · scoped repository tools · no shell. Times include tool execution. Usage covers reported assistant turns. Public tests do not establish correctness.";
  return "Closed-book responses · executor-applied changes · no agent shell. Host instructions may differ. Only verified settings qualify for matched comparisons.";
}

function fullRunFindings(findings: string[]) {
  return findings.length
    ? "<section><h2>Full-run comparison · unaffected by filters</h2>" +
        findings.map((f) => "<p>" + esc(f) + "</p>").join("") +
        "<p>Count one win per task with a higher pass rate across repetitions. A lead requires complete coverage, an adjusted two-sided sign-test p ≤ 0.05 and a higher overall pass rate. This describes this task set, not all coding work.</p></section>"
    : "<p>Descriptive results only. This run does not establish a winner.</p>";
}

export function report(data: Row[], note: string, findings: string[] = []) {
  const title = unique(data.map((row) => row.model)).join(" vs. ") || "Coding task comparison";
  const fields = filtersFor(data);
  const controls = fields.map((field) => filterField(data, field)).join("");
  const body = `<p>${esc(note)}</p>
    <p>${suiteDescription(data, note)}</p>
    ${fullRunFindings(findings)}
    <form>
      ${pairFilter(data)}
      ${controls}
      <label>Sort<select name="sort">
        <option value="key">Configuration</option>
        <option value="ms">Time</option>
        <option value="task">Task</option>
      </select></label>
      <button type="reset">Reset</button>
    </form>
    <nav hidden role="tablist" aria-label="Report views">${tabs}</nav>
    <main>${render(data)}</main>`;

  // A response containing a closing script tag must remain data.
  const payload = JSON.stringify(data).replaceAll("<", "\\u003c");
  const trials = `<script type="application/json" id="trials">${payload}</script>`;
  return page(title, body + trials, dashboardScript);
}

function reviewField(name: string, choices: string[], current: string) {
  const options = choices.map((value) => {
    const selected = current === value ? " selected" : "";
    return `<option value="${esc(value)}"${selected}>${esc(value || "N/A")}</option>`;
  });
  return `<label>${esc(name)}<select>${options.join("")}</select></label>`;
}

export function review(data: Row[]) {
  const completed = data.filter((r) => r.observed.status === "completed");
  const body = shuffle(completed)
    .map((row, index) => {
      const rubric = row.rubric;
      const decision = reviewField(
        "Mandatory criteria",
        ["pending", "pass", "fail"],
        row.rating?.decision ?? "pending",
      );
      const scores = criteria.map((name, i) =>
        reviewField(name, ["", "0", "1", "2", "3", "4"], String(row.rating?.scores[i] ?? "")),
      );
      return `<section id="${esc(row.id)}">
      <h2>Response ${index + 1} · ${esc(row.task)}</h2>
      <pre>${esc(row.question)}</pre>
      <p>${esc(rubric)}</p>
      <pre>${esc(row.observed.answer)}</pre>
      ${decision}${scores.join("")}<textarea aria-label="Notes">${esc(row.rating?.notes ?? "")}</textarea>
    </section>`;
    })
    .join("");
  return page(
    "Blind review",
    "<p>0 missing or wrong · 1 major issues · 2 partial · 3 minor issues · 4 fully meets the task. Equal scores are ties. A human pass cannot override a failed check.</p>" +
      body +
      "<button>Download ratings</button>",
    reviewScript,
  );
}
export function generate(folder: string, importPath?: string) {
  const { manifest, results, reviews, note: runNote, fixtures } = loadRun(folder, importPath);
  if (importPath) writeFileSync(join(folder, "ratings.json"), JSON.stringify(reviews, null, 2));
  const data = rows(results, reviews, manifest.snapshot.benchmark?.prompts, fixtures);
  const note =
    manifest.options.suite +
    " · " +
    manifest.id +
    " · " +
    results.length +
    " of " +
    manifest.trials.length +
    " recorded · unstarted: " +
    (manifest.trials.length - results.filter((r) => r.started).length) +
    " · excluded settings: " +
    (manifest.excluded.join("; ") || "none") +
    (manifest.snapshot.benchmark
      ? ""
      : " · Legacy run: task prompts reconstructed from local fixtures.") +
    (runNote ? " · " + runNote : "");
  const findings = conclusions(data, manifest.options);
  for (const line of findings) console.log(line);
  writeFileSync(join(folder, "report.html"), report(data, note, findings));
  writeFileSync(join(folder, "review.html"), review(data));
  console.table(
    summarize(data).map(({ key, passed, graded, completed, median }) => ({
      key,
      passed,
      graded,
      completed,
      median,
    })),
  );
  console.log(join(folder, "report.html"));
}
