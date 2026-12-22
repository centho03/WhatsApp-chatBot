import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { afterAll, describe, expect, it } from "vitest";
import { MemoryStore, RedisStore } from "../src/services/store";
import type { Store } from "../src/types";

// Set REDIS_TEST_URL to run the same checks against a real Redis, as CI does.
const url = process.env.REDIS_TEST_URL;
const redis = url ? new Redis(url) : null;
afterAll(() => redis?.disconnect());

const stores: [string, Store][] = [["memory", new MemoryStore()]];
if (redis) stores.push(["redis", new RedisStore(redis)]);

describe.each(stores)("%s store", (_name, store) => {
  it("round-trips sessions", async () => {
    const user = randomUUID();
    expect(await store.getSession(user)).toBeNull();
    const session = { language: "rw" as const, history: [{ role: "user" as const, text: "Muraho" }] };
    await store.saveSession(user, session);
    expect(await store.getSession(user)).toEqual(session);
  });

  it("claims each message id once, even concurrently", async () => {
    const id = randomUUID();
    const claims = await Promise.all([1, 2, 3].map(() => store.claimMessage(id)));
    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it("counts messages per user", async () => {
    const user = randomUUID();
    const counts = [await store.countMessage(user), await store.countMessage(user)];
    // [1, 1] is only possible when the clock minute changes between the calls.
    expect([[1, 2], [1, 1]]).toContainEqual(counts);
  });

  it("hands out an alert once", async () => {
    const id = randomUUID();
    await store.saveAlert(id, "250");
    expect(await store.takeAlert(id)).toBe("250");
    expect(await store.takeAlert(id)).toBeNull();
  });
});
