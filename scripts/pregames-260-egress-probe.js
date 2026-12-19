"use strict";

const net = require("node:net");

function verifyBlocked(host, family) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve(result);
    };
    let socket;
    try {
      socket = net.connect({ host, port: 443, family });
    } catch (error) {
      return finish(null, { family, host, blocked: true, reason: error.code || error.message });
    }
    socket.setTimeout(2500, () => {
      socket.destroy();
      finish(null, { family, host, blocked: true, reason: "timeout" });
    });
    socket.once("connect", () => {
      socket.destroy();
      finish(new Error("Unexpected outbound IPv" + family + " connection succeeded to " + host));
    });
    socket.once("error", error => {
      finish(null, { family, host, blocked: true, reason: error.code || error.message });
    });
  });
}

Promise.all([
  verifyBlocked("1.1.1.1", 4),
  verifyBlocked("2606:4700:4700::1111", 6)
]).then(results => {
  if (results.some(result => !result.blocked)) throw new Error("An outbound network probe was not blocked");
  process.stdout.write("OS network namespace blocked IPv4 and IPv6 egress: " + JSON.stringify(results) + "\n");
}).catch(error => {
  process.stderr.write((error.stack || String(error)) + "\n");
  process.exitCode = 1;
});
