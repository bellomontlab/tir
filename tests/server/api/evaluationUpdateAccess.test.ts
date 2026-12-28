import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { openSummaryDb, type SummaryDb } from "../helpers/summaryDb";

const stamps = {
  creationDate: "2026-12-01T00:00:00.000Z",
  lastUpdate: "2026-12-01T00:00:00.000Z",
};

let db: SummaryDb;
let caller: { id: number; BoundaryRoleId: number | null };
let boundaryA: number;
let boundaryB: number;
let itemA: number;
let itemB: number;

beforeAll(async () => {
  db = await openSummaryDb();
  vi.stubGlobal("defineEventHandler", (handler: unknown) => handler);
  vi.stubGlobal("readBody", (event: { body: unknown }) => Promise.resolve(event.body));
  vi.stubGlobal("userCheck", () =>
    Promise.resolve({
      user: { id: caller.id },
      UserRoleId: 2,
      BoundaryRoleId: caller.BoundaryRoleId,
    }),
  );

  const stig = await db.addStig("Eval STIG");
  const first = await db.addBoundary("Boundary A");
  const second = await db.addBoundary("Boundary B");
  boundaryA = first.id;
  boundaryB = second.id;
  const evaluationA = await db.addEvaluation(boundaryA, stig.id, stamps.lastUpdate);
  const evaluationB = await db.addEvaluation(boundaryB, stig.id, stamps.lastUpdate);
  itemA = (
    await db.EvaluationItem.create({
      EvaluationId: evaluationA.id,
      Office_Org: "A",
      ...stamps,
    } as never)
  ).id;
  itemB = (
    await db.EvaluationItem.create({
      EvaluationId: evaluationB.id,
      Office_Org: "B",
      ...stamps,
    } as never)
  ).id;
});

afterAll(() => db?.close());

async function updateItem(body: Record<string, unknown>) {
  const { default: handler } = await import("~/server/api/evaluation/updateItem.put");
  return handler({ body } as never);
}

test("refuses to edit an evaluation item that belongs to another boundary", async () => {
  caller = { id: 2, BoundaryRoleId: 3 };

  await expect(
    updateItem({
      id: itemB,
      BoundaryId: boundaryA,
      Office_Org: "stolen",
      Milestone: [],
      Milestone_Completion_Dte: [],
    }),
  ).rejects.toMatchObject({ statusCode: 403 });

  const untouched = await db.EvaluationItem.findByPk(itemB);
  expect(untouched?.Office_Org).toBe("B");
});

test("updates only allow-listed fields on an item in the checked boundary", async () => {
  caller = { id: 2, BoundaryRoleId: 3 };

  await expect(
    updateItem({
      id: itemA,
      BoundaryId: boundaryA,
      Office_Org: "Updated",
      EvaluationId: 999,
      Milestone: [],
      Milestone_Completion_Dte: [],
    }),
  ).resolves.toEqual({ error: false });

  const updated = await db.EvaluationItem.findByPk(itemA);
  expect(updated?.Office_Org).toBe("Updated");
  expect(updated?.EvaluationId).not.toBe(999);
});
