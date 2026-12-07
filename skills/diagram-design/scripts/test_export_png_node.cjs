"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { test } = require("node:test");

const helper = path.join(__dirname, "export_png_node.cjs");

function fixture(t, packageName = "playwright") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "diagram-node-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const packageDir = path.join(root, "node_modules", packageName);
  fs.mkdirSync(packageDir, { recursive: true });
  fs.writeFileSync(path.join(packageDir, "index.js"), `
    const assert = require('node:assert/strict');
    const fs = require('node:fs');
    class TimeoutError extends Error {}
    const properties = {};
    const svg = {
      viewBox: { baseVal: { width: 1280, height: 720 } },
      style: { setProperty(key, value) { properties[key] = value; } },
      parentElement: { style: { setProperty(key, value) { properties[key] = value; } } },
    };
    const browser = {
      version: () => 'test-browser',
      close: async () => fs.writeFileSync(process.env.CLOSED_FILE, 'closed'),
      newPage: async ({ deviceScaleFactor }) => {
        assert.equal(deviceScaleFactor, 1.25);
        return {
          goto: async url => {
            assert.match(url, /diagram%20%231%25.html\\?motion=static$/);
          },
          waitForLoadState: async () => { if (process.env.STALLED) throw new TimeoutError(); },
          waitForTimeout: async () => {},
          evaluate: async () => {},
          locator: selector => selector === '[data-motion-root]' ? {
            evaluateAll: async fn => fn([{ dataset: { frame: process.env.INCOMPLETE ? 'moving' : 'static' } }]),
          } : { first: () => ({
            evaluate: async fn => fn(svg),
            screenshot: async ({ path, omitBackground }) => {
              assert.equal(omitBackground, true);
              assert.equal(properties.width, '1280px');
              assert.equal(properties['min-width'], '1280px');
              assert.equal(properties['max-height'], '720px');
              assert.equal(properties.overflow, 'visible');
              fs.writeFileSync(path, 'test screenshot');
            },
          }) },
        };
      },
    };
    exports.errors = { TimeoutError };
    exports.chromium = {
      launch: async options => {
        if (process.env.NO_BROWSER) throw new Error('no installed browser');
        if (!options.executablePath) throw new Error('managed browser unavailable');
        assert.equal(options.executablePath, 'test-system-browser');
        return browser;
      },
    };
  `);
  const source = path.join(root, "diagram #1%.html");
  const output = path.join(root, "output.png");
  const closed = path.join(root, "closed");
  fs.writeFileSync(source, '<svg viewBox="0 0 1280 720"></svg>');
  return {
    output,
    closed,
    run(args = [], env = {}) {
      return spawnSync(process.execPath, [helper, "--source", source, "--output", output,
        "--scale", "1.25", "--browser", "test-system-browser", ...args], {
        cwd: root,
        env: { ...process.env, NODE_PATH: "", CLOSED_FILE: closed, ...env },
        encoding: "utf8",
        timeout: 10000,
      });
    },
  };
}

test("discovers project Playwright variants and closes the system-browser fallback", t => {
  for (const packageName of ["playwright", "playwright-core", "@playwright/test"]) {
    const subject = fixture(t, packageName);
    const result = subject.run(["--check"]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Playwright ready: node=/);
    assert.match(result.stdout, /browser=test-system-browser/);
    assert.equal(fs.readFileSync(subject.closed, "utf8"), "closed");
    assert.equal(fs.existsSync(subject.output), false);
  }
});

test("exports with exact sizing and cleans up after the stalled-font fallback", t => {
  const subject = fixture(t);
  const result = subject.run([], { STALLED: "1" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /captured with fallback typography/);
  assert.equal(fs.readFileSync(subject.output, "utf8"), "test screenshot");
  assert.equal(fs.readFileSync(subject.closed, "utf8"), "closed");
});

test("missing browsers fail without producing an export", t => {
  const subject = fixture(t);
  const result = subject.run(["--check"], { NO_BROWSER: "1" });
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /no Chromium browser launched/);
  assert.equal(fs.existsSync(subject.output), false);
});

test("incomplete static frames fail without output and still close the browser", t => {
  const subject = fixture(t);
  const result = subject.run([], { INCOMPLETE: "1" });
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /requires a complete static frame/);
  assert.equal(fs.existsSync(subject.output), false);
  assert.equal(fs.readFileSync(subject.closed, "utf8"), "closed");
});
