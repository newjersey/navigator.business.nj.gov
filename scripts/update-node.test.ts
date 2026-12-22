import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { resolveNodeVersion } from "./update-node.ts";

const releases = [
  { version: "v24.18.0", lts: "Krypton" },
  { version: "v22.10.0", lts: "Jod" },
  { version: "v22.9.0", lts: "Jod" },
];

test("resolves the latest LTS, latest major, and exact Node versions", () => {
  assert.equal(resolveNodeVersion(undefined, releases), "24.18.0");
  assert.equal(resolveNodeVersion("22", releases), "22.10.0");
  assert.equal(resolveNodeVersion("22.x", releases), "22.10.0");
  assert.equal(resolveNodeVersion("22.9.0", releases), "22.9.0");
});

test("rejects unknown Node versions", () => {
  assert.throws(() => resolveNodeVersion("20", releases), /No versions found for Node.js 20.x/);
  assert.throws(() => resolveNodeVersion("22.0.0", releases), /Version 22.0.0 not found/);
});

test("rejects the obsolete npm version argument before updating files", () => {
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/update-node.ts", "24.18.0", "11.16.0"],
    { encoding: "utf8" },
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Expected at most one Node.js version argument/);
});

const updatedFiles = [
  ".nvmrc",
  "package.json",
  "api/package.json",
  "BuilderImage.Dockerfile",
  "WebApp.Dockerfile",
];

function createFixture(): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "navigator-node-update-"));
  fs.mkdirSync(path.join(directory, "api"));
  fs.writeFileSync(path.join(directory, ".nvmrc"), "24.18.0\n");
  fs.writeFileSync(
    path.join(directory, "package.json"),
    JSON.stringify({
      engines: { node: ">=24.18.0" },
      scripts: { "verify:node": "existing" },
      packageManager: "pnpm@12.23.0",
    }),
  );
  fs.writeFileSync(path.join(directory, "api/package.json"), '{"engines":{"node":">=24.18.0"}}');
  fs.writeFileSync(
    path.join(directory, "BuilderImage.Dockerfile"),
    "FROM node:24.18.0\nRUN PNPM_VERSION=12.18.0 install\n",
  );
  fs.writeFileSync(path.join(directory, "WebApp.Dockerfile"), "FROM node:24.18.0\n");
  return directory;
}

function runUpdater(directory: string, args: string[] = [], env: NodeJS.ProcessEnv = {}) {
  const requireFromRoot = createRequire(path.join(process.cwd(), "package.json"));
  return spawnSync(
    process.execPath,
    [
      "--import",
      requireFromRoot.resolve("tsx"),
      "--import",
      path.resolve("scripts/test-fixtures/mock-node-releases.mjs"),
      path.resolve("scripts/update-node.ts"),
      ...args,
    ],
    { cwd: directory, encoding: "utf8", env: { ...process.env, ...env } },
  );
}

function readFixture(directory: string): string[] {
  return updatedFiles.map((file) => fs.readFileSync(path.join(directory, file), "utf8"));
}

test("updates Node and pnpm without requiring a Git branch and is idempotent", () => {
  const directory = createFixture();
  try {
    const result = runUpdater(directory);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Updating to Node.js 22.9.0 and pnpm 12.30.1/);
    const [nvmrc, rootContent, api, builder, web] = readFixture(directory);
    assert.equal(nvmrc, "22.9.0\n");
    const root = JSON.parse(rootContent);
    assert.equal(root.engines.node, ">=22.9.0");
    assert.equal(root.packageManager, "pnpm@12.30.1");
    assert.equal(root.scripts["verify:node"], "existing");
    assert.match(api, /22\.9\.0/);
    assert.match(builder, /22\.9\.0/);
    assert.match(builder, /PNPM_VERSION=12\.30\.1/);
    assert.match(web, /22\.9\.0/);

    const before = readFixture(directory);
    const secondRun = runUpdater(directory, ["22.9.0"]);
    assert.equal(secondRun.status, 0, secondRun.stderr);
    assert.deepEqual(readFixture(directory), before);
    assert.doesNotMatch(secondRun.stdout, /✓ Updated/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("rejects invalid release responses without changing files", () => {
  const directory = createFixture();
  try {
    const before = readFixture(directory);
    for (const env of [{ MOCK_PNPM_VERSION: "invalid" }, { MOCK_INVALID_NODE: "1" }]) {
      const result = runUpdater(directory, [], env);
      assert.equal(result.status, 1);
      assert.deepEqual(readFixture(directory), before);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
