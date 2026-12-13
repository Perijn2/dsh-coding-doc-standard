/**
 * @module naming
 * @author Perijn Huijser
 * Checks identifier casing through language-pack tree-sitter queries.
 *
 * @remarks
 * Usage:
 *   Core principle: One query-driven pass enforces casing; packs declare the @name queries and styles, the engine runs them.
 *   Setup: A profile declares a naming block with a guide source, grammar name, and rules.
 *   Workflow: Validate the rules, parse the content once, run each rule's compiled query over the tree, and report violations by line.
 *   API guide: checkNaming returns sorted {line, message} findings, or throws ProviderUnavailableError when its dependencies fail; a rule's optional exemption sentence renders verbatim into its findings.
 *   Worked example: const findings = await checkNaming(content, profile);
 */

import { Parser } from "web-tree-sitter";
import {
	getCompiledQuery,
	loadGrammar,
	ProviderUnavailableError,
} from "./providers.mjs";

// ponytail: casing only; semantic language tooling is needed for acronym and legacy API policy.
const styles = {
	snake_case:
		/^[\p{Ll}\p{Lo}\p{Lm}\p{N}\p{M}]+(?:_[\p{Ll}\p{Lo}\p{Lm}\p{N}\p{M}]+)*$/u,
	UpperCamelCase: /^[\p{Lu}\p{Lt}\p{Lo}][\p{L}\p{N}\p{M}]*$/u,
	lowerCamelCase: /^[\p{Ll}\p{Lo}][\p{L}\p{N}\p{M}]*$/u,
	SCREAMING_SNAKE_CASE:
		/^[\p{Lu}\p{Lt}\p{Lo}\p{Lm}\p{N}\p{M}]+(?:_[\p{Lu}\p{Lt}\p{Lo}\p{Lm}\p{N}\p{M}]+)*$/u,
	MixedCaps: /^[\p{L}][\p{L}\p{N}\p{M}]*$/u,
	lowercase: /^[\p{Ll}\p{Lo}\p{Lm}\p{N}\p{M}]+$/u,
};

// Exclusion patterns are short pack-owned strings; compiling them once per
// process keeps the per-write cost off the hot path.
const regexCache = new Map();

function exempt(node, ancestors) {
	for (let parent = node.parent; parent; parent = parent.parent) {
		if (ancestors.includes(parent.type)) return true;
	}
	return false;
}

function identifier(node, grammar) {
	if (/string|quoted|literal/.test(node.type)) return null;
	let name = node.text;
	if (grammar === "rust") name = name.replace(/^r#/, "");
	if (grammar === "c_sharp") name = name.replace(/^@/, "");
	if (
		["swift", "kotlin", "scala"].includes(grammar) &&
		name.startsWith("`") &&
		name.endsWith("`")
	)
		return null;
	if (grammar === "ruby") name = name.replace(/[!?]$/, "");
	return name.replace(/^_+|_+$/g, "");
}

/**
 * Returns the cached exclusion regexp for one pattern.
 *
 * @param {string} pattern - Unicode pattern declared by a naming rule.
 * @returns {RegExp} The compiled pattern. An invalid pattern throws before it
 * is cached, so it keeps failing on every call instead of poisoning one.
 */
function exclusionRegex(pattern) {
	let expression = regexCache.get(pattern);
	if (!expression) {
		// The cache write follows the compile, so a failing pattern never
		// lands in the map.
		expression = new RegExp(pattern, "u");
		regexCache.set(pattern, expression);
	}
	return expression;
}

/**
 * Validates the naming declaration and normalizes its rules.
 *
 * @param {object} naming - Parsed naming declaration.
 * @returns {object[]} Rules with their exclusion pattern precompiled.
 * @throws {Error} When the declaration or a rule is malformed.
 */
function validateNamingRules(naming) {
	if (
		typeof naming.source !== "string" ||
		typeof naming.grammar !== "string" ||
		!Array.isArray(naming.rules)
	) {
		throw new Error("expected naming source, grammar and rules");
	}
	return naming.rules.map((rule) => {
		if (
			typeof rule.query !== "string" ||
			!Object.hasOwn(styles, rule.style) ||
			(rule.label !== undefined && typeof rule.label !== "string") ||
			(rule.excludeQuery !== undefined &&
				typeof rule.excludeQuery !== "string") ||
			(rule.excludeNamePattern !== undefined &&
				typeof rule.excludeNamePattern !== "string") ||
			(rule.skipAncestors !== undefined &&
				(!Array.isArray(rule.skipAncestors) ||
					rule.skipAncestors.some((type) => typeof type !== "string"))) ||
			(rule.exemption !== undefined && typeof rule.exemption !== "string")
		) {
			throw new Error("invalid naming rule");
		}
		return {
			...rule,
			exclude:
				rule.excludeNamePattern === undefined
					? null
					: exclusionRegex(rule.excludeNamePattern),
		};
	});
}

/**
 * Collects the node offsets one rule's exclusion query exempts.
 *
 * @param {string} grammar - Grammar name that owns the exclusion query.
 * @param {object} tree - Parsed tree the query runs against.
 * @param {object} rule - Normalized rule.
 * @returns {Promise<Set<string>>} startIndex:endIndex keys of exempt nodes.
 */
async function collectExcludedNodes(grammar, tree, rule) {
	const excluded = new Set();
	if (rule.excludeQuery === undefined) return excluded;
	const { query } = await getCompiledQuery(grammar, rule.excludeQuery);
	if (!query.captureNames.includes("name"))
		throw new Error("naming excludeQuery must capture @name");
	// Exemptions are keyed by byte offsets, not node identity: every rule in
	// one pass runs against the same tree, so an offset match is the only
	// comparison that can see a node this rule's query captured.
	for (const capture of query.captures(tree.rootNode)) {
		if (capture.name === "name")
			excluded.add(`${capture.node.startIndex}:${capture.node.endIndex}`);
	}
	return excluded;
}

/**
 * Runs one naming rule over the parsed tree and returns its findings.
 *
 * @param {string} grammar - Grammar name that owns the rule query.
 * @param {object} tree - Parsed tree the query runs against.
 * @param {object} rule - Normalized rule.
 * @param {object} naming - Validated naming declaration labeling the findings.
 * @returns {Promise<Array<{line: number, message: string}>>} The rule's
 * findings, deduplicated within the rule.
 */
async function applyRule(grammar, tree, rule, naming) {
	const excluded = await collectExcludedNodes(grammar, tree, rule);
	const { query } = await getCompiledQuery(grammar, rule.query);
	// Revalidated on every call, not just the first compile: a cached query
	// that compiles but captures no @name must keep failing like the original.
	if (!query.captureNames.includes("name"))
		throw new Error("naming query must capture @name");
	const findings = [];
	const seen = new Set();
	for (const match of query.matches(tree.rootNode)) {
		if (match.captures.some((capture) => capture.name === "exclude")) continue;
		for (const { name: capture, node } of match.captures) {
			if (
				capture !== "name" ||
				excluded.has(`${node.startIndex}:${node.endIndex}`) ||
				rule.exclude?.test(node.text) ||
				exempt(node, rule.skipAncestors ?? [])
			)
				continue;
			const name = identifier(node, grammar);
			if (!name || styles[rule.style].test(name)) continue;
			const line = node.startPosition.row + 1;
			// The exemption sentence is pack-declared, one complete sentence
			// including its trailing period, describing the exemption the rule's
			// own exclusions honor; it renders verbatim between the style
			// sentence and the guide source, and a rule without one renders
			// exactly as before.
			const message = `${rule.label ?? "Identifier"} '${node.text}' must use ${rule.style}.${rule.exemption ? ` ${rule.exemption}` : ""} See ${naming.source}.`;
			const key = `${line}:${message}`;
			if (!seen.has(key)) {
				seen.add(key);
				findings.push({ line, message });
			}
		}
	}
	return findings;
}

/**
 * Return naming violations for declarations selected by syntax queries.
 *
 * @param content (in) - Complete source text; never changed.
 * @param profile (in) - Optional naming object with informational source string,
 * grammar name and rules. Each rule has an inline query capturing @name, a style
 * (snake_case, UpperCamelCase, lowerCamelCase, SCREAMING_SNAKE_CASE, MixedCaps,
 * lowercase), optional label, excludeNamePattern (Unicode regexp on raw names),
 * skipAncestors (syntax node types), an optional exemption sentence — one
 * complete sentence describing the exemption the rule's exclusions honor,
 * rendered verbatim into every finding — and excludeQuery (inline query
 * capturing exempt names as @name). A match capturing @exclude is exempt.
 * @param options (in) - Optional; options.tree is a tree already parsed with
 * the naming grammar, reused instead of a fresh parse and never released.
 *
 * @returns One-based line/message findings, sorted by line and deduplicated;
 * absent naming returns an empty array. Strings and underscore-only names are
 * ignored, as are backtick-escaped Swift/Kotlin/Scala identifiers. Surrounding
 * underscores, Rust r#, C# @ and Ruby !/? do not affect casing.
 *
 * @throws {ProviderUnavailableError} When configuration, grammar, query or
 * parsing cannot be used. Inputs stay unchanged; the owned parser and tree are
 * released even on failure, and a caller-supplied options.tree is never
 * released. Profile queries and exclusion regexps are trusted configuration;
 * source text is parsed rather than scanned for declarations.
 *
 * @example
 * ```js
 * await checkNaming("anything", {}); // []
 * ```
 */
export async function checkNaming(content, profile, options = {}) {
	const naming = profile?.naming;
	if (naming == null) return [];
	let parser;
	let tree;
	try {
		const rules = validateNamingRules(naming);
		if (options.tree) {
			// Caller-owned tree from the engine: reuse it and never release it.
			tree = options.tree;
		} else {
			const language = await loadGrammar(naming.grammar);
			parser = new Parser();
			parser.setLanguage(language);
			tree = parser.parse(content);
			if (!tree) throw new Error("parser returned no syntax tree");
		}
		const findings = [];
		const seen = new Set();
		for (const rule of rules) {
			for (const finding of await applyRule(
				naming.grammar,
				tree,
				rule,
				naming,
			)) {
				const key = `${finding.line}:${finding.message}`;
				if (!seen.has(key)) {
					seen.add(key);
					findings.push(finding);
				}
			}
		}
		return findings.sort((left, right) => left.line - right.line);
	} catch (error) {
		throw new ProviderUnavailableError(
			`naming checker unavailable: ${error.message}`,
		);
	} finally {
		// Only the parser and tree created here are released; a caller-supplied
		// tree is deleted by its owner.
		if (parser) {
			try {
				tree?.delete();
			} finally {
				parser.delete();
			}
		}
	}
}
