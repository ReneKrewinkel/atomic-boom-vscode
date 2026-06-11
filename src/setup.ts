import fs from "node:fs";
import path from "node:path";

export type SetupState = {
  configured: boolean;
  localExecutable: string | undefined;
  packageManager: "npm" | "yarn";
};

export const getLocalExecutable = (
  workspaceRoot: string,
  platform = process.platform,
): string | undefined => {
  const executable = path.join(
    workspaceRoot,
    "node_modules",
    ".bin",
    platform === "win32" ? "atomic-bomb.cmd" : "atomic-bomb",
  );
  return fs.existsSync(executable) ? executable : undefined;
};

export const inspectSetup = (workspaceRoot: string): SetupState => ({
  configured: fs.existsSync(path.join(workspaceRoot, ".atomic-bomb")),
  localExecutable: getLocalExecutable(workspaceRoot),
  packageManager: fs.existsSync(path.join(workspaceRoot, "yarn.lock"))
    ? "yarn"
    : "npm",
});
