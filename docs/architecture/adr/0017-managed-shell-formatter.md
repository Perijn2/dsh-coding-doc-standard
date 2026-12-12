---
id: ADR-0017
status: accepted
date: 2026-12-12
deciders: [owner]
consulted: []
informed: []
requirements: [REQ-067, REQ-068, REQ-069, REQ-070, REQ-071, REQ-072]
diagrams: []
supersedes: null
superseded_by: null
verification: "Provisioning installs the digest-verified shfmt into the managed bin layout, the golden shell example is clean under the pinned flags, the gate denies a dirty shell write and passes it with formatShell off, the write-through tools route .sh/.bash through the pack declaration, and detailed verification runs the managed binary in diff mode."
evidence:
  - claim: "The shell profile declared codec, tree-sitter units, and no formatter, so formatterDeclarationFor returned null for .sh/.bash and the write-through tools refused the path; header and unit enforcement already worked, so only the formatter half of the shell profile was missing."
    artifact: "agent-eval/FINDINGS.md F-1 and F-4, languages/shell/profiles/modern/profile.json, src/host/write-through.mjs refusal"
    verified: owner
  - claim: "shfmt v3.13.1 reads standard input when no positional argument is given, takes --filename for the stdin name, detects the dialect from a shell shebang, documents -i 2 -ci -bn as the Google shell style flag set, and -d as the diff check; the release publishes bare binaries per platform with GitHub-computed SHA-256 digests."
    artifact: "cmd/shfmt/shfmt.1.scd at tag v3.13.1 and the GitHub release API for mvdan/sh v3.13.1"
    verified: owner
  - claim: "The Rust repair proved the whole pipeline for a non-selector formatter: a profile-declared formatter with a settingsKey, write-through routing through PACK_ROUTED_LANGUAGES, and a policy-gated unavailable path."
    artifact: "languages/rust/profiles/modern/profile.json formatter block and src/host/write-through.mjs"
    verified: owner
---

# Managed Native shfmt Formatter for Shell

## Context and Problem Statement

Shell scripts had header and unit enforcement but no formatter: the profile declared no formatter declaration, so `formatterDeclarationFor` returned null for `.sh`/`.bash` and the write-through tools refused the path outright. The personas mandate `write_formatted`/`edit_formatted` for source writes, so for shell the mandate was unsatisfiable and agents fell back to plain `write` — the eval measured the gap as SH-S1/SH-S2. The Rust repair had just proven the full pipeline for a formatter that is not a managed selector: a profile-declared formatter with its own settings key, write-through routing, and a policy-gated unavailable path. Shell needed the same shape with a plugin-managed binary instead of a project toolchain binary.

## Decision Drivers

- The formatter must check pending content from stdin without touching the file, deterministically, with a pinned version — the evidence-first intake gate every formatter profile must pass.
- Dialect detection must follow the content's shebang: the pack covers `.sh` and `.bash` with one grammar, and shfmt's auto-detection reads the shebang, with the `.sh` extension implying posix unless overridden.
- The flag set must be authoritative, not invented: shfmt's own man page documents `-i 2 -ci -bn` as the Google shell style set, the same guide the shell research selected.
- A managed binary needs the pin discipline Doxygen already uses: source, version, per-platform asset, SHA-256 digest, and a version check after install.
- The setting follows the managed-formatter convention: default on like Ruff, Biome, and Prettier — Rust's default-off is the project-toolchain exception.

## Considered Options

- Option A: project-provided shfmt — the profile declares `external-command` with `bin: "shfmt"`, resolved from PATH like Rust's rustfmt.
- Option B: a managed native binary — pinned release assets in `tools.json` with per-platform digests, provisioned into `<toolsRoot>/shfmt-<version>/bin/`, declared through the existing `legacy-engine-tools` dependency source.
- Option C: an npm-packaged shell formatter — an npm-function adapter over a JS shell formatter.

## Decision Outcome

Chosen option: **Option B**. The shell profile declares the formatter through the `stdin-binary` adapter with `checkMode: "stdout-diff"`, `settingsKey: "formatShell"`, and `args: ["--filename", "{path}", "-i", "2", "-ci", "-bn"]` — the filename hint makes EditorConfig resolvable and the shebang decides the dialect. The dependency resolves through `legacy-engine-tools` into `<toolsRoot>/shfmt-3.13.1/bin/shfmt`, the layout `resolveDependency` already resolves for Ruff, so the engine gains no new source case. `tools.json` pins the four platform assets of the Doxygen matrix with the release digests; `provisionShfmt` downloads through the existing digest-verified stream, copies into the managed bin layout, and checks `--version`. `formatShell` defaults on; `platform.mjs` gains the generic native asset/binary resolvers the Doxygen exports delegate to; write-through routing adds `shell` beside `rust`; the detailed verifier runs the managed binary in `-d` mode under the same flags. The golden `example.sh` is reformatted under the pinned flags — the golden is the contract — and the pack stamps 1.1.0 under the bump rule.

### Consequences

- Good, because every proper install carries the formatter: provisioning runs before the plugin is first used, and the unavailable path degrades per `blockOnMissingFormatter` like every other managed tool.
- Good, because the flag set is shfmt's own documented Google style and the golden proves it byte-for-byte with `-d`.
- Good, because the engine stays formatter-agnostic: the pack declares, the manifest pins, the provisioner installs, and the adapter contract runs.
- Bad, because shfmt is a Go binary the plugin now provisions: four platform assets to keep pinned, and a host outside the matrix gets the unavailable notice.
- Bad, because `legacy-engine-tools` is a historical name for a layout that now holds two provisioned binaries; the naming debt is recorded, not fixed.

### Confirmation

`tests/hook-runner.test.mjs` pins the shell declaration (adapter, check mode, label, settings key, dependency, args); `tests/write-through.test.mjs` pins the language routing and both write paths — the managed shfmt write with 2-space-indented inner bytes, and the formatShell-off pass-through reporting the formatter as none; `tests/toolchain.test.mjs` pins the default policy, the four checksum-verified assets, and the per-host binary resolution; `tests/dsh-integration.test.mjs` pins the catalog's `formatShell` toggle fields; the provisioning run installs the digest-verified binary on linux-x64; `npm run verify` on the golden exits 0; and the gate run denies a dirty shell write and passes it with `formatShell` off.

## Pros and Cons of the Options

### Option A

Good, because the engine already runs it: the external-command adapter, the PATH check, and the unavailable degradation exist from the Rust repair, and users who install shfmt themselves need no provisioning.

Bad, because a missing binary is the common case on a fresh machine: every shell write would block on `blockOnMissingFormatter` until the user installed the tool by hand, the version is unpinned per machine, and the flag set is not the managed default.

### Option B

Good, because provisioning gives every proper install the pinned binary with a verified digest; the layout reuses the Ruff resolution path with zero engine changes; the unavailable path, the settings toggle, and the write-through routing all ride mechanisms the Rust repair already proved.

Bad, because the plugin gains a fourth provisioned native tool and a second binary under `legacy-engine-tools`.

### Option C

Good, because an npm-function adapter would ride the existing dependency plumbing with no native download.

Bad, because no portable, deterministic JS shell formatter with Google-style fidelity exists at the pinned-version bar, and the npm-function adapter cannot return formatted text for the write-through tools.

## More Information

REQ-067 through REQ-072 are owned by `docs/architecture/requirements/formatter-adapters/`. The managed-native provisioning pattern is `docs/toolchain.md` and `docs/platform-support.md`; the selector-less routing precedent is the Rust formatter. Workstream context: `docs/plans/eval-findings-repair.md` (slice S3) and `agent-eval/FINDINGS.md` F-4.
