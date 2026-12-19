type UploadedPath = { relativePath: string };

const segments = (relativePath: string): string[] =>
  relativePath.split(/[\\/]/).filter((part) => part && part !== "." && part !== "..");

const hasSegment = (relativePath: string, name: string): boolean =>
  segments(relativePath).some((part) => part.toLowerCase() === name);

export const isEvaluateStigLog = (relativePath: string): boolean =>
  segments(relativePath).at(-1)?.toLowerCase() === "evaluate-stig.log";

const isEvaluateStigChecklist = (relativePath: string): boolean =>
  hasSegment(relativePath, "checklist");

const isPreviousRun = (relativePath: string): boolean => hasSegment(relativePath, "previous");

const isInsideFolder = (parts: string[], folder: string[]): boolean =>
  folder.every((part, index) => parts[index] === part);

export const currentResultFiles = <T extends UploadedPath>(
  files: T[],
  pathsBesideFiles: string[],
): T[] => {
  const runFolders = pathsBesideFiles
    .filter(isEvaluateStigLog)
    .map((logPath) => segments(logPath).slice(0, -1));

  return files.filter((file) => {
    const parts = segments(file.relativePath);
    if (!runFolders.some((folder) => isInsideFolder(parts, folder))) {
      return true;
    }
    return isEvaluateStigChecklist(file.relativePath) && !isPreviousRun(file.relativePath);
  });
};

export const systemFolder = (relativePath: string): { name?: string; logicalPath: string } => {
  const parts = segments(relativePath);
  const checklistIndex = parts.findIndex((part) => part.toLowerCase() === "checklist");
  const hasFolderAboveChecklist = checklistIndex > 0;
  const hasRunFolder = checklistIndex < 0 && parts.length >= 3;
  const folderIndex = hasFolderAboveChecklist ? checklistIndex - 1 : hasRunFolder ? 1 : 0;

  return {
    name: parts.length <= 1 || folderIndex === checklistIndex ? undefined : parts[folderIndex],
    logicalPath: parts.slice(0, folderIndex + 1).join("/"),
  };
};
