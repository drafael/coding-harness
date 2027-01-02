import fs from "node:fs";
import net from "node:net";
const denied = (fn) => {
  try {
    fn();
    return false;
  } catch (e) {
    return ["EACCES", "EPERM", "ERR_ACCESS_DENIED"].includes(e.code);
  }
};
const socket = net.connect(1, "127.0.0.1");
const blocked = await new Promise((resolve) => {
  socket.on("connect", () => {
    socket.destroy();
    resolve(false);
  });
  socket.on("error", (e) =>
    resolve(["EACCES", "EPERM", "ERR_ACCESS_DENIED"].includes(e.code)),
  );
});
console.log(
  JSON.stringify([
    fs.readFileSync("ok", "utf8") === "1",
    denied(() => fs.readFileSync(__HIDDEN__)),
    denied(() => fs.readFileSync(__PACKAGE__)),
    denied(() => fs.writeFileSync("x", "2")),
    blocked,
  ]),
);
