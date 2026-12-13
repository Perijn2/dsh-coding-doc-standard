/**
 * @module native-platform
 * @author Perijn Huijser
 * Resolves pinned native tool assets for the host platform.
 *
 * @remarks
 * Usage:
 *   Core principle: One manifest lookup maps a host platform to its pinned
 *   asset, so provisioning and verification can never disagree about the
 *   installed binary.
 *   Setup: Import from the provisioner, the verifier, and the tests; the
 *   manifest lives in src/policy/tools.json.
 *   Workflow: Compose the platform key, look up the pinned asset, and derive
 *   the managed executable path from its declared name.
 *   API guide: resolveNativeAsset returns null for an unsupported host, so
 *   callers warn or fail closed instead of guessing a binary that does not
 *   exist; the Doxygen exports delegate to the generic trio.
 *   Worked example: resolveNativeAsset(tools.shfmt, "linux", "x64")
 */

import { join } from "node:path";

/**
 * Builds the manifest key for one host platform and CPU architecture.
 *
 * @param {string} [platform] - Node process platform identifier.
 * @param {string} [arch] - Node process architecture identifier.
 * @returns {string} Key of the form "<platform>-<arch>".
 */
export function platformKey(platform = process.platform, arch = process.arch) {
	return `${platform}-${arch}`;
}

/**
 * Resolves the pinned asset one native tool manifest entry declares for a host.
 *
 * @param {{assets?: Record<string, unknown>}} manifest -
 *   One entry of the tool manifest.
 * @param {string} [platform] - Node process platform identifier.
 * @param {string} [arch] - Node process architecture identifier.
 * @returns {{url: string, sha256: string, executable: string, archivePath?: string} | null}
 *   The pinned asset, or null when the host has no official binary. archivePath
 *   sits on archived assets only; a bare binary carries url, sha256, and
 *   executable alone.
 */
export function resolveNativeAsset(
	manifest,
	platform = process.platform,
	arch = process.arch,
) {
	return manifest?.assets?.[platformKey(platform, arch)] ?? null;
}

/**
 * Resolves the pinned Doxygen asset for one host.
 *
 * @param {{version: string, assets?: Record<string, {url: string, sha256: string, archivePath: string, executable: string}>}} manifest -
 *   The `doxygen` entry of the tool manifest.
 * @param {string} [platform] - Node process platform identifier.
 * @param {string} [arch] - Node process architecture identifier.
 * @returns {{url: string, sha256: string, archivePath: string, executable: string} | null}
 *   The pinned asset, or null when the host has no official binary.
 */
export function resolveDoxygenAsset(
	manifest,
	platform = process.platform,
	arch = process.arch,
) {
	return resolveNativeAsset(manifest, platform, arch);
}

/**
 * Builds the DSH-managed installation root for one named tool and version.
 *
 * @param {string} dataRoot - Plugin tools directory holding versioned roots.
 * @param {string} name - Tool name owning the root.
 * @param {string} version - Pinned tool version.
 * @returns {string} Absolute installation root path.
 */
export function nativeInstallRoot(dataRoot, name, version) {
	return join(dataRoot, `${name}-${version}`);
}

/**
 * Builds the DSH-managed installation root for one pinned Doxygen version.
 *
 * @param {string} dataRoot - Plugin tools directory holding versioned roots.
 * @param {string} version - Pinned Doxygen version.
 * @returns {string} Absolute installation root path.
 */
export function doxygenInstallRoot(dataRoot, version) {
	return nativeInstallRoot(dataRoot, "doxygen", version);
}

/**
 * Resolves the managed executable path one named native tool installs to.
 *
 * @param {string} dataRoot - Plugin tools directory holding versioned roots.
 * @param {string} name - Tool name owning the installation root.
 * @param {{version: string, assets?: Record<string, {executable: string}>}} manifest -
 *   One entry of the tool manifest.
 * @param {string} [platform] - Node process platform identifier.
 * @param {string} [arch] - Node process architecture identifier.
 * @returns {string | null} Absolute executable path, or null when unsupported.
 */
export function resolveNativeBinary(
	dataRoot,
	name,
	manifest,
	platform = process.platform,
	arch = process.arch,
) {
	const asset = resolveNativeAsset(manifest, platform, arch);
	if (!asset) return null;
	return join(
		nativeInstallRoot(dataRoot, name, manifest.version),
		asset.executable,
	);
}

/**
 * Resolves the managed Doxygen executable path for the host.
 *
 * @param {string} dataRoot - Plugin tools directory holding versioned roots.
 * @param {{version: string, assets?: Record<string, {executable: string}>}} manifest -
 *   The `doxygen` entry of the tool manifest.
 * @param {string} [platform] - Node process platform identifier.
 * @param {string} [arch] - Node process architecture identifier.
 * @returns {string | null} Absolute executable path, or null when unsupported.
 */
export function resolveDoxygenBinary(
	dataRoot,
	manifest,
	platform = process.platform,
	arch = process.arch,
) {
	return resolveNativeBinary(dataRoot, "doxygen", manifest, platform, arch);
}

/**
 * Lists the platform keys the manifest pins.
 *
 * @param {{assets?: Record<string, unknown>}} manifest - The `doxygen` manifest entry.
 * @returns {string[]} Sorted supported platform keys.
 */
export function supportedDoxygenPlatforms(manifest) {
	return Object.keys(manifest?.assets ?? {}).sort();
}
