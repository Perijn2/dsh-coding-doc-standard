/**
 * @module clang-format-tests
 * @author Perijn Huijser
 * Verifies the pinned clang-format inventory, the C and C++ formatter declarations, and golden byte-stability.
 *
 * @remarks
 * Usage:
 *   Core principle: The formatter pin, the pack declarations, and the goldens
 *   form one contract: the gate normalizes dense agent code with the pinned
 *   binary, and the goldens must already be in that shape.
 *   Setup: Provision the pinned wheel binary (scripts/install/provision-tools.mjs);
 *   the live checks skip with it, the inventory checks never skip.
 *   Workflow: Assert the manifest shape and version agreement, then run the
 *   resolved binary over each golden and over a dense snippet, comparing the
 *   reflowed and re-formatted output.
 *   API guide: none; a node:test file.
 *   Worked example: npm test
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
	formatterDeclarationFor,
	resolveDependency,
} from "../src/engine/formatters.mjs";
import { resolveNativeBinary } from "../src/policy/platform.mjs";
import { stageUserPacks } from "./helpers/stage-user-packs.mjs";

// The registry loads the user root, so stage the repository packs first;
// on trees whose registry reads the package root the redirect is inert.
stageUserPacks("doc-standard-clang-format-");

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const tools = JSON.parse(
	readFileSync(join(root, "src", "policy", "tools.json"), "utf8"),
);
const clangFormat = tools["clang-format"];
const home = process.env.HOME ?? process.env.USERPROFILE ?? "";
const toolsRoot = join(home, ".dsh", "plugins", "coding-doc-standard", "tools");
const pinnedBinary = resolveNativeBinary(
	toolsRoot,
	"clang-format",
	clangFormat,
);

/**
 * Resolves the golden path for one language's pack declaration.
 *
 * @param {string} relative - Golden path relative to the repository root.
 * @returns {{declaration: object, goldenPath: string}} The formatter
 * declaration covering the golden and the golden's absolute path.
 */
function goldenSetup(relative) {
	const goldenPath = join(root, relative);
	const declaration = formatterDeclarationFor(goldenPath);
	assert.ok(declaration, `no formatter declaration covers ${relative}`);
	return { declaration, goldenPath };
}

/**
 * Runs the pinned clang-format over content with the pack's declared args.
 *
 * @param {object} declaration - Formatter declaration from formatterDeclarationFor.
 * @param {string} goldenPath - Candidate path anchoring --assume-filename.
 * @param {string} content - Candidate text on stdin.
 * @returns {string} The formatted stdout.
 */
function runFormatter(declaration, goldenPath, content) {
	const executable = resolveDependency(
		declaration.formatter.dependency,
		declaration.pack,
		root,
	);
	assert.ok(executable);
	const args = declaration.formatter.args.map((arg) =>
		arg.replaceAll("{path}", goldenPath),
	);
	const result = spawnSync(executable, args, {
		encoding: "utf8",
		maxBuffer: 16 * 1024 * 1024,
		input: content,
	});
	assert.equal(result.status, 0, result.stderr);
	return result.stdout;
}

const goldens = [
	{ relative: "languages/c/skill/example.c", settingsKey: "formatC" },
	{ relative: "languages/cpp/skill/example.cpp", settingsKey: "formatCpp" },
];

test("pins checksum-verified clang-format wheel assets for every managed platform", () => {
	assert.equal(clangFormat.version, "23.1.5");
	assert.equal(clangFormat.source, "PyPI");
	assert.deepEqual(Object.keys(clangFormat.assets).sort(), [
		"darwin-arm64",
		"darwin-x64",
		"linux-x64",
		"win32-x64",
	]);
	for (const [key, asset] of Object.entries(clangFormat.assets)) {
		assert.match(asset.sha256, /^[a-f0-9]{64}$/, `${key}: sha256`);
		assert.match(
			asset.url,
			/^https:\/\/files\.pythonhosted\.org\/packages\/[\w./-]+\.whl$/,
			`${key}: url`,
		);
		assert.equal(
			asset.archivePath,
			`clang_format/data/bin/clang-format${key.startsWith("win32") ? ".exe" : ""}`,
			`${key}: archivePath selects the native binary`,
		);
		assert.equal(
			asset.executable,
			key.startsWith("win32") ? "bin/clang-format.exe" : "bin/clang-format",
			`${key}: executable`,
		);
	}
});

for (const { relative, settingsKey } of goldens) {
	test(`${settingsKey}: ${relative} routes through the pinned clang-format`, () => {
		const { declaration } = goldenSetup(relative);
		const formatter = declaration.formatter;
		assert.equal(formatter.adapter, "stdin-binary");
		assert.equal(formatter.checkMode, "stdout-diff");
		assert.equal(formatter.settingsKey, settingsKey);
		assert.equal(formatter.dependency.name, "clang-format");
		assert.equal(formatter.dependency.version, clangFormat.version);
		assert.deepEqual(formatter.args, [
			"--assume-filename={path}",
			"--style=file",
			"--fallback-style=LLVM",
			"-",
		]);
	});
}

test("the live binary agrees with the manifest resolution", {
	skip: !pinnedBinary || !existsSync(pinnedBinary),
}, () => {
	const version = spawnSync(pinnedBinary, ["--version"], {
		encoding: "utf8",
	}).stdout.trim();
	assert.ok(
		version.startsWith(`clang-format version ${clangFormat.version}`),
		version,
	);
});

for (const { relative } of goldens) {
	test(`${relative} is byte-stable under the pinned clang-format`, {
		skip: !pinnedBinary || !existsSync(pinnedBinary),
	}, () => {
		const { declaration, goldenPath } = goldenSetup(relative);
		const content = readFileSync(goldenPath, "utf8");
		const formatted = runFormatter(declaration, goldenPath, content);
		if (formatted !== content) {
			const formattedLines = formatted.split("\n");
			const firstDiff = content
				.split("\n")
				.findIndex((line, index) => line !== formattedLines[index]);
			assert.fail(
				`${relative} diverges from the pinned formatter at line ${firstDiff + 1}`,
			);
		}
	});
}

test("dense one-line C reflows to multiple lines and stays put", {
	skip: !pinnedBinary || !existsSync(pinnedBinary),
}, () => {
	const { declaration, goldenPath } = goldenSetup(
		"languages/c/skill/example.c",
	);
	const dense = "int f(int x){if(x<2){return x;}return f(x-1)+f(x-2);}\n";
	const once = runFormatter(declaration, goldenPath, dense);
	assert.ok(once.split("\n").length > dense.split("\n").length, "no reflow");
	const twice = runFormatter(declaration, goldenPath, once);
	assert.equal(twice, once, "second run diverges");
});
