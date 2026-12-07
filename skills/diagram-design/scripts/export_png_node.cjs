#!/usr/bin/env node
"use strict";

// Optional fallback for the Python CLI; uses only already-installed packages.
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { parseArgs } = require("node:util");

async function main() {
  const { values } = parseArgs({
    options: {
      check: { type: "boolean", default: false },
      source: { type: "string" },
      output: { type: "string" },
      scale: { type: "string", default: "2" },
      browser: { type: "string", multiple: true, default: [] },
    },
  });
  const scale = Number(values.scale);
  if (!Number.isFinite(scale) || scale < 1 || scale > 4) {
    throw new Error("scale must be from 1 through 4");
  }
  const source = values.source && path.resolve(values.source);
  if (!values.check) {
    if (!source || !fs.statSync(source).isFile()) {
      throw new Error("source diagram HTML is required");
    }
    if (path.basename(source) === "index.html" && path.basename(path.dirname(source)) === "assets") {
      throw new Error("Refusing to export the multi-diagram assets/index.html gallery.");
    }
  }

  const roots = [process.cwd(), source ? path.dirname(source) : process.cwd(), __dirname];
  let playwright;
  let packagePath;
  for (const name of ["playwright", "playwright-core", "@playwright/test"]) {
    try {
      packagePath = require.resolve(name, { paths: roots });
      playwright = require(packagePath);
      if (playwright.chromium) break;
    } catch {
      // An unavailable or incompatible package does not block another installed one.
    }
    playwright = undefined;
  }
  if (!playwright) {
    throw new Error(
      "No usable Node.js Playwright package found (playwright, playwright-core, @playwright/test). " +
      "Use an existing project installation or expose one with NODE_PATH; nothing was installed.",
    );
  }

  let browser;
  let description;
  const failures = [];
  for (const executablePath of [undefined, ...values.browser]) {
    try {
      browser = await playwright.chromium.launch(executablePath ? { executablePath } : {});
      description = executablePath || "Playwright-managed Chromium";
      break;
    } catch (error) {
      failures.push(`${executablePath || "managed Chromium"}: ${error.message}`);
    }
  }
  if (!browser) {
    throw new Error("Node.js Playwright found, but no Chromium browser launched:\n" + failures.join("\n"));
  }

  try {
    const diagnostics = `node=${process.execPath}; package=${packagePath}; browser=${description}; version=${browser.version()}`;
    if (values.check) {
      console.log(`Playwright ready: ${diagnostics}`);
      return;
    }
    const output = path.resolve(values.output || source.replace(/\.[^.]*$/, "") + ".png");
    fs.mkdirSync(path.dirname(output), { recursive: true });
    const page = await browser.newPage({ deviceScaleFactor: scale });
    await page.goto(pathToFileURL(source).href + "?motion=static", { waitUntil: "domcontentloaded" });
    try {
      await page.waitForLoadState("networkidle", { timeout: 15000 });
    } catch (error) {
      if (!(error instanceof playwright.errors.TimeoutError)) throw error;
      await page.evaluate("window.stop()");
      await page.waitForTimeout(4000);
      console.error("warning: webfont request stalled - captured with fallback typography; the PNG may not match the intended fonts");
    }
    await page.evaluate("document.fonts.ready");
    if (!(await page.locator("[data-motion-root]").evaluateAll(
      roots => roots.every(root => root.dataset.frame === "static"),
    ))) {
      throw new Error("motion export requires a complete static frame");
    }
    const svg = page.locator("svg").first();
    await svg.evaluate(el => {
      const box = el.viewBox.baseVal;
      if (![box.width, box.height].every(n => Number.isFinite(n) && n > 0)) {
        throw new Error("PNG export requires a nonzero finite viewBox");
      }
      for (const [axis, size] of [["width", box.width], ["height", box.height]]) {
        for (const prefix of ["", "min-", "max-"]) {
          el.style.setProperty(prefix + axis, size + "px", "important");
        }
      }
      for (let ancestor = el.parentElement; ancestor; ancestor = ancestor.parentElement) {
        ancestor.style.setProperty("overflow", "visible", "important");
      }
    });
    await svg.screenshot({ path: output, omitBackground: true });
    console.log(`PNG written to ${output} using ${diagnostics}; scale=${scale}`);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(`export_png: ${error.message}`);
  process.exitCode = 2;
});
