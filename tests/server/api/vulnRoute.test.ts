import { afterEach, beforeEach, expect, test, vi } from "vitest";

const { pluginFindOne, caller } = vi.hoisted(() => ({
  pluginFindOne: vi.fn(),
  caller: { BoundaryRoleId: 1 as number | null },
}));
vi.mock("~/db/models", () => ({
  Boundary: {},
  EvaluationItem: {},
  Milestone: {},
  NessusPlugin_Boundary: {},
  System: {},
}));
vi.mock("~/db/models/cve", () => ({ Cve: {} }));
vi.mock("~/db/models/nessusOverride", () => ({ NessusOverride: {} }));
vi.mock("~/db/models/nessusPlugin", () => ({ NessusPlugin: { findOne: pluginFindOne } }));
vi.mock("~/db/models/nessusReport", () => ({ NessusReport: {} }));
vi.mock("~/db/models/nessusReportItem", () => ({ NessusReportItem: {} }));

beforeEach(() => {
  caller.BoundaryRoleId = 1;
  vi.stubGlobal("defineEventHandler", (handler: unknown) => handler);
  vi.stubGlobal("getQuery", (event: { query: unknown }) => event.query);
  vi.stubGlobal("userCheck", () => Promise.resolve(caller));
  vi.stubGlobal("sequelize", { getDialect: () => "sqlite" });
  vi.stubGlobal("createError", (error: { statusMessage: string }) =>
    Object.assign(new Error(error.statusMessage), error),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const getVuln = async (query: Record<string, string>) => {
  const { default: handler } = await import("~/server/api/vuln/vuln.get");
  return handler({ query } as never);
};

test("answers 404 when the vulnerability is not in the boundary", async () => {
  pluginFindOne.mockResolvedValue(null);

  await expect(getVuln({ BoundaryId: "2", VulnId: "999999" })).rejects.toMatchObject({
    statusCode: 404,
    statusMessage: "Vulnerability not found.",
  });
  expect(pluginFindOne).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 999999 } }));
});

test("answers 403 before looking anything up when the caller has no role on the boundary", async () => {
  caller.BoundaryRoleId = null;

  await expect(getVuln({ BoundaryId: "2", VulnId: "1" })).rejects.toMatchObject({
    statusCode: 403,
    statusMessage: "Insufficient Permissions.",
  });
  expect(pluginFindOne).not.toHaveBeenCalled();
});

test("returns the vulnerability when it is in the boundary", async () => {
  const vuln = { id: 1, pluginName: "SSL Certificate Expiry" };
  pluginFindOne.mockResolvedValue(vuln);

  await expect(getVuln({ BoundaryId: "2", VulnId: "1" })).resolves.toBe(vuln);
});
