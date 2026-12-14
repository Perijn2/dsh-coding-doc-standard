# Pinned Formatter Toolchain

Author: Perijn Huijser

## Pre-write formatters

The hook uses fast, deterministic formatters that can process pending content
without rewriting the target file. Rust uses the project-provided `rustfmt` when
its opt-in pre-write setting is enabled; Clippy remains detailed-only because it
requires crate and dependency context.

| Profile | Tool | Exact version | Distribution |
|---|---|---:|---|
| Python | Ruff | `0.16.6` | PyPI, installed under `~/.dsh/plugins/coding-doc-standard/tools/` |
| TypeScript / JavaScript | `@biomejs/biome` | `2.5.12` | Production npm dependency |
| Rust (opt-in) | `rustfmt` | Project toolchain | Installed and selected by the project |
| Docker Compose | Prettier | `3.9.6` | Production npm dependency |
| Shell | shfmt | `3.13.1` | Official GitHub release binary; SHA-256 verified for Windows x64, Linux x64, and macOS arm64/x64 |
| C / C++ detailed verification | Doxygen | `1.18.0` | Official GitHub archive; SHA-256 verified for Windows x64, Linux x64, and macOS arm64/x64 |

Run `npm run provision-tools` after package installation. The pre-write setting
fails closed by default when a required pinned formatter is absent. Provisioning
first detects both `clang` and `clang++` on PATH or in declared platform paths;
only when either is missing does it invoke the host package manager. It never
performs a direct or speculative compiler download. Use `npm run provision-tools
-- --dry-run` to inspect the package-manager action without changing the host.

## Managed formatter command

`/code-formatter` resolves Ruff from the DSH-owned tool directory and resolves
Biome or Prettier from this package. It does not depend on the invoking agent's
`PATH`. Select one formatter profile and one workspace-relative file:

```text
/code-formatter --python --file test.py -- --line-length 100
/code-formatter --typescript --file src/main.ts
/code-formatter --javascript --file src/main.js
/code-formatter --docker-compose --file compose.yaml
```

The aliases `--ruff`, `--biome`, and `--prettier` are also accepted. Arguments
after `--` are passed to the formatter. Existing-file runs write formatting by
default; a forwarded `--check` requests check-only behavior. For pending content,
add either `--content-utf8 <quoted-text>` or `--content-base64 <base64>` while
keeping `--file` as the intended path. Direct UTF-8 is intended for content that
can be represented safely inside one quoted command argument; Base64 avoids quote
and escape ambiguity for arbitrary source. The command sends decoded content to
the selected formatter over stdin and returns formatted source under `Output:`
without creating the intended file.
Success and failure responses show the managed executable, effective arguments,
workspace, exit status, and captured formatter output. Missing-tool responses show
the expected path and the provisioning command.

## Pinned Doxygen verification

The native DSH-managed Doxygen installation supports pinned official assets for
Windows x64, Linux x64, macOS arm64, and macOS x64. Its archive SHA-256 is
verified before extraction; unsupported hosts fail closed with the supported-host
list. See `docs/platform-support.md` for runtime requirements and limitations.
Run project-level documentation checks with:

```text
node scripts/verify/verify.mjs --doxygen path/to/Doxyfile
```

The supplied Doxyfile must explicitly set `WARN_IF_UNDOCUMENTED`,
`WARN_IF_DOC_ERROR`, `WARN_AS_ERROR`, and `EXTRACT_ALL` to `YES`. The plugin does
not generate a Doxyfile because its inputs, excludes, and output location are
project-specific.

## Pinned shfmt formatting

The shell pack declares shfmt `3.13.1` through the `stdin-binary` adapter in
`languages/shell/profiles/modern/profile.json`. `npm run provision-tools`
downloads the host's official bare binary from the mvdan/sh GitHub release,
verifies its SHA-256 digest, and installs it under
`~/.dsh/plugins/coding-doc-standard/tools/shfmt-3.13.1/bin/` — no extraction
is involved. The pre-write gate pipes the candidate through
`shfmt --filename <path> -i 2 -ci -bn`, the Google shell style flag set the
shfmt man page documents, and diffs stdout; the detailed verifier runs the
same pinned binary in `-d` mode for `.sh` and `.bash` paths. The default-on
`formatShell` setting gates the check, and the settings catalog lists the
formatter because the pack declares it.

## Project-toolchain formatters

The Rust pack declares `rustfmt` through the `external-command` adapter in
`languages/rust/profiles/modern/profile.json`: when the project toolchain
provides `rustfmt` on PATH, the pre-write gate pipes the candidate through
`rustfmt --emit stdout` and diffs stdout; when the binary does not exist, the
check degrades per `blockOnMissingFormatter` with the pack's own
`unavailableHint`. The opt-in `formatRust` setting gates the check, and the
settings catalog lists the formatter because the pack declares it.

## Managed clang-format for C and C++

The C and C++ packs declare clang-format `23.1.5` through the `stdin-binary`
adapter in `languages/c/profiles/modern/profile.json` and
`languages/cpp/profiles/modern/profile.json`. `npm run provision-tools`
downloads the host's PyPI wheel, verifies its SHA-256 digest, and copies the
native LLVM binary out of the wheel archive into
`~/.dsh/plugins/coding-doc-standard/tools/clang-format-23.1.5/bin/`; the
wheel's Python launcher is not executed because it only imports with the
wheel root on `sys.path`. The pre-write gate pipes the candidate through
`clang-format --assume-filename <path> --style=file --fallback-style=LLVM -`,
so the project's own `.clang-format` always wins and a project without one
gets LLVM density normalization, and diffs stdout. The repository ships its
own `.clang-format` matching the goldens, so pack examples stay byte-stable
under the same binary. The opt-in `formatC` and `formatCpp` settings gate the
check, and the settings catalog lists the formatter because the packs declare
it.

## Settings

The Settings page exposes one expandable card per language profile. Each card
uses one documentation control for both file/header and supported public-unit
checks, shows its formatter control when available, and exposes custom adapter
command, argument, working-directory, and timeout fields when project-owned
public-unit hooks are supported. Global controls pause all documentation checks,
pause all formatter checks, or choose whether unavailable formatters fail closed.
