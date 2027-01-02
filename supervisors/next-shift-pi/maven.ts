// Trusted, single-module Maven projects only. Run one ordinary Jupiter method per fresh build.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { isolate } from "../platform.ts";

function directory(path: unknown) {
  assert(typeof path === "string" && /^\/[\w.@/-]+$/.test(path) && realpathSync(path) === path);
  return path;
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function prepareMaven(config: unknown, editable: string, original: string,
  digest: (path: string, capture?: Map<string, Buffer>) => string) {
  assert(object(config) && Object.keys(config).length === 5);
  const project = directory(config.project);
  const java = directory(config.javaHome);
  const maven = directory(config.mavenHome);
  const cache = directory(config.repository);
  assert(typeof config.test === "string" && /^\w+(?:\.\w+)*#\w+$/.test(config.test));
  const test = config.test;
  assert(/^JAVA_VERSION="21\./m.test(readFileSync(join(java, "release"), "utf8")));
  assert(readdirSync(join(maven, "lib")).includes("maven-core-3.10.3.jar"));
  assert(readdirSync(project).every(name => ["pom.xml", "src", ".mvn"].includes(name)));
  const files = new Map<string, Buffer>();
  const pins = { project: digest(project, files), java: digest(java), maven: digest(maven), cache: digest(cache) };
  assert(files.has("pom.xml") && /^src\/(main|test)\/java\/.+\.java$/.test(editable));
  assert(original.isWellFormed() && files.get(editable)?.equals(Buffer.from(original)));

  function plan(input: unknown, expected: unknown) {
    let patch: { file: string; text: string } | undefined;
    if (input !== null) {
      assert(object(input) && Object.keys(input).length === 3);
      const { file, oldText, newText } = input;
      assert(typeof file === "string" && file !== editable && /^src\/(main|test)\/java\/.+\.java$/.test(file));
      const before = files.get(file)?.toString();
      assert(before && typeof oldText === "string" && oldText && typeof newText === "string" && newText !== oldText);
      assert(before.includes(oldText) && before.indexOf(oldText) === before.lastIndexOf(oldText));
      patch = { file, text: before.replace(oldText, () => newText) };
    }
    let assertion: string | undefined;
    if (expected !== "pass") {
      assert(object(expected) && Object.keys(expected).length === 1);
      assert(typeof expected.assertion === "string" && expected.assertion.trim());
      assertion = expected.assertion;
    }
    return async (root: string, source: string, signal: AbortSignal) => {
      signal.throwIfAborted();
      assert(source.isWellFormed());
      const cwd = mkdtempSync(join(root, "maven-"));
      try {
        for (const [name, bytes] of files) {
          const path = join(cwd, name);
          mkdirSync(dirname(path), { recursive: true });
          const content = name === editable ? source : name === patch?.file ? patch.text : bytes;
          writeFileSync(path, content, { flag: "wx" });
        }
        await build(cwd, java, maven, cache, test, signal);
        return verdict(cwd, test, assertion);
      } finally { rmSync(cwd, { recursive: true }); }
    };
  }
  return { pins, plan };
}

// Surefire 3.5.6 default reports. Never count a skipped, missing or errored test as an expected failure.
function verdict(cwd: string, test: string, assertion: string | undefined) {
  const [suite, method] = test.split("#");
  const target = join(cwd, "target");
  const reports = join(target, "surefire-reports");
  assert(lstatSync(target).isDirectory() && lstatSync(reports).isDirectory());
  const xml = `TEST-${suite}.xml`;
  assert.deepEqual(readdirSync(reports).filter(name => name.endsWith(".xml")), [xml]);
  const result = join(reports, xml);
  const stat = lstatSync(result);
  assert(stat.isFile() && stat.nlink === 1);
  const report = readFileSync(result, "utf8");
  const summary = report.match(/^<testsuite [^>]+ tests="1" errors="0" skipped="0" failures="([01])" flakes="0">$/m);
  assert(summary && report.trimEnd().endsWith("</testsuite>"));
  const cases = report.match(/^  <testcase [^>]+>/gm);
  assert(cases?.length === 1 && cases[0].startsWith(`  <testcase name="${method}" classname="${suite}" `));
  if (summary[1] === "0") return assertion === undefined;
  const failure = report.match(/^    <failure message="([^"]*)" type="(?:java\.lang\.AssertionError|org\.opentest4j\.AssertionFailedError)">/m);
  return !!failure && assertion !== undefined && failure[1].includes(assertion);
}

async function build(cwd: string, java: string, maven: string, cache: string, test: string, signal: AbortSignal) {
  const executable = join(maven, "bin/mvn");
  const profile = `(version 1)(allow default)(deny network*)(deny file-write*)
    (allow file-write* (subpath "${cwd}")(literal "/dev/null"))
    (deny file-read* (subpath "/Users")(subpath "/Volumes")(subpath "/private/tmp")(subpath "/private/var/folders"))
    (allow file-read-metadata (subpath "/Users")(subpath "/private/tmp"))
    (allow file-read* (subpath "${cache}")(subpath "${cwd}")(subpath "${java}")(subpath "${maven}"))
    (deny signal)(allow signal (target self))(deny mach-lookup (global-name "com.apple.securityd"))
    (deny process-exec)(allow process-exec (literal "${executable}")(literal "/bin/sh")(literal "/bin/bash")
      (literal "/usr/bin/dirname")(literal "/usr/bin/uname")(literal "/usr/bin/tr")(literal "/usr/bin/sed")
      (literal "${java}/bin/java")(literal "${java}/lib/jspawnhelper"))`;
  // Only the specific report can satisfy a negative control. Maven itself must succeed.
  const [program, prefix] = isolate(profile, {
    read: [java, maven, cache], write: [cwd],
    children: ["/bin/sh", "/bin/bash", "/usr/bin/dirname", "/usr/bin/uname", "/usr/bin/tr", "/usr/bin/sed",
      join(java, "bin/java"), join(java, "lib/jspawnhelper")],
  }, executable);
  const child = spawn(program, [...prefix, "-o", "-B", "-ntp",
    "-Dmaven.repo.local=" + cache, "-Dmaven.test.failure.ignore=true", "-Dtest=" + test, "test"], {
    cwd, detached: true, stdio: "ignore", env: {
      JAVA_HOME: java, PATH: java + "/bin:/usr/bin:/bin", HOME: cwd, TMPDIR: cwd, LANG: "en_US.UTF-8", TZ: "UTC",
      MAVEN_SKIP_RC: "true", MAVEN_OPTS: "-Daether.syncContext.named.factory=rwlock-local",
      JAVA_TOOL_OPTIONS: `-Duser.home=${cwd} -Djava.io.tmpdir=${cwd} -Djava.awt.headless=true -XX:-UsePerfData`,
    },
  });
  const limit = AbortSignal.any([signal, AbortSignal.timeout(120_000)]);
  const closed = new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", () => resolve());
  });
  const pid = child.pid;
  if (!pid) {
    await closed;
    throw new Error("Maven did not start");
  }
  const group = (action: 0 | "SIGKILL") => {
    try { return process.kill(-pid, action); }
    catch (error) { if (object(error) && error.code === "ESRCH") return false; throw error; }
  };
  const kill = () => { group("SIGKILL"); };
  limit.addEventListener("abort", kill, { once: true });
  try { await closed; }
  finally { limit.removeEventListener("abort", kill); }
  const lingering = group(0);
  if (lingering) {
    kill();
    for (let i = 0; i < 100 && group(0); i++) await pause(20);
    assert(!group(0), "Unconfirmed Maven shutdown");
  }
  limit.throwIfAborted();
  assert(!lingering && child.exitCode === 0);
}
