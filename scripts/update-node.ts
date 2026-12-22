// Usage:
// pnpm exec tsx ./scripts/update-node.ts [node_version]

import { promises as fs } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Represents a Node.js release from the official distribution API
 */
interface NodeRelease {
  /** Semver version with v prefix (e.g. "v18.18.2") */
  version: string;
  /** False if not LTS, codename string if LTS */
  lts: string | false;
}

/**
 * List of files to update with Node.js version in dots notation (e.g. "18.18.2")
 */
const filesToUpdateDots = [
  ".nvmrc",
  "package.json",
  "api/package.json",
  "BuilderImage.Dockerfile",
  "WebApp.Dockerfile",
];

/**
 * Fetches all Node.js releases from the official distribution API
 *
 * @throws {Error} If the API request fails
 * @returns {Promise<NodeRelease[]>} Array of Node.js releases
 */
async function fetchNodeReleases(): Promise<NodeRelease[]> {
  try {
    const response = await fetch("https://nodejs.org/dist/index.json");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const releases: unknown = await response.json();
    if (
      !Array.isArray(releases) ||
      !releases.every(
        (release) =>
          typeof release === "object" &&
          release !== null &&
          typeof release.version === "string" &&
          /^v\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(release.version) &&
          (typeof release.lts === "string" || release.lts === false),
      )
    ) {
      throw new Error("Invalid Node.js releases response");
    }
    return releases;
  } catch (error) {
    throw new Error("Failed to fetch Node.js releases", { cause: error });
  }
}

async function fetchLatestPnpmVersion(): Promise<string> {
  try {
    const response = await fetch("https://registry.npmjs.org/pnpm/latest");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const release: unknown = await response.json();
    if (
      typeof release !== "object" ||
      release === null ||
      !("version" in release) ||
      typeof release.version !== "string" ||
      !/^\d+\.\d+\.\d+$/.test(release.version)
    ) {
      throw new Error("Invalid pnpm release response");
    }
    return release.version;
  } catch (error) {
    throw new Error("Failed to fetch latest pnpm release", { cause: error });
  }
}

/**
 * Finds the latest LTS release from a list of releases
 *
 * @param {NodeRelease[]} releases - Array of Node.js releases
 * @throws {Error} If no LTS version is found
 * @returns {NodeRelease} Latest LTS release
 */
function findLatestLTS(releases: NodeRelease[]): NodeRelease {
  const latestLTS = releases.find((v) => v.lts !== false);
  if (!latestLTS) {
    throw new Error("No LTS version found in Node.js releases");
  }
  return latestLTS;
}

/**
 * Finds the latest release for a specific major version
 *
 * @param {NodeRelease[]} releases - Array of Node.js releases
 * @param {number} major - Major version number to find
 * @throws {Error} If no matching version is found
 * @returns {NodeRelease} Latest release for the specified major version
 */
function findLatestInMajorVersion(releases: NodeRelease[], major: number): NodeRelease {
  const majorVersions = releases
    .filter((r) => r.version.replace(/^v/, "").startsWith(`${major}.`))
    .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }));

  if (majorVersions.length === 0) {
    throw new Error(`No versions found for Node.js ${major}.x`);
  }

  return majorVersions[0];
}

/**
 * Finds an exact version match from releases
 *
 * @param {NodeRelease[]} releases - Array of Node.js releases
 * @param {string} version - Version to find (without v prefix)
 * @throws {Error} If version is not found
 * @returns {NodeRelease} Matching release
 */
function findExactVersion(releases: NodeRelease[], version: string): NodeRelease {
  const exactMatch = releases.find((r) => r.version === `v${version}`);
  if (!exactMatch) {
    throw new Error(`Version ${version} not found in Node.js releases`);
  }
  return exactMatch;
}

/**
 * Resolves a Node.js version based on an optional version argument
 *
 * @param {string | undefined} nodeArg - Node.js version or major version
 * @param {NodeRelease[]} releases - Available Node.js releases
 * @throws {Error} If the version cannot be resolved
 * @returns {string} Node.js version without the v prefix
 */
export function resolveNodeVersion(nodeArg: string | undefined, releases: NodeRelease[]): string {
  if (nodeArg === undefined) {
    return findLatestLTS(releases).version.replace(/^v/, "");
  }

  const majorVersionMatch = nodeArg.match(/^(\d+)(?:\.x)?$/);

  if (majorVersionMatch) {
    const major = parseInt(majorVersionMatch[1], 10);
    const latest = findLatestInMajorVersion(releases, major);
    return latest.version.replace(/^v/, "");
  }

  const exactMatch = findExactVersion(releases, nodeArg);
  return exactMatch.version.replace(/^v/, "");
}

async function updateVersions(nodeVersion: string, pnpmVersion: string): Promise<void> {
  const contents = await Promise.all(filesToUpdateDots.map((file) => fs.readFile(file, "utf8")));
  const oldNodeVersion = contents[0].trim();
  if (!/^\d+\.\d+\.\d+$/.test(oldNodeVersion)) {
    throw new Error("Invalid Node.js version in .nvmrc");
  }

  const packageManager = /("packageManager"\s*:\s*")pnpm@\d+\.\d+\.\d+(?:\+[^"\s]+)?(")/;
  const builderPnpm = /\bPNPM_VERSION=\d+\.\d+\.\d+\b/;
  if (!packageManager.test(contents[1]) || !builderPnpm.test(contents[3])) {
    throw new Error(
      "Could not find the pnpm version pins in package.json and BuilderImage.Dockerfile",
    );
  }

  const updates = contents.map((content) => content.replaceAll(oldNodeVersion, nodeVersion));
  updates[0] = `${nodeVersion}\n`;
  updates[1] = updates[1].replace(packageManager, `$1pnpm@${pnpmVersion}$2`);
  updates[3] = updates[3].replace(builderPnpm, `PNPM_VERSION=${pnpmVersion}`);

  for (const [index, file] of filesToUpdateDots.entries()) {
    if (updates[index] !== contents[index]) {
      await fs.writeFile(file, updates[index], "utf8");
      console.info(`✓ Updated ${file}`);
    }
  }
}

/**
 * Main function to orchestrate the Node.js version update
 */
async function main() {
  try {
    const args = process.argv.slice(2);
    if (args.length > 1) {
      throw new Error("Expected at most one Node.js version argument.");
    }

    const [releases, pnpmVersion] = await Promise.all([
      fetchNodeReleases(),
      fetchLatestPnpmVersion(),
    ]);
    const nodeVersion = resolveNodeVersion(args[0], releases);
    console.info(`Updating to Node.js ${nodeVersion} and pnpm ${pnpmVersion}`);

    await updateVersions(nodeVersion, pnpmVersion);

    console.info("\nAll files updated successfully! 🎉");
  } catch (error) {
    console.error("\n❌ Error:", error);
    console.error("\nUsage:");
    console.error("  ./scripts/update-node.ts                  # Latest LTS version");
    console.error("  ./scripts/update-node.ts 18              # Latest in 18.x line");
    console.error("  ./scripts/update-node.ts 18.18.2         # Exact version");
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error("Error:", error);
    process.exit(1);
  });
}
