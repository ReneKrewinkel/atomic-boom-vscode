import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { inspectSetup } from "./setup.js";

test("detects an unconfigured npm workspace", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "atomic-bomb-setup-"));

  try {
    fs.writeFileSync(path.join(root, "package.json"), "{}\n");
    assert.deepEqual(inspectSetup(root), {
      configured: false,
      localExecutable: undefined,
      packageManager: "npm",
    });
  } finally {
    fs.rmSync(root, { force: true, recursive: true });
  }
});

test("detects local installation, configuration, and yarn", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "atomic-bomb-setup-"));
  const executable = path.join(
    root,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "atomic-bomb.cmd" : "atomic-bomb",
  );

  try {
    fs.mkdirSync(path.dirname(executable), { recursive: true });
    fs.writeFileSync(executable, "");
    fs.writeFileSync(path.join(root, ".atomic-bomb"), "{}\n");
    fs.writeFileSync(path.join(root, "yarn.lock"), "");

    assert.deepEqual(inspectSetup(root), {
      configured: true,
      localExecutable: executable,
      packageManager: "yarn",
    });
  } finally {
    fs.rmSync(root, { force: true, recursive: true });
  }
});
