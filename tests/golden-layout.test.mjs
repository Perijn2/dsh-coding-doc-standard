/**
 * @module golden-layout-tests
 * @author Perijn Huijser
 * Verifies tag-group layout rules against every pack's golden example file.
 *
 * @remarks
 * Usage:
 *   Core principle: The golden is the copy-paste reference, so the master
 *   standard's blank-line-between-tag-groups rule must hold mechanically,
 *   not only in prose.
 *   Setup: None beyond the repository packs; the registry loads at import.
 *   Workflow: Scan each skill/example.* file and reject a @return tag that
 *   sits directly under a @param tag, or a @param tag directly under the
 *   @brief summary line.
 *   API guide: none; a node:test file.
 *   Worked example: npm test
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { getRegistry } from "../src/engine/registry.mjs";
import { stageUserPacks } from "./helpers/stage-user-packs.mjs";

// The registry loads the user root, so stage the repository packs first;
// on trees whose registry reads the package root the redirect is inert.
stageUserPacks("doc-standard-golden-layout-");

const PARAM_TAG = /@param\b/;
const RETURN_TAG = /@(?:return|returns)\b/;
const BRIEF_TAG = /@brief\b/;

/**
 * Collects tag-group adjacency violations in one golden file's text.
 *
 * @param {string} content - Complete golden file text.
 * @param {string} name - File label used in violation messages.
 * @returns {string[]} One message per violating line; empty when the file
 * separates every tag group with a blank documentation line.
 */
function tagGroupViolations(content, name) {
	const lines = content.split(/\r?\n/);
	const found = [];
	for (let index = 1; index < lines.length; index += 1) {
		const line = lines[index];
		const previous = lines[index - 1];
		if (RETURN_TAG.test(line) && PARAM_TAG.test(previous))
			found.push(
				`${name}:${index + 1}: @return sits directly under @param; separate the groups with a blank documentation line`,
			);
		if (PARAM_TAG.test(line) && BRIEF_TAG.test(previous))
			found.push(
				`${name}:${index + 1}: @param sits directly under @brief; tags never sit under the summary line`,
			);
	}
	return found;
}

test("every pack golden separates tag groups with a blank documentation line", () => {
	const violations = [];
	for (const pack of getRegistry().packs.values()) {
		const skillDirectory = join(pack.directory, "skill");
		if (!existsSync(skillDirectory)) continue;
		for (const name of readdirSync(skillDirectory)) {
			if (!name.toLowerCase().startsWith("example.")) continue;
			const content = readFileSync(join(skillDirectory, name), "utf8");
			violations.push(
				...tagGroupViolations(content, `${pack.manifest.id}/${name}`),
			);
		}
	}
	assert.deepEqual(violations, []);
});
