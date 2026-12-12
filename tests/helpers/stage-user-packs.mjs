/**
 * @module stage-user-packs-helper
 * @author Perijn Huijser
 * Redirects HOME at a temp directory and stages the repository packs there.
 *
 * @remarks
 * Usage:
 *   Core principle: The plugin ships no bundled packs, so suites that need
 *   the registry stage the repository languages/ directory as user packs
 *   under a redirected home, exactly like imported zips would land.
 *   Setup: Call stageUserPacks once per test file, before any registry use;
 *   each test file runs in its own process, so the redirect never leaks.
 *   Workflow: The helper creates a fresh home, points HOME and USERPROFILE
 *   at it, copies every languages/ pack directory into the user pack root
 *   beneath it, and links the provisioned tools directory from the
 *   pre-redirect home when one exists, so formatter and adapter resolution
 *   keeps finding the pinned binaries under the redirected home. RUSTUP_HOME
 *   points at the pre-redirect home's rustup home when one exists, because
 *   the rustup proxies resolve their toolchain through HOME.
 *   API guide: stageUserPacks(label) returns { home, userRoot }.
 *   Worked example: const { home } = stageUserPacks("doc-standard-engine-");
 */

import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	symlinkSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

/**
 * Redirects the home directory at a fresh temp directory and copies every
 * repository pack into the user pack root beneath it.
 *
 * The provisioned tools directory of the pre-redirect home is linked into
 * the staged home when it exists, because the formatter tools root resolves
 * through HOME at call time; a home without provisioned tools simply gets no
 * link, and the resolution then answers unavailable exactly as it would for
 * a fresh profile. RUSTUP_HOME points at the pre-redirect home's rustup home
 * when one exists, so the rustup proxies find their toolchain under the
 * redirected home.
 *
 * @param {string} label (in) - Temp-directory prefix naming this suite's home.
 * @returns {{home: string, userRoot: string}} The staged home and user pack root.
 *
 * @example
 * const { home, userRoot } = stageUserPacks("doc-standard-engine-");
 * // home:  /tmp/doc-standard-engine-XXXXXX
 * // userRoot: <home>/.dsh/plugins/coding-doc-standard/packs
 */
export function stageUserPacks(label) {
	// The tools directory and the rustup home resolve through the
	// pre-redirect home before it is replaced; homedir() reads the
	// environment at call time.
	const previousRoot = join(
		homedir(),
		".dsh",
		"plugins",
		"coding-doc-standard",
	);
	const previousTools = join(previousRoot, "tools");
	const previousRustup = join(homedir(), ".rustup");
	const home = mkdtempSync(join(tmpdir(), label));
	process.env.USERPROFILE = home;
	process.env.HOME = home;
	const pluginRoot = join(home, ".dsh", "plugins", "coding-doc-standard");
	const userRoot = join(pluginRoot, "packs");
	mkdirSync(dirname(userRoot), { recursive: true });
	const languagesRoot = join(packageRoot, "languages");
	for (const entry of readdirSync(languagesRoot, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		cpSync(join(languagesRoot, entry.name), join(userRoot, entry.name), {
			recursive: true,
		});
	}
	// The link keeps the pinned formatter binaries reachable under the
	// redirected home; rmSync on the staged home removes the link only.
	if (existsSync(previousTools) && !existsSync(join(pluginRoot, "tools")))
		symlinkSync(previousTools, join(pluginRoot, "tools"), "dir");
	// rustup resolves its toolchain through RUSTUP_HOME before HOME; a
	// machine without a rustup home leaves the variable unset, and the
	// rust tools then answer unavailable exactly as a fresh profile would.
	if (existsSync(previousRustup)) process.env.RUSTUP_HOME = previousRustup;
	return { home, userRoot };
}
