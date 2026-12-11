"use strict";

function createFairRequestScheduler(options = {}) {
  const scopeOrder = Array.isArray(options.scopeOrder) && options.scopeOrder.length
    ? [...new Set(options.scopeOrder.map(String))]
    : ["cloud-alert", "matrix-alert", "high-activity", "default"];
  const minGapMs = Number.isFinite(options.minGapMs) ? Math.max(0, options.minGapMs) : 2000;
  const now = typeof options.now === "function" ? options.now : Date.now;
  const schedule = typeof options.setTimeout === "function" ? options.setTimeout : setTimeout;
  const canStart = typeof options.canStart === "function" ? options.canStart : () => true;
  const getWaitMs = typeof options.getWaitMs === "function" ? options.getWaitMs : () => minGapMs;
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
    const scopes = orderedScopes();
    if (!scopes.some(scope => (queues.get(scope) || []).length > 0)) return "";
    const previousIndex = scopes.indexOf(lastServedScope);
    for (let offset = 1; offset <= scopes.length; offset++) {
      const candidate = scopes[(previousIndex + offset + scopes.length) % scopes.length];
      if ((queues.get(candidate) || []).length > 0) return candidate;
    }
    return "";
  }

  function pump() {
    if (active || timer) return;
    // Do not dequeue and discard queued work when the shared provider budget is
    // exhausted. Keep it pending until the next real request slot is available.
    if (!canStart()) {
      const waitMs = Math.max(1, Number(getWaitMs()) || minGapMs || 1000);
      timer = schedule(() => {
        timer = null;
        pump();
      }, waitMs);
      return;
    }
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
