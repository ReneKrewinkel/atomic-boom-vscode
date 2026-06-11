import assert from "node:assert/strict";
import test from "node:test";
import { availableScopes, buildGenerationArgs } from "./command.js";

test("builds global generation arguments", () => {
  assert.deepEqual(
    buildGenerationArgs({
      names: "Button",
      scope: { kind: "global" },
      type: "atom",
    }),
    ["--type", "atom", "--name", "Button"],
  );
});

test("builds scoped module arguments with AI options", () => {
  assert.deepEqual(
    buildGenerationArgs({
      ai: true,
      names: "Orders Table",
      prompt: "Include loading and empty states.",
      scope: {
        kind: "domainModule",
        moduleName: "OrderManager",
        target: "Orders/Sales",
      },
      type: "organism",
      validate: true,
    }),
    [
      "--type",
      "organism",
      "--module",
      "OrderManager",
      "--for",
      "Orders/Sales",
      "--name",
      "Orders Table",
      "--ai",
      "--prompt",
      "Include loading and empty states.",
      "--validate",
    ],
  );
});

test("restricts types to CLI-compatible scopes", () => {
  assert.deepEqual(availableScopes("domain"), ["global"]);
  assert.deepEqual(availableScopes("subdomain"), ["domain"]);
  assert.deepEqual(availableScopes("state"), ["domain"]);
  assert.deepEqual(availableScopes("module"), ["global", "domain"]);
  assert.deepEqual(availableScopes("atom"), [
    "global",
    "domain",
    "module",
    "domainModule",
  ]);
});
