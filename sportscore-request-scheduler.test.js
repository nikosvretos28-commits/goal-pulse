"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createFairRequestScheduler } = require("./sportscore-request-scheduler");

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test("round-robins pending scopes instead of allowing one scope to drain the queue", async () => {
  const scheduler = createFairRequestScheduler({ minGapMs: 0 });
  const firstGate = deferred();
  const order = [];
  const first = scheduler.run("cloud-alert", async () => {
    order.push("cloud-alert");
    await firstGate.promise;
  });
  const rest = [];
  for (const scope of ["cloud-alert", "cloud-alert", "matrix-alert", "matrix-alert",
    "high-activity", "high-activity", "default", "default"]) {
    rest.push(scheduler.run(scope, async () => { order.push(scope); }));
  }
  firstGate.resolve();
  await Promise.all([first, ...rest]);
  assert.deepEqual(order, [
    "cloud-alert", "matrix-alert", "high-activity", "default",
    "cloud-alert", "matrix-alert", "high-activity", "default", "cloud-alert"
  ]);
});

test("an idle scope does not reserve capacity or block the only active scope", async () => {
  const scheduler = createFairRequestScheduler({ minGapMs: 0 });
  const order = [];
  await scheduler.run("default", async () => order.push("default"));
  await scheduler.run("default", async () => order.push("default"));
  assert.deepEqual(order, ["default", "default"]);
});

test("uses the shared pacing interval between scopes", async () => {
  let clock = 1000;
  const scheduled = [];
  const scheduler = createFairRequestScheduler({
    minGapMs: 2000,
    now: () => clock,
    setTimeout: (callback, delay) => {
      scheduled.push({ callback, delay });
      return scheduled.length;
    }
  });
  const first = scheduler.run("cloud-alert", async () => "first");
  await Promise.resolve();
  assert.equal(await first, "first");
  const second = scheduler.run("default", async () => "second");
  await Promise.resolve();
  assert.equal(scheduled[0].delay, 2000);
  clock += 2000;
  scheduled[0].callback();
  assert.equal(await second, "second");
});

test("failed requests release the scheduler for the next scope", async () => {
  const scheduler = createFairRequestScheduler({ minGapMs: 0 });
  const failed = scheduler.run("cloud-alert", async () => { throw new Error("provider failure"); });
  const next = scheduler.run("default", async () => "continued");
  await assert.rejects(failed, /provider failure/);
  assert.equal(await next, "continued");
});


test("keeps queued work pending while the shared provider budget is exhausted", async () => {
  let available = false;
  let clock = 1000;
  const scheduled = [];
  const order = [];
  const scheduler = createFairRequestScheduler({
    minGapMs: 0,
    now: () => clock,
    canStart: () => available,
    getWaitMs: () => 60000,
    setTimeout: (callback, delay) => {
      scheduled.push({ callback, delay });
      return scheduled.length;
    }
  });
  const pending = scheduler.run("default", async () => { order.push("served"); });
  await Promise.resolve();
  assert.equal(order.length, 0);
  assert.equal(scheduler.getState().pendingByScope.default, 1);
  assert.equal(scheduled[0].delay, 60000);
  available = true;
  clock += 60000;
  scheduled[0].callback();
  await pending;
  assert.deepEqual(order, ["served"]);
});

test("rechecks the shared provider budget before dispatching each queued scope", async () => {
  let available = true;
  const order = [];
  const scheduler = createFairRequestScheduler({
    minGapMs: 0,
    canStart: () => available,
    getWaitMs: () => 1000
  });
  const first = scheduler.run("cloud-alert", async () => {
    order.push("cloud-alert");
    available = false;
  });
  const second = scheduler.run("default", async () => order.push("default"));
  await first;
  await Promise.resolve();
  assert.deepEqual(order, ["cloud-alert"]);
  assert.equal(scheduler.getState().pendingByScope.default, 1);
  available = true;
  // Trigger the scheduler's pending availability check without changing its queue.
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual(order, ["cloud-alert", "default"]);
  await second;
});
