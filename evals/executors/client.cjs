const fs = require("node:fs");
const deny = (f) => {
  try {
    f();
    process.exit(2);
  } catch (e) {
    if (!["EPERM", "EACCES"].includes(e.code)) throw e;
  }
};
fs.writeFileSync("../canary", "yes");
deny(() => fs.readFileSync(__GRADER__));
deny(() => fs.writeFileSync("denied", "1"));
deny(() =>
  require("node:child_process").execFileSync("/bin/sh", ["-c", "exit 0"]),
);
