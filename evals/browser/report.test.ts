import { test, expect } from "vitest";
import { chromium } from "playwright-core";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { rows } from "../src/analysis.js";
import { report, review } from "../src/report.js";
import { empty, ratings, type Result } from "../src/model.js";

const hostile = "</script><img src=x onerror=alert(1)>";

function completedTrial(): Result {
  return {
    task: "page",
    category: "Implementation",
    id: randomUUID(),
    harness: "pi",
    provider: "openai-codex",
    model: "gpt-6-luna",
    effort: "high",
    repeat: 1,
    profile: "controlled",
    grade: "passed",
    started: true,
    checks: ["check"],
    changed: [],
    observed: {
      ...empty(),
      status: "completed",
      answer: hostile,
      ms: 5,
      cost: 0.2,
    },
  };
}

test("standalone blind review downloads ratings without disclosing the model", async () => {
  const temp = mkdtempSync(join(tmpdir(), "review-"));
  const chrome = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const trial = completedTrial();
    const path = join(temp, "review.html");
    const html = review(rows([trial], {}));
    expect(html).not.toContain(trial.model);
    writeFileSync(path, html);
    const page = await chrome.newPage({ offline: true });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (request.url() !== pathToFileURL(path).href) errors.push(request.url());
    });
    await page.goto(pathToFileURL(path).href);
    expect(await page.locator("img").count()).toBe(0);
    expect(await page.locator("section").innerText()).toContain(hostile);
    await page.getByLabel("Mandatory criteria").selectOption("pass");
    await page.getByLabel("accuracy").selectOption("0");
    await page.getByLabel("evidence").selectOption("4");
    await page.getByLabel("Notes").fill(hostile);
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download ratings" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe("ratings.json");
    const saved = JSON.parse(readFileSync(await download.path(), "utf8"));
    expect(ratings.parse(saved)).toEqual({
      [trial.id]: { decision: "pass", scores: [0, null, null, null, 4], notes: hostile },
    });
    expect(errors).toEqual([]);
  } finally {
    await chrome.close();
    rmSync(temp, { recursive: true, force: true });
  }
}, 20000);

test("offline report, malicious text, keyboard filtering and static fallback", async () => {
  const temp = mkdtempSync(join(tmpdir(), "charts-"));
  const chrome = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const r = completedTrial();
    const path = join(temp, "only.html");
    writeFileSync(
      path,
      report(
        rows(
          [
            r,
            {
              ...r,
              id: randomUUID(),
              grade: "failed",
              model: "gpt-6.2-sol",
              observed: { ...r.observed, cost: null },
            },
          ],
          {},
        ),
        "Synthetic test",
      ),
    );
    for (const javaScriptEnabled of [true, false]) {
      const page = await chrome.newPage({ offline: true, javaScriptEnabled });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (request) => {
        if (request.url() !== pathToFileURL(path).href) errors.push(request.url());
      });
      await page.goto(pathToFileURL(path).href);
      expect(errors).toEqual([]);
      expect(await page.locator("img").count()).toBe(0);
      const visit = async (name: string) => {
        if (javaScriptEnabled) await page.getByRole("tab", { name }).click();
      };
      expect(await page.getByText("Unknown", { exact: true }).count()).toBe(1);
      await visit("Performance");
      expect(await page.getByRole("img", { name: /Completion times/ }).count()).toBe(2);
      await visit("Efficiency");
      expect(await page.getByRole("img", { name: /Estimated USD/ }).count()).toBe(1);
      await visit("Correctness");
      expect(await page.getByText(/No eligible pairs/).count()).toBe(1);
      await visit("Efficiency");
      expect(await page.locator("main").innerText()).toContain("2 trials");
      expect(await page.locator("main").innerText()).toContain("1 configuration omitted");
      await visit("Overview");
      const drill = page.locator(".bar button.passed");
      if (javaScriptEnabled) {
        await drill.focus();
        await page.keyboard.press("Enter");
        expect(await page.locator("main").innerText()).toContain("1 trial");
        expect(await page.locator("summary:focus").count()).toBe(1);
        await page.selectOption('[name="model"]', "gpt-6.2-sol");
        expect(await page.locator("main").innerText()).toContain("No matching");
        await page.getByText("Reset", { exact: true }).click();
        await page.locator("summary").nth(1).waitFor();
        expect(await page.locator("summary").count()).toBe(2);
      }
      await page.locator("summary").first().click();
      expect(await page.locator("main").innerText()).toContain(hostile);
      expect(errors).toEqual([]);
      await page.close();
    }
  } finally {
    await chrome.close();
    rmSync(temp, { recursive: true, force: true });
  }
}, 20000);

test("instructions isolate profile changes, raw grades and paired blind scores offline", async () => {
  const temp = mkdtempSync(join(tmpdir(), "profiles-"));
  const chrome = await chromium.launch({ channel: "chrome" });
  try {
    const trial = (profile: Result["profile"], repeat: number, grade: Result["grade"]): Result => ({
      task: "query-gc",
      category: "Cache",
      repeat,
      profile,
      grade,
      harness: "pi",
      turns: 16,
      model: "gpt-6-luna",
      provider: "openai-codex",
      effort: "high",
      id: randomUUID(),
      started: true,
      checks: [],
      changed: [],
      behavior: { passed: grade === "passed" ? 4 : 3, total: 4 },
      observed: {
        ...empty(),
        model: "gpt-6-luna",
        provider: "openai-codex",
        effort: "high",
        status: "completed",
        cost: profile === "agents" ? null : 1,
        ms: 1000,
      },
    });
    const control = trial("controlled", 1, "failed"),
      improved = trial("agents", 1, "passed");
    const mismatch = trial("agents", 4, "passed");
    mismatch.observed.effort = "medium";
    const timeout = trial("agents", 5, "inconclusive");
    timeout.observed.status = "timeout";
    delete timeout.behavior;
    const other = trial("controlled", 6, "failed");
    other.effort = other.observed.effort = "xhigh";
    const data = rows(
      [
        control,
        improved,
        trial("controlled", 2, "passed"),
        trial("agents", 2, "failed"),
        trial("controlled", 3, "failed"),
        trial("agents", 3, "failed"),
        trial("controlled", 4, "failed"),
        mismatch,
        trial("controlled", 5, "passed"),
        timeout,
        other,
        trial("agents", 6, "passed"),
        trial("skills", 1, "failed"),
        trial("combined", 1, "passed"),
      ],
      {
        [control.id]: {
          decision: "pending",
          scores: [0, 4, null, null, 2],
          notes: "",
        },
        [improved.id]: {
          decision: "fail",
          scores: [3, 3, 4, null, 2],
          notes: "",
        },
      },
    );
    const path = join(temp, "instructions.html");
    writeFileSync(path, report(data, "Scripted example"));
    const page = await chrome.newPage({
      offline: true,
      viewport: { width: 390, height: 850 },
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path).href);
    const tab = page.getByRole("tab", { name: "Instructions" });
    await tab.click();
    const panel = page.locator("#panel-Instructions");
    const cards = panel.locator("article");
    expect(await cards.count()).toBe(5);
    const card = cards.filter({ hasText: "controlled → agents" });
    const content = await card.innerText();
    for (const phrase of [
      "Add AGENTS.md",
      "5/6 → 4/6",
      "3/6 automatically graded pairs",
      "1 improved",
      "1 unchanged",
      "1 regressed",
      "10/12 → 10/12",
      "$3 → unknown",
      "+3.00 · 1/3 rated pairs",
      "-1.00 · 1/3 rated pairs",
      "0.00 · 1/3 rated pairs",
    ])
      expect(content).toContain(phrase);
    expect(content).not.toContain("relevance");
    expect(await cards.filter({ hasText: "skills → combined" }).innerText()).toContain(
      "Higher pass rate: 0/1 → 1/1",
    );
    expect(await panel.innerText()).toContain("timeout");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.selectOption('[name="outcome"]', "failed");
    expect(await panel.innerText()).toContain("Clear the outcome");
    await page.selectOption('[name="outcome"]', "");
    await page.selectOption('[name="profile"]', "controlled");
    expect(await panel.innerText()).toContain("A single profile cannot show an effect");
    await page.getByRole("button", { name: "Reset" }).click();
    await panel.locator('button[data-key$="agents"]').first().click();
    expect(await page.locator("#panel-Evidence details[open]").innerText()).toContain("AGENTS.md");
    expect(errors).toEqual([]);
  } finally {
    await chrome.close();
    rmSync(temp, { recursive: true, force: true });
  }
}, 20000);

test("effort comparisons and routing use only shared verified repetitions", async () => {
  const chrome = await chromium.launch({ channel: "chrome" });
  try {
    const trial = (
      effort: Result["effort"],
      task: string,
      grade: Result["grade"],
      ms: number,
    ): Result => ({
      task,
      category: task === "csv" ? "Parsing" : "Code tracing",
      grade,
      effort,
      model: "gpt-6-luna",
      provider: "openai-codex",
      profile: "controlled",
      repeat: 1,
      harness: "pi",
      started: true,
      id: randomUUID(),
      checks: [],
      changed: [],
      observed: {
        ...empty(),
        model: "gpt-6-luna",
        effort,
        provider: "openai-codex",
        status: "completed",
        ms,
        firstMs: ms / 2,
        cost: ms / 10000,
        reasoning: effort === "xhigh" ? null : ms / 10,
      },
    });
    const unconfirmed = trial("xhigh", "binary", "passed", 100000);
    unconfirmed.observed.effort = null;
    const data = rows(
      [
        trial("high", "csv", "passed", 2000),
        trial("high", "close", "passed", 4000),
        trial("medium", "close", "failed", 1000),
        trial("medium", "csv", "passed", 1000),
        trial("xhigh", "close", "passed", 6000),
        trial("xhigh", "csv", "failed", 6000),
        trial("medium", "binary", "passed", 100000),
        trial("high", "binary", "passed", 100000),
        unconfirmed,
      ],
      {},
    );
    const page = await chrome.newPage({ offline: true });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setContent(report(data, "Synthetic effort sweep"));
    await page.getByRole("tab", { name: "Overview" }).press("ArrowRight");
    const panel = page.getByRole("tabpanel");
    const text = await panel.innerText();
    expect(text).toContain("6 of 9 selected records used");
    expect(text).toContain(
      "medium → high · 1 fail → pass, 0 pass → fail · +50 pp · median time +2 s · cost +$0.4",
    );
    expect(text).toContain("high → xhigh · 0 fail → pass, 1 pass → fail · −50 pp");
    expect(
      await panel
        .getByRole("article")
        .filter({ hasText: "Median reasoning tokens" })
        .getByRole("strong")
        .allTextContents(),
    ).toEqual(["100", "300", "Unknown"]);
    await page.getByRole("tab", { name: "Simulator" }).click();
    await panel.getByLabel("Parsing").selectOption({ label: "pi · gpt-6-luna · medium" });
    await panel.getByLabel("Code tracing").selectOption({ label: "pi · gpt-6-luna · high" });
    const route = panel.getByRole("row").filter({ hasText: "Your route" });
    expect(await route.getByRole("cell").allTextContents()).toEqual([
      "2/2 · 100%",
      "2.5 s",
      "$0.5",
      expect.any(String),
    ]);
    await panel.getByRole("slider", { name: /Speed/ }).press("Home");
    await panel.getByRole("slider", { name: /Savings/ }).press("Home");
    expect(await route.getByRole("cell").last().innerText()).toBe("100.0");
    await page.getByRole("tab", { name: "Evidence" }).click();
    await panel.locator("summary").first().click();
    const open = panel.locator("details[open]");
    const beforeSort = await open.innerText();
    await page.getByLabel("Sort").selectOption("task");
    expect(await open.innerText()).toBe(beforeSort);
    const tasks = await panel.locator("tbody tr td:first-child").allTextContents();
    expect(tasks).toEqual(tasks.toSorted());
    await page.getByRole("tab", { name: "Simulator" }).click();
    expect(await route.getByRole("cell").last().innerText()).toBe("100.0");
    expect(await panel.getByRole("slider", { name: /Speed/ }).inputValue()).toBe("0");
    await page.getByLabel("Head-to-head").selectOption({ index: 1 });
    await page.getByRole("tab", { name: "Performance" }).click();
    await panel.getByRole("slider", { name: /Treat gaps/ }).press("End");
    expect(await panel.locator(".bin b").allTextContents()).toEqual(["0", "0", "3", "0", "0"]);
    expect(errors).toEqual([]);
  } finally {
    await chrome.close();
  }
}, 20000);

test("matched charts show gaps and shared timings, with keyboard drill-down and reset", async () => {
  const temp = mkdtempSync(join(tmpdir(), "matched-"));
  const chrome = await chromium.launch({ channel: "chrome" });
  try {
    const trial = (
      model: string,
      task: string,
      repeat: number,
      ms: number | null,
      grade: "passed" | "failed" = "passed",
    ): Result => ({
      task,
      repeat,
      model,
      grade,
      id: randomUUID(),
      category: task === "close" ? "Code tracing" : "Parsing",
      harness: "pi",
      provider: "openai-codex",
      effort: "high",
      profile: "controlled",
      started: true,
      checks: [],
      changed: [],
      observed: {
        ...empty(),
        status: "completed",
        model,
        provider: "openai-codex",
        effort: "high",
        ms,
        cost: model === "gpt-6-luna" ? 0.1 : 0.3,
        output: 120,
        input: repeat === 2 ? null : 400,
      },
    });
    const a = "gpt-6-luna",
      b = "gpt-6.2-sol";
    const data = rows(
      [
        trial(a, "close", 1, 1000, "failed"),
        trial(b, "close", 1, 2000),
        trial(a, "close", 2, 9000),
        trial(b, "close", 2, null),
        trial(a, "csv", 1, 5000),
        trial(b, "csv", 1, 4000),
      ],
      {},
    );
    const path = join(temp, "matched.html");
    writeFileSync(path, report(data, "Synthetic", ["Fixed verdict"]));
    for (const javaScriptEnabled of [false, true]) {
      const page = await chrome.newPage({
        offline: true,
        javaScriptEnabled,
        viewport: { width: 390, height: 840 },
      });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(pathToFileURL(path).href);
      const main = page.getByRole("main");
      const visit = async (name: string) => {
        if (javaScriptEnabled) await page.getByRole("tab", { name }).click();
        return main.innerText();
      };
      expect(await main.innerText()).toContain("3.0× cost ratio");
      const correctness = await visit("Correctness");
      expect(correctness).toContain("includes a tie");
      expect(correctness).toContain("#1 ✕");
      expect(correctness).toContain("#2 ✓");
      expect(correctness).toContain("At least once: 1/1 · Every time: 0/1");
      expect(await visit("Efficiency")).toContain("$0.6 per extra pass");
      const tokens = main.getByRole("article").filter({ hasText: "tokens per pass" });
      expect(await tokens.getByRole("strong").allTextContents()).toEqual([
        "Unknown",
        "Unknown",
        "180",
        "120",
      ]);
      expect(correctness).toContain("1 tied");
      expect(correctness).toContain("gpt-6.2-sol +50.0 pp");
      expect(await visit("Reasoning")).toContain("No effort comparison is possible");
      const contents = await visit("Performance");
      expect(contents).toContain("P95 5.00 s");
      expect(contents).toContain("gpt-6-luna (solid) 1/2");
      expect(contents).toContain("gpt-6.2-sol (dashed) 2/2");
      expect(contents).toContain("2 of 3 matched pairs");
      expect(contents).toContain("gpt-6-luna by 1.00 s");
      expect(contents).toContain("gpt-6.2-sol by 1.00 s");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      if (javaScriptEnabled) {
        const slider = page.getByRole("slider", { name: /Deadline/ });
        await slider.press("ArrowLeft");
        expect(await main.innerText()).toContain("gpt-6-luna (solid) 0/2");
        expect(await main.innerText()).toContain("gpt-6.2-sol (dashed) 2/2");
        await slider.press("Home");
        expect(await main.innerText()).toContain("gpt-6.2-sol (dashed) 0/2");
        await visit("Overview");
        await page.getByRole("button", { name: "Explore TypeScript implementation" }).click();
        expect(await main.innerText()).toContain("Both passed 1/1");
        expect(await visit("Efficiency")).toContain("for the same number of passes");
        await page.getByRole("button", { name: "Reset" }).click();
        await visit("Performance");
        await page.getByRole("button", { name: "Code tracing", exact: true }).press("Enter");
        expect(errors).toEqual([]);
        expect(await main.innerText()).toContain("4 trials");
        expect(await visit("Correctness")).not.toContain("1 tied");
        expect(await page.getByText("Fixed verdict").isVisible()).toBe(true);
        await page.getByRole("button", { name: "close", exact: true }).press("Enter");
        expect(await page.locator("summary:focus").count()).toBe(1);
        await page.getByRole("button", { name: "Reset" }).click();
        await visit("Correctness");
        await page.getByText("1 tied", { exact: true }).waitFor();
        expect(await page.locator("summary").count()).toBe(6);
        await page.getByRole("button", { name: "close · 1 failed" }).click();
        expect(await page.locator("summary").count()).toBe(1);
        expect(await main.innerText()).toContain("Expected output:");
        await visit("Performance");
        expect(await slider.count()).toBe(0);
      }
      expect(errors).toEqual([]);
      await page.close();
    }
  } finally {
    await chrome.close();
    rmSync(temp, { recursive: true, force: true });
  }
}, 20000);
