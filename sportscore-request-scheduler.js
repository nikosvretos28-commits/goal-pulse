"use strict";

function createFairRequestScheduler(options = {}) {
  const scopeOrder = Array.isArray(options.scopeOrder) && options.scopeOrder.length
    ? [...new Set(options.scopeOrder.map(String))]
    : ["cloud-alert", "matrix-alert", "high-activity", "default"];
  const minGapMs = Number.isFinite(options.minGapMs) ? Math.max(0, options.minGapMs) : 2000;
  const now = typeof options.now === "function" ? options.now : Date.now;
  const schedule = typeof options.setTimeout === "function" ? options.setTimeout : setTimeout;
  const queues = new Map();
  let active = false;
  let timer = null;
  let lastStartedAt = 0;
  let lastServedScope = "";

  function orderedScopes() {
    const extras = [...queues.keys()].filter(scope => !scopeOrder.includes(scope)).sort();
    return [...scopeOrder, ...extras];
  }

  function nextScope() {
    const available = orderedScopes().filter(scope => (queues.get(scope) || []).length > 0);
    if (!available.length) return "";
    const previousIndex = available.indexOf(lastServedScope);
    return available[(previousIndex + 1 + available.length) % available.length];
  }

  function pump() {
    if (active || timer) return;
    const scope = nextScope();
    if (!scope) return;
    const waitMs = lastStartedAt ? Math.max(0, minGapMs - (now() - lastStartedAt)) : 0;
    if (waitMs > 0) {
      timer = schedule(() => {
        timer = null;
        pump();
      }, waitMs);
      return;
    }

    const queue = queues.get(scope);
    const entry = queue.shift();
    if (!queue.length) queues.delete(scope);
    lastServedScope = scope;
    lastStartedAt = now();
    active = true;
    Promise.resolve().then(entry.task).then(entry.resolve, entry.reject).finally(() => {
      active = false;
      pump();
    });
  }

  return {
    run(scopeValue, task) {
      if (typeof task !== "function") return Promise.reject(new TypeError("A request task is required"));
      const scope = String(scopeValue || "default");
      return new Promise((resolve, reject) => {
        if (!queues.has(scope)) queues.set(scope, []);
        queues.get(scope).push({ task, resolve, reject });
        pump();
      });
    },
    getState() {
      return {
        active,
        lastServedScope,
        pendingByScope: Object.fromEntries([...queues.entries()].map(([scope, queue]) => [scope, queue.length]))
      };
    },
    clear(error = new Error("SportScore request scheduler cleared")) {
      if (timer) clearTimeout(timer);
      timer = null;
      for (const queue of queues.values()) {
        for (const entry of queue) entry.reject(error);
      }
      queues.clear();
    }
  };
}

module.exports = { createFairRequestScheduler };
