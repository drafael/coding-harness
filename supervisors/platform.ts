// Trusted host files, never resolved from the assignment or worker environment.
import { existsSync, lstatSync, realpathSync } from "node:fs";
import { join } from "node:path";

const linux = process.platform === "linux";
export const temporary = linux ? "/tmp" : "/private/tmp";
const helper = join(import.meta.dirname, "linux.py");
export const platformFiles = linux ? [import.meta.filename, helper] : [import.meta.filename];

export function checkHost() {
  if (process.platform === "darwin" && existsSync("/usr/bin/sandbox-exec")) return;
  if (linux && existsSync("/usr/bin/python3") && realpathSync(helper) === helper) return;
  throw new Error("Requires macOS sandbox-exec or a qualified Linux sandbox (including WSL2)");
}

export function validRoot(root: string, phase = false) {
  checkHost();
  if (!root.startsWith(temporary + "/")) return false;
  const [name, step, ...extra] = root.slice(temporary.length + 1).split("/");
  return /^[\w.-]+$/.test(name) && name !== "." && name !== ".." && !extra.length &&
    (phase ? step === "preflight" || step === "run" : step === undefined);
}

export function checkRoot(root: string, phase = false) {
  if (!validRoot(root, phase)) throw new Error(`Expected a private directory under ${temporary}`);
  const info = lstatSync(root);
  if (!info.isDirectory() || info.uid !== process.getuid?.() || (info.mode & 0o077))
    throw new Error("Expected a private directory owned by the caller");
}

type Policy = {
  read?: string[];
  write?: string[];
  gateway?: number;
  serve?: boolean;
  https?: boolean;
  children?: string[];
};

// Both wrappers exec the target in place. The supervisor owns the same PID and process group.
export function isolate(profile: string, policy: Policy, binary: string): [string, string[]] {
  checkHost();
  return linux
    ? ["/usr/bin/python3", ["-ISB", helper, JSON.stringify(policy), binary]]
    : ["/usr/bin/sandbox-exec", ["-p", profile, binary]];
}
