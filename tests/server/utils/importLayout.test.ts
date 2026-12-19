import { expect, test } from "vitest";
import { currentResultFiles, isEvaluateStigLog, systemFolder } from "~/server/utils/importLayout";

const asFiles = (...relativePaths: string[]) =>
  relativePaths.map((relativePath) => ({ relativePath }));

test("recognises the Evaluate-STIG log by file name, in any folder and any case", () => {
  expect(isEvaluateStigLog("Evaluate-STIG.log")).toBe(true);
  expect(isEvaluateStigLog("run/HOST1/evaluate-stig.LOG")).toBe(true);
  expect(isEvaluateStigLog("run\\HOST1\\Evaluate-STIG.log")).toBe(true);
  expect(isEvaluateStigLog("run/Evaluate-STIG.log/result.ckl")).toBe(false);
});

test("a folder holding an Evaluate-STIG log keeps its checklists outside Previous and nothing else", () => {
  const files = asFiles(
    "run/HOST1/Checklist/current.ckl",
    "run/HOST1/SummaryReport.xml",
    "run/HOST1/Previous/2026-01-01/Checklist/old.ckl",
    "run\\HOST2\\checklist\\current.cklb",
  );
  const logs = ["run/HOST1/Evaluate-STIG.log", "run\\HOST2\\Evaluate-STIG.log"];

  expect(currentResultFiles(files, logs)).toEqual(
    asFiles("run/HOST1/Checklist/current.ckl", "run\\HOST2\\checklist\\current.cklb"),
  );
});

test("a log above the host folders covers every host below it", () => {
  const files = asFiles("run/HOST1/Checklist/current.ckl", "run/HOST1/SummaryReport.xml");

  expect(currentResultFiles(files, ["run/Evaluate-STIG.log"])).toEqual(
    asFiles("run/HOST1/Checklist/current.ckl"),
  );
  expect(currentResultFiles(files, ["Evaluate-STIG.log"])).toEqual(
    asFiles("run/HOST1/Checklist/current.ckl"),
  );
});

test("a folder beside an Evaluate-STIG run keeps every file", () => {
  const files = asFiles("run/Web/a.ckl", "run/Web/Previous/old.ckl", "run/HOST10/b.ckl");

  expect(currentResultFiles(files, ["run/HOST1/Evaluate-STIG.log", "run/Web/a.ckl"])).toEqual(
    files,
  );
});

test("an upload with no Evaluate-STIG log keeps every file", () => {
  const files = asFiles("run/Previous/old.ckl", "run/HOST1/result.xml");

  expect(
    currentResultFiles(
      files,
      files.map((file) => file.relativePath),
    ),
  ).toEqual(files);
});

test.each([
  ["run/HOST1/Checklist/result.ckl", "HOST1", "run/HOST1"],
  ["HOST1/Checklist/result.ckl", "HOST1", "HOST1"],
  ["run/site/HOST1/Checklist/result.ckl", "HOST1", "run/site/HOST1"],
  ["run/System A/result.ckl", "System A", "run/System A"],
  ["run/System A/nested/result.ckl", "System A", "run/System A"],
  ["System A/result.ckl", "System A", "System A"],
  ["./System A/../result.ckl", "System A", "System A"],
])("%s belongs to the system folder %s", (relativePath, name, logicalPath) => {
  expect(systemFolder(relativePath)).toEqual({ name, logicalPath });
});

test("a file with no folder has no system folder", () => {
  expect(systemFolder("result.ckl")).toEqual({ name: undefined, logicalPath: "result.ckl" });
});

test.each(["Checklist/result.ckl", "Checklist/OS/result.ckl"])(
  "%s sits under a Checklist folder with nothing above it, which names no system",
  (relativePath) => {
    expect(systemFolder(relativePath)).toEqual({ name: undefined, logicalPath: "Checklist" });
  },
);
