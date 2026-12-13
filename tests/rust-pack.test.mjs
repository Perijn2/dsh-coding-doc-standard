/**
 * @module rust-pack-tests
 * @author Perijn Huijser
 * Verifies the Rust pack's gate declarations: attribute binding, header skips, sections, and formatter degradation.
 *
 * @remarks
 * Usage:
 *   Core principle: The engine never learns Rust syntax; the profile declares it, and the tests prove the declarations through the public engine boundary.
 *   Setup: Run with Node's built-in test runner from the package root; the repository packs are staged as user packs under an isolated home before the first registry use, and the degradation tests stage synthetic fixture registries with script binaries.
 *   Workflow: Bind inline Rust arrangements through the real gate with the formatting stage off, decode the declared section spellings, exclude malformed list declarations at load, and degrade a synthetic external-command formatter per policy.
 *   API guide: Binding, header, and section tests run validateCandidate or decodeUnitDoc over the embedded rust profile; registry tests run loadPacks over staged fixture packs; degradation tests run runFormatterAdapter and formatWithDeclaredFormatter against a fixture registry.
 *   Worked example: npm test
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { decodeUnitDoc } from "../src/engine/codec.mjs";
import {
	formatWithDeclaredFormatter,
	runFormatterAdapter,
} from "../src/engine/formatters.mjs";
import { getRegistry, loadPacks } from "../src/engine/registry.mjs";
import { validateCandidate } from "../src/hook/run.mjs";
import { stageUserPacks } from "./helpers/stage-user-packs.mjs";

// The registry loads the user root only, so the suite stages the repository
// packs as user packs before the first registry use.
stageUserPacks("doc-standard-rust-pack-");

const rustProfile = getRegistry().packs.get("rust").profiles.get("modern");

/**
 * Runs the real gate over one inline candidate with the formatting stage off.
 *
 * rustfmt is a project toolchain the suite cannot assume — the component is
 * missing on dev machines — so the formatting stage is disabled exactly the
 * way the audit probes disable it, and every remaining pass runs for real.
 *
 * @param {string} path - Candidate path selecting the covering pack.
 * @param {string} content - Inline candidate content.
 * @returns {Promise<string[]>} Gate finding lines.
 */
async function gateFindings(path, content) {
	const result = await validateCandidate(
		{ path, content },
		{ enabled: true, formatOnWrite: false },
	);
	return result.findings.map((finding) => finding.text);
}

/**
 * Creates and removes a temporary directory around an asynchronous test action.
 *
 * @param {(directory: string) => Promise<void>} action - Test action using the temporary directory.
 * @returns {Promise<void>} Completion after cleanup.
 */
async function withTemporaryDirectory(action) {
	const directory = await mkdtemp(join(tmpdir(), "rust-pack-"));
	try {
		await action(directory);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}

/**
 * Writes one script fixture into the temporary directory.
 *
 * @param {string} directory - Temporary directory holding the script.
 * @param {string} name - Script file name.
 * @param {string} program - Script body.
 * @returns {Promise<string>} The script path.
 */
async function writeScript(directory, name, program) {
	const path = join(directory, name);
	await writeFile(path, program);
	return path;
}

/**
 * Builds the registry-valid fixture profile the list-validation tests mutate.
 *
 * @param {object} [patch] - Per-section field patches: codec and units fields
 *   merge over the base document, and a declared formatter replaces none.
 * @returns {object} The profiles/modern/profile.json document to stage.
 */
function fixtureProfile(patch = {}) {
	const profile = {
		id: "modern",
		languageVersions: "*",
		extensions: [".fake"],
		codec: {
			headerSyntax: "line",
			headerToken: "#",
			fields: { summary: "Summary:" },
			...patch.codec,
		},
		units: {
			provider: "regex",
			pattern: "^([a-z]+)\\s*\\(",
			kind: "function",
			...patch.units,
		},
	};
	if (patch.formatter !== undefined) profile.formatter = patch.formatter;
	return profile;
}

/**
 * Builds the fixture external-command formatter declaration.
 *
 * @param {string} bin - Project binary the declaration runs.
 * @param {string[]} args - Arguments passed to the binary.
 * @returns {object} The formatter declaration.
 */
function fixtureFormatter(bin, args) {
	return {
		adapter: "external-command",
		checkMode: "stdout-diff",
		label: "fakefmt",
		settingsKey: "formatFake",
		dependency: { source: "project", bin },
		args,
		cleanExit: [0],
	};
}

/**
 * Stages one fixture pack under a packs root and loads the registry from it.
 *
 * @param {string} packsRoot - Temporary packs root passed to loadPacks.
 * @param {object} profileDocument - The profiles/modern/profile.json document.
 * @returns {Promise<object>} The registry loaded from the staged root.
 */
async function loadFixtureRegistry(packsRoot, profileDocument) {
	const packDir = join(packsRoot, "fake");
	await mkdir(join(packDir, "profiles", "modern"), { recursive: true });
	await writeFile(
		join(packDir, "pack.json"),
		JSON.stringify({
			id: "fake",
			label: "Fake",
			packVersion: "1.0.0",
			language: { name: "Fake", defaultProfile: "modern" },
			profiles: ["modern"],
		}),
	);
	await writeFile(
		join(packDir, "profiles", "modern", "profile.json"),
		JSON.stringify(profileDocument),
	);
	return loadPacks(packsRoot);
}

test("the rust profile declares the repair keys", () => {
	assert.deepEqual(rustProfile.codec.headerSkipPrefixes, ["#!["]);
	assert.deepEqual(rustProfile.units.docBinding.attributePrefixes, ["#["]);
	assert.deepEqual(rustProfile.units.sections, {
		parameters: "# Parameters",
		returns: "# Returns",
		errors: "# Errors",
		panics: "# Panics",
		safety: "# Safety",
		examples: "# Examples",
		notes: "# Notes",
	});
	assert.deepEqual(rustProfile.formatter.unavailablePatterns, [
		"is not installed for the toolchain",
	]);
	assert.match(
		rustProfile.formatter.unavailableHint,
		/rustup component add rustfmt/,
	);
});

test("binds a /// doc across a trailing derive attribute", async () => {
	assert.deepEqual(
		await gateFindings(
			"example.rs",
			`//! Summary: Binding probe.

/// A struct documented before its derive.
#[derive(Debug, Clone)]
pub struct Total {
	pub value: u8,
}
`,
		),
		[],
	);
});

test("binds a doc that follows the attribute (attribute-first)", async () => {
	assert.deepEqual(
		await gateFindings(
			"example.rs",
			`//! Summary: Binding probe.

#[derive(Debug)]
/// Documented after the attribute, directly above pub.
pub fn skill_order() {}
`,
		),
		[],
	);
});

test("binds a doc across a multi-line cfg attribute chain", async () => {
	assert.deepEqual(
		await gateFindings(
			"example.rs",
			`//! Summary: Binding probe.

/// Documented across a multi-line attribute chain.
#[cfg(all(
	feature = "probe",
	unix,
))]
pub fn multiline_attr() {}
`,
		),
		[],
	);
});

test("reports an attributed item that carries no doc", async () => {
	const findings = await gateFindings(
		"example.rs",
		`//! Summary: Binding probe.

#[derive(Debug)]
pub fn undocumented_attr() {}
`,
	);
	assert.equal(findings.length, 1);
	assert.match(
		findings[0],
		/Missing unit documentation for 'undocumented_attr'/,
	);
});

test("walks a no-declaration pack's units unchanged (Lua)", async () => {
	// The Lua pack declares no attribute or skip prefixes, so its walk must
	// stay byte-identical even where items sit adjacent without a blank line.
	assert.deepEqual(
		await gateFindings(
			"example.lua",
			`--- Author: Probe
--- Summary: A pack without the declarations walks unchanged.

--- Adds two numbers.
--- @param left (in) number: first operand
--- @param right (in) number: second operand
--- @return number: the sum
local function add(left, right)
	return left + right
end
--- Subtracts two numbers.
--- @param left (in) number: first operand
--- @param right (in) number: second operand
--- @return number: the difference
local function subtract(left, right)
	return left - right
end
`,
		),
		[],
	);
});

test("skips inner attributes above the //! header", async () => {
	assert.deepEqual(
		await gateFindings(
			"example.rs",
			`#![warn(missing_docs)]
#![no_std]

//! Summary: Inner attributes before the doc header.

/// Documented item.
pub fn inner_ok() {}
`,
		),
		[],
	);
});

test("skips inner attributes interleaved inside the header block", async () => {
	assert.deepEqual(
		await gateFindings(
			"example.rs",
			`#![warn(clippy::all)]
//! Author: Probe
//! Summary: Skip prefixes interleave with header lines.
#![allow(dead_code)]
//! Description: A skip line inside the block never ends the header.

/// Documented item.
pub fn interleaved() {}
`,
		),
		[],
	);
});

test("still reports the header when only inner attributes precede code", async () => {
	const findings = await gateFindings(
		"example.rs",
		`#![warn(missing_docs)]
#![no_std]

/// Documented item.
pub fn headerless() {}
`,
	);
	assert.equal(findings.length, 1);
	assert.match(findings[0], /Missing 'Summary:' in file header/);
});

test("decodes the declared section spellings into section entries", () => {
	const content = `/// Return the pipeline stage for a label.
///
/// # Parameters
///
/// * \`label\` (in) - the raw request label, any case.
///
/// # Returns
///
/// The stage key, or "unknown" when unmapped.
///
/// # Examples
///
/// \`\`\`
/// # fn main() {}
/// \`\`\`
pub fn stage_of(label: &str) -> &str {
	label
}
`;
	const doc = decodeUnitDoc(content, content.indexOf("pub fn"), rustProfile);
	assert.equal(doc.summary, "Return the pipeline stage for a label.");
	assert.deepEqual(doc.sections.parameters, [
		"* `label` (in) - the raw request label, any case.",
	]);
	assert.deepEqual(doc.sections.returns, [
		'The stage key, or "unknown" when unmapped.',
	]);
	assert.deepEqual(doc.sections.examples, ["``` # fn main() {} ```"]);
});

test("denies a direction-less parameter section", async () => {
	const findings = await gateFindings(
		"example.rs",
		`//! Summary: Section probe.

/// Return the pipeline stage for a label.
///
/// # Parameters
///
/// * \`label\` - the raw request label.
pub fn stage_of(label: &str) -> &str {
	label
}
`,
	);
	assert.equal(findings.length, 1);
	assert.match(findings[0], /missing a direction marker/);
	assert.match(findings[0], /stage_of/);
});

test("an empty section heading draws no finding", async () => {
	assert.deepEqual(
		await gateFindings(
			"example.rs",
			`//! Summary: Section probe.

/// Return the pipeline stage for a label.
///
/// # Parameters
///
/// # Returns
///
/// The stage key, or "unknown" when unmapped.
pub fn stage_of(label: &str) -> &str {
	label
}
`,
		),
		[],
	);
});

test("excludes a profile whose headerSkipPrefixes is not a string list", async () => {
	await withTemporaryDirectory(async (directory) => {
		for (const bad of ["not-an-array", [""], [42]]) {
			const registry = await loadFixtureRegistry(
				join(directory, "packs"),
				fixtureProfile({ codec: { headerSkipPrefixes: bad } }),
			);
			assert.equal(registry.packs.size, 0);
			assert.equal(registry.excluded.length, 1);
			assert.match(
				registry.excluded[0].reason,
				/invalid codec header skip prefixes/,
			);
		}
	});
});

test("excludes a profile whose attributePrefixes is not a string list", async () => {
	await withTemporaryDirectory(async (directory) => {
		for (const bad of ["not-an-array", [""], [42]]) {
			const registry = await loadFixtureRegistry(
				join(directory, "packs"),
				fixtureProfile({
					units: { docBinding: { attributePrefixes: bad } },
				}),
			);
			assert.equal(registry.packs.size, 0);
			assert.equal(registry.excluded.length, 1);
			assert.match(
				registry.excluded[0].reason,
				/invalid doc binding attribute prefixes/,
			);
		}
	});
});

test("excludes a profile whose unavailablePatterns is not a string list", async () => {
	await withTemporaryDirectory(async (directory) => {
		for (const bad of ["not-an-array", [""], [42]]) {
			const registry = await loadFixtureRegistry(
				join(directory, "packs"),
				fixtureProfile({
					formatter: {
						...fixtureFormatter("definitely-missing-fakefmt-12345", []),
						unavailablePatterns: bad,
					},
				}),
			);
			assert.equal(registry.packs.size, 0);
			assert.equal(registry.excluded.length, 1);
			assert.match(
				registry.excluded[0].reason,
				/invalid formatter unavailable patterns/,
			);
		}
	});
});

test("loads a fixture profile whose three lists are valid", async () => {
	await withTemporaryDirectory(async (directory) => {
		const registry = await loadFixtureRegistry(
			join(directory, "packs"),
			fixtureProfile({
				codec: { headerSkipPrefixes: ["#!["] },
				units: { docBinding: { attributePrefixes: ["#["] } },
				formatter: {
					...fixtureFormatter("definitely-missing-fakefmt-12345", []),
					unavailablePatterns: ["is not installed for the toolchain"],
				},
			}),
		);
		assert.equal(registry.packs.size, 1);
		assert.equal(registry.excluded.length, 0);
	});
});

test("degrades a toolchain-missing formatter signature per policy", async () => {
	await withTemporaryDirectory(async (directory) => {
		const shim = await writeScript(
			directory,
			"shim.mjs",
			`process.stderr.write("error: 'rustfmt' is not installed for the toolchain 'stable'.");
process.exit(1);
`,
		);
		const registry = await loadFixtureRegistry(
			join(directory, "packs"),
			fixtureProfile({
				formatter: {
					...fixtureFormatter(process.execPath, [shim]),
					unavailablePatterns: ["is not installed for the toolchain"],
					unavailableHint: "Run rustup component add rustfmt.",
				},
			}),
		);
		const candidate = { path: "example.fake", content: "alpha()\n" };
		const policy = { formatOnWrite: true, formatFake: true };
		const blocked = await runFormatterAdapter(
			candidate,
			{ ...policy, blockOnMissingFormatter: true },
			directory,
			{ registry },
		);
		assert.match(blocked, /Required formatter is unavailable/);
		assert.match(blocked, /Run rustup component add rustfmt\./);
		const allowed = await runFormatterAdapter(
			candidate,
			{ ...policy, blockOnMissingFormatter: false },
			directory,
			{ registry },
		);
		assert.equal(allowed, null);
		const blockedWrite = await formatWithDeclaredFormatter(
			candidate,
			{ ...policy, blockOnMissingFormatter: true },
			directory,
			{ registry },
		);
		assert.equal(blockedWrite.status, "unavailable");
		assert.equal(blockedWrite.blocked, true);
		assert.match(blockedWrite.message, /Required formatter is unavailable/);
		const allowedWrite = await formatWithDeclaredFormatter(
			candidate,
			{ ...policy, blockOnMissingFormatter: false },
			directory,
			{ registry },
		);
		assert.equal(allowedWrite.status, "unavailable");
		assert.equal(allowedWrite.blocked, false);
	});
});

test("leaves a clean-exit formatter unaffected by the patterns", async () => {
	await withTemporaryDirectory(async (directory) => {
		const echo = await writeScript(
			directory,
			"echo.mjs",
			'let s = ""; process.stdin.on("data", (c) => (s += c)).on("end", () => process.stdout.write(s));',
		);
		const registry = await loadFixtureRegistry(
			join(directory, "packs"),
			fixtureProfile({
				formatter: {
					...fixtureFormatter(process.execPath, [echo]),
					unavailablePatterns: ["is not installed for the toolchain"],
				},
			}),
		);
		const candidate = { path: "example.fake", content: "alpha()\n" };
		assert.equal(
			await runFormatterAdapter(
				candidate,
				{ formatOnWrite: true, formatFake: true },
				directory,
				{ registry },
			),
			null,
			"identical stdout means already formatted",
		);
		const result = await formatWithDeclaredFormatter(
			candidate,
			{ formatFake: true },
			directory,
			{ registry },
		);
		assert.equal(result.status, "formatted");
		assert.equal(result.changed, false);
	});
});

test("keeps the could-not-validate finding for a non-matching failure", async () => {
	await withTemporaryDirectory(async (directory) => {
		const failing = await writeScript(
			directory,
			"failing.mjs",
			`process.stderr.write("error: something else went wrong");
process.exit(1);
`,
		);
		const registry = await loadFixtureRegistry(
			join(directory, "packs"),
			fixtureProfile({
				formatter: {
					...fixtureFormatter(process.execPath, [failing]),
					unavailablePatterns: ["is not installed for the toolchain"],
				},
			}),
		);
		const finding = await runFormatterAdapter(
			{ path: "example.fake", content: "alpha()\n" },
			{ formatOnWrite: true, formatFake: true },
			directory,
			{ registry },
		);
		assert.match(finding, /fakefmt could not validate example\.fake/);
		assert.match(finding, /Exit: 1/);
	});
});

test("discovers documented const, static, type, and union items", async () => {
	assert.deepEqual(
		await gateFindings(
			"example.rs",
			`//! Summary: Unit-kinds probe.

/// A public constant.
pub const MAX_RETRIES: u8 = 3;

/// A public static.
pub static GLOBAL: u8 = 1;

/// A public type alias.
pub type StageKey = &'static str;

/// A public union.
pub union Bits {
	pub raw: u32,
}
`,
		),
		[],
	);
});

test("reports undocumented const, static, type, and union items", async () => {
	const findings = await gateFindings(
		"example.rs",
		`//! Summary: Unit-kinds probe.

pub const MAX_RETRIES: u8 = 3;

pub static GLOBAL: u8 = 1;

pub type StageKey = &'static str;

pub union Bits {
	pub raw: u32,
}
`,
	);
	assert.equal(findings.length, 4);
	for (const name of ["MAX_RETRIES", "GLOBAL", "StageKey", "Bits"]) {
		assert.ok(
			findings.some((line) =>
				line.includes(`Missing unit documentation for '${name}'`),
			),
			`expected a missing-documentation finding for ${name}`,
		);
	}
});

test("ignores private const, static, type, and union items", async () => {
	assert.deepEqual(
		await gateFindings(
			"example.rs",
			`//! Summary: Unit-kinds probe.

const MAX_RETRIES: u8 = 3;

static GLOBAL: u8 = 1;

type StageKey = &'static str;

union Bits {
	pub raw: u32,
}
`,
		),
		[],
	);
});

test("binds a doc across a blank line and an attribute chain", async () => {
	// The reviewer's blocker position: doc, blank, attribute, item. rustdoc
	// attaches across blank lines and attributes, so the gate must too.
	assert.deepEqual(
		await gateFindings(
			"example.rs",
			`//! Summary: Blank-bind probe for the reviewer's blocker.

/// Doc line.

#[derive(Debug)]
pub struct Total;
`,
		),
		[],
	);
});

test("a blank line above a collected doc still ends the doc block", async () => {
	// The blank-line tolerance must not run past a collected doc: the stray
	// parameters section above the blank must not bind to Bounded.
	assert.deepEqual(
		await gateFindings(
			"example.rs",
			`//! Summary: Blank-break probe.

/// # Parameters
///
/// * \`stray\` - no direction.

/// The real doc.
pub struct Bounded;
`,
		),
		[],
	);
});

// The mod item the two ceiling tests share: a block item with a doc that
// carries a direction-less parameters bullet, sitting directly above the
// probe item's doc.
const CEILING_PROBE = `//! Summary: Ceiling probe.

mod inner {
    /// Inner doc.
    ///
    /// # Parameters
    ///
    /// * \`x\` - no direction.
    pub fn inner_fn() {}
}
`;

test("a blank line ends the ceiling walk and the unit binds", async () => {
	// Control for the recorded depth-dip ceiling: the blank line ends the
	// walk, so Next binds its own doc. inner_fn's directionless bullet is
	// its own legitimate finding, not a leak.
	const findings = await gateFindings(
		"example.rs",
		`${CEILING_PROBE}
/// Outer doc.
#[derive(Debug)]
pub struct Next;
`,
	);
	assert.equal(findings.length, 1);
	assert.match(findings[0], /'inner_fn'/);
});

test("the depth dip can traverse a preceding block item (recorded ceiling)", async () => {
	// Pin of the documented ceiling: with no blank line, the mod's closing
	// brace dips the depth negative, the region stays falsely open, and the
	// walk collects the mod's doc into Next. Bounded to /// lines inside the
	// preceding item; grammar-declared attribute node ranges are the upgrade.
	const findings = await gateFindings(
		"example.rs",
		`${CEILING_PROBE}/// Outer doc.
#[derive(Debug)]
pub struct Next;
`,
	);
	assert.equal(findings.length, 2);
	assert.match(findings[1], /'Next'/);
	assert.match(findings[1], /Outer doc\./);
});

test("a bracket inside an attribute string skews the depth (recorded ceiling)", () => {
	// Pin of the string-blind ceiling: #[doc = "a]b"] nets −1, the region
	// stays falsely open, and the walk collects the previous item's doc.
	const content = `//! Summary: String-blind probe.

/// Doc for prev.
fn prev() {
    let x = 1;
}
#[doc = "a]b"]
pub struct Next;
`;
	const doc = decodeUnitDoc(
		content,
		content.indexOf("pub struct"),
		rustProfile,
	);
	assert.equal(doc.summary, "Doc for prev.");
});
