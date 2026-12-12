/**
 * @module toolchain-tests
 * @author Perijn Huijser
 * Verifies the formatter pin inventory and settings-card controls.
 *
 * @remarks
 * Usage:
 *   Core principle: Keep declared package versions, policy metadata, and visible
 *   controls synchronized so pre-write enforcement remains reproducible.
 *   Setup: Run with Node's built-in test runner after npm install.
 *   Workflow: Load package and policy JSON, then inspect the browser module text
 *   for the controls that map to persisted policy keys.
 *   API guide: Each assertion captures an externally visible toolchain contract.
 *   Worked example: npm test
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
	resolveDoxygenAsset,
	resolveDoxygenBinary,
	resolveNativeAsset,
	resolveNativeBinary,
	supportedDoxygenPlatforms,
} from "../src/policy/platform.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const packageJson = JSON.parse(
	readFileSync(join(root, "package.json"), "utf8"),
);
const policy = JSON.parse(
	readFileSync(join(root, "src", "policy", "defaults.json"), "utf8"),
);
const tools = JSON.parse(
	readFileSync(join(root, "src", "policy", "tools.json"), "utf8"),
);
const client = readFileSync(join(root, "src", "client", "index.js"), "utf8");

test("pins pre-write formatter versions in package and policy metadata", () => {
	assert.equal(packageJson.dependencies["@biomejs/biome"], "2.5.12");
	assert.equal(packageJson.dependencies.prettier, "3.9.6");
	assert.equal(tools.ruff.version, "0.16.6");
	assert.equal(tools.doxygen.version, "1.18.0");
	assert.equal(policy.formatters.python, "ruff@0.16.6");
	assert.equal(policy.formatters.typescriptJavascript, "@biomejs/biome@2.5.12");
	assert.equal(policy.formatters.dockerCompose, "prettier@3.9.6");
});

test("pins the TypeScript compiler parser for combined documentation checks", () => {
	assert.equal(packageJson.dependencies.typescript, "5.9.3");
	assert.equal(policy.publicUnitDocs.typescriptJavascript, false);
	assert.match(client, /formatterSettingsKey/);
	assert.doesNotMatch(client, /typescriptJavascriptPublicUnits/);
});

test("pins a checksum-verified Doxygen asset for every supported platform", () => {
	assert.deepEqual(supportedDoxygenPlatforms(tools.doxygen), [
		"darwin-arm64",
		"darwin-x64",
		"linux-x64",
		"win32-x64",
	]);
	for (const [key, asset] of Object.entries(tools.doxygen.assets)) {
		assert.match(asset.sha256, /^[a-f0-9]{64}$/, `${key}: sha256`);
		assert.match(
			asset.url,
			/^https:\/\/github\.com\/doxygen\/doxygen\/releases\/download\/Release_1_18_0\/[\w.+~-]+$/,
			`${key}: url`,
		);
		assert.ok(asset.archivePath?.length > 0, `${key}: archivePath`);
		assert.equal(
			asset.executable,
			key.startsWith("win32") ? "doxygen.exe" : "doxygen",
			`${key}: executable`,
		);
	}
});

test("resolves the managed Doxygen binary per host and fails closed otherwise", () => {
	const dataRoot = join("/", "dsh", "tools");
	assert.equal(
		resolveDoxygenBinary(dataRoot, tools.doxygen, "linux", "x64"),
		join(dataRoot, "doxygen-1.18.0", "doxygen"),
	);
	assert.equal(
		resolveDoxygenBinary(dataRoot, tools.doxygen, "darwin", "arm64"),
		join(dataRoot, "doxygen-1.18.0", "doxygen"),
	);
	assert.equal(
		resolveDoxygenBinary(dataRoot, tools.doxygen, "win32", "x64"),
		join(dataRoot, "doxygen-1.18.0", "doxygen.exe"),
	);
	assert.equal(
		resolveDoxygenAsset(tools.doxygen, "freebsd", "x64"),
		null,
		"unsupported hosts must resolve to no asset",
	);
	assert.equal(
		resolveDoxygenBinary(dataRoot, tools.doxygen, "linux", "arm64"),
		null,
		"no official linux arm64 binary is published",
	);
});

// REQ-068: the manifest pins every platform asset of the shfmt release with
// its digest, URL, and managed executable; the bare binary carries no archive path.
test("pins a checksum-verified shfmt asset for every supported platform", () => {
	assert.deepEqual(supportedDoxygenPlatforms(tools.shfmt), [
		"darwin-arm64",
		"darwin-x64",
		"linux-x64",
		"win32-x64",
	]);
	for (const [key, asset] of Object.entries(tools.shfmt.assets)) {
		assert.match(asset.sha256, /^[a-f0-9]{64}$/, `${key}: sha256`);
		assert.match(
			asset.url,
			/^https:\/\/github\.com\/mvdan\/sh\/releases\/download\/v3\.13\.1\/[\w.+~-]+$/,
			`${key}: url`,
		);
		assert.equal(
			asset.executable,
			key.startsWith("win32") ? "bin/shfmt.exe" : "bin/shfmt",
			`${key}: executable`,
		);
		assert.equal(asset.archivePath, undefined, `${key}: bare binary`);
	}
});

test("resolves the managed shfmt binary per host and fails closed otherwise", () => {
	const dataRoot = join("/", "dsh", "tools");
	assert.equal(
		resolveNativeBinary(dataRoot, "shfmt", tools.shfmt, "linux", "x64"),
		join(dataRoot, "shfmt-3.13.1", "bin", "shfmt"),
	);
	assert.equal(
		resolveNativeBinary(dataRoot, "shfmt", tools.shfmt, "win32", "x64"),
		join(dataRoot, "shfmt-3.13.1", "bin", "shfmt.exe"),
	);
	assert.equal(
		resolveNativeAsset(tools.shfmt, "freebsd", "x64"),
		null,
		"unsupported hosts must resolve to no asset",
	);
	assert.equal(
		resolveNativeBinary(dataRoot, "shfmt", tools.shfmt, "linux", "arm64"),
		null,
		"the pinned matrix covers four platform keys, not linux arm64",
	);
});

test("enables every documentation profile but only provisionable fast formatters", () => {
	assert.equal(policy.formatOnWrite, true);
	assert.equal(policy.formatPython, true);
	assert.equal(policy.formatTypescriptJavascript, true);
	assert.equal(policy.formatRust, false);
	assert.equal(policy.formatDockerCompose, true);
	assert.equal(policy.formatShell, true);
	assert.equal(policy.blockOnMissingFormatter, true);
	assert.equal(policy.formatters.rust, undefined);
	assert.equal(policy.formatters.cCpp, undefined);
	assert.equal(policy.formatters.shell, undefined);
	for (const language of [
		"go",
		"csharp",
		"java",
		"kotlin",
		"php",
		"ruby",
		"swift",
		"dart",
		"haskell",
		"lua",
		"scala",
	]) {
		assert.equal(policy.languages[language], true, `${language}: enabled`);
		assert.equal(
			policy[`format${language[0].toUpperCase()}${language.slice(1)}`],
			undefined,
			`${language}: no formatter toggle`,
		);
		assert.equal(
			policy.formatters[language],
			undefined,
			`${language}: no formatter metadata`,
		);
	}
});

test("registers formatter controls in the dedicated settings navigation item", () => {
	for (const field of ["formatOnWrite", "blockOnMissingFormatter"]) {
		assert.ok(client.includes(field), `missing settings control: ${field}`);
	}
	// Per-language formatter toggles render from the host pack catalog.
	for (const control of [
		"packCatalog",
		"formatterSettingsKey",
		"Not installed",
	]) {
		assert.ok(client.includes(control), `missing catalog control: ${control}`);
	}
	assert.ok(client.includes("Enable pre-write formatter enforcement"));
	assert.ok(client.includes("Enable coding documentation enforcement"));
	assert.ok(client.includes("cds-language-card"));
	assert.ok(client.includes('"details"'));
	assert.ok(!client.includes("\u00e2\u20ac\u201d"));
	assert.ok(client.includes('ctx.slots.inject("settings.section"'));
	assert.ok(client.includes('name: "settings.section"'));
	assert.ok(client.includes("id: NS"));
	assert.ok(client.includes("(listener) => scope.subscribe(listener)"));
	assert.ok(client.includes("() => scope.getSnapshot()"));
});
