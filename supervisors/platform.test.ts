import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { checkHost, checkRoot, isolate, temporary, validRoot } from "./platform.ts";

function workspace(t: TestContext) {
  const root = mkdtempSync(join(temporary, "shift-policy-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

if (process.platform === "win32") {
  test("native Windows refuses all supervisors and launcher checks before creating state", async () => {
    assert.throws(checkHost, /WSL2/);
    assert.throws(() => isolate("", {}, process.execPath), /WSL2/);
    for (const worker of ["pi", "claude", "codex", "opencode", "copilot"]) {
      const host = await import(`./next-shift-${worker}/supervisor.ts`);
      const request = { directory: import.meta.dirname, [worker]: process.execPath, fixture: async () => 403 };
      await assert.rejects(async () => worker === "pi" ? host.prepareShift(request)
        : host.runShift(request, new AbortController().signal), /WSL2/);
    }
    for (const file of ["pi/launch", "pi/live", "codex/live", "opencode/live", "copilot/live"]) {
      const target = join(import.meta.dirname, "unused-run");
      const result = spawnSync(process.execPath, [join(import.meta.dirname, `next-shift-${file}.ts`), "check", target],
        { env: { SystemRoot: process.env.SystemRoot }, input: "{}", encoding: "utf8", timeout: 10_000 });
      assert.ifError(result.error);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /WSL2|Hold:/);
      assert(!existsSync(target));
    }
  });
} else {
  test("only private roots and explicit phase paths are accepted", t => {
    const root = workspace(t);
    checkRoot(root);
    for (const path of [".", "..", "a/b", "a/", "a/../b", "a/run", "a\n", "a b"]) {
      assert(!validRoot(`${temporary}/${path}`));
    }
    for (const step of ["preflight", "run"]) {
      const path = join(root, step);
      mkdirSync(path, { mode: 0o700 });
      checkRoot(path, true);
      assert.throws(() => checkRoot(path));
    }
    assert(!validRoot(root + "/other", true));
  });
}

if (process.platform === "darwin") {
  test("macOS still enforces the supplied sandbox profile", t => {
    const root = workspace(t);
    const profile = `(version 1)(allow default)(deny network*)(deny file-write* (subpath "${root}"))`;
    const [program, prefix] = isolate(profile, {}, process.execPath);
    const child = spawnSync(program, [...prefix, "-e", `
      require('node:assert/strict').throws(() => require('node:fs').writeFileSync('denied','x'), { code: 'EPERM' });
    `], { cwd: root, env: {}, encoding: "utf8", timeout: 5000 });
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
    assert(!existsSync(join(root, "denied")));
  });
}

if (process.platform === "linux") {
  // Run without Node permissions to test the OS boundary itself.
  test("Landlock and seccomp deny sibling files, sockets, parent signals and child processes", t => {
    const root = workspace(t);
    const home = join(root, "home");
    mkdirSync(home);
    writeFileSync(join(root, "private"), "outside");
    const [program, prefix] = isolate("", { write: [home] }, process.execPath);
    const child = spawnSync(program, [...prefix, "--input-type=module", "-e", `
      import assert from 'node:assert/strict';
      import { readFileSync, writeFileSync } from 'node:fs';
      import { spawnSync } from 'node:child_process';
      import { createServer } from 'node:net';
      import { once } from 'node:events';
      assert.throws(() => readFileSync('../private'), { code: 'EACCES' });
      assert.throws(() => writeFileSync('../escape', 'x'), { code: 'EACCES' });
      assert.throws(() => process.kill(process.ppid, 0), { code: 'EPERM' });
      assert.equal(spawnSync(process.execPath, ['-v']).error?.code, 'EPERM');
      const server = createServer();
      const failure = once(server, 'error');
      server.listen(0, '127.0.0.1');
      assert.equal((await failure)[0].code, 'EPERM');
      writeFileSync('result', 'ok');
    `], { cwd: home, env: { HOME: home }, encoding: "utf8", timeout: 5000 });
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
    assert.equal(readFileSync(join(home, "result"), "utf8"), "ok");
  });

  test("a native worker requires loopback isolation and can reach only its own gateway", async t => {
    const root = workspace(t);
    async function listen() {
      const server = createServer(socket => socket.end());
      await new Promise<void>((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
      t.after(() => { server.close(); });
      const address = server.address();
      assert(address && typeof address === "object");
      return address.port;
    }
    const port = await listen();
    const other = await listen();
    const [program, prefix] = isolate("", { gateway: port, write: [root] }, process.execPath);
    const child = spawnSync(program, [...prefix, "--input-type=module", "-e", `
      import assert from 'node:assert/strict';
      import { connect } from 'node:net';
      import { once } from 'node:events';
      const allowed = connect(${port}, '127.0.0.1');
      await once(allowed, 'connect');
      allowed.destroy();
      const denied = connect(${other}, '127.0.0.1');
      assert.equal((await once(denied, 'error'))[0].code, 'EACCES');
    `], { cwd: root, env: { HOME: root }, encoding: "utf8", timeout: 5000 });
    assert.ifError(child.error);
    if (Object.keys(networkInterfaces()).some(name => name !== "lo")) {
      assert.equal(child.status, 126);
      assert.match(child.stderr, /loopback-only/);
    } else assert.equal(child.status, 0, child.stderr);
  });
}
