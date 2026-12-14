---
status: accepted
date: 2026-12-14
decision-makers: "Perijn Huijser (maintainer)"
---

# clang format via wheel

## Context and Problem Statement

C and C++ need a managed formatter so dense agent-written code normalizes on
write the way Python (ruff) and shell (shfmt) code already do. The plugin's
provisioning contract requires a pinned version with a checksum-verified,
platform-appropriate executable. Two alternatives and one integration shape
were measured before deciding.

## Considered Options

- **GNU indent 2.2.13** — measured: reflows dense code and even preserves the
  goldens' Doxygen blocks, but it ships source only (no official binaries for
  any platform), reads its config from CWD or HOME instead of the file's
  directory, and normalizes every project into GNU house style with a weak C++
  grammar. Rejected: no distributable pin, unreliable config location.
- **uncrustify 0.84.0** — measured: emits nothing at all without a config file
  it refuses to search for; releases carry Windows binaries and a source
  tarball only. Rejected: the opposite of the zero-config Ruff-shaped job, no
  distributable pin.
- **clang-format 23.1.5 via the PyPI wheel's Python launcher** — rejected
  shape: the `bin/clang-format` entry point is a Python script that fails with
  `ModuleNotFoundError` when executed directly, because its package only
  resolves from the wheel root on `sys.path`.
- **clang-format 23.1.5 via the PyPI wheel's native binary** (chosen) — the
  wheel is a checksum-verified ZIP carrying the real LLVM executable at
  `clang_format/data/bin/clang-format` for win/linux/mac; provisioning copies
  it into the managed `bin/` layout the packs' dependency declarations
  resolve, the same wheel-based pin ruff already uses.

## Decision Outcome

Chosen option: "clang-format 23.1.5 via the PyPI wheel's native binary",
because it is the only candidate that is simultaneously zero-config sane
(`-style=file` honors the project, `--fallback-style=LLVM` normalizes when
absent — the exact ruff-without-ruff.toml semantics), C++-capable, and
distributable as a pinned checksum-verified asset for every managed platform.

## Consequences

- Provisioning gains a wheel branch that extracts via `python -m zipfile`,
  because GNU `tar` cannot open ZIP on Linux; Python is already a hard
  dependency of the ruff pin.
- `--fallback-style` accepts only predefined style names (inline JSON is
  rejected by the binary), so the no-config house default is a preset, not an
  inline table; the repository pins its own style with a `.clang-format` file
  instead.
- The gate must pass the candidate's real path as `--assume-filename`;
  without it, stdin-based discovery searches from the process CWD and the
  project's `.clang-format` becomes invisible.
