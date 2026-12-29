import { expect, test } from "vitest";
import { inBatches } from "./batches.js";

test("batches stay under Postgres's parameter limit, keep the items' order and join the results", async () => {
  const items = Array.from({ length: 70_000 }, (_, index) => index);
  const sizes: number[] = [];

  const results = await inBatches(items, 1, async (batch) => {
    sizes.push(batch.length);
    return batch;
  });

  expect(sizes.length).toBe(2);
  expect(Math.max(...sizes)).toBeLessThan(65_535);
  expect(results).toEqual(items);
});

test("a batch holds fewer items when each takes several parameters, or when capped", async () => {
  const sizes: number[] = [];
  const record = async (batch: number[]) => {
    sizes.push(batch.length);
  };

  await inBatches(
    Array.from({ length: 20_000 }, (_, index) => index),
    7,
    record,
  );
  expect(Math.max(...sizes) * 7).toBeLessThan(65_535);

  sizes.length = 0;
  await inBatches([1, 2, 3, 4, 5], 1, record, 2);
  expect(sizes).toEqual([2, 2, 1]);
});
