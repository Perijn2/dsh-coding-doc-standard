---
status: accepted
type: feat
slug: c-formatter-wiring
related: [c-golden-expansion]
---

# c formatter wiring

## Problem

Agents write dense C and C++ on purpose and rely on the formatter to normalize
it, exactly as the Python and shell packs do with ruff and shfmt. The C and
C++ packs declared no formatter: layout was prose-only, and the previous
position was that clang-format could not be provisioned portably. The
alternatives were measured: GNU indent 2.2.13 and uncrustify 0.84.0 reflow
dense code but have no distributable pinned binaries, no reliable per-file
config discovery (indent reads `.indent.pro` from CWD or HOME only;
uncrustify emits nothing at all without a mandatory config file), and no
first-class C++ story. clang-format wheels on PyPI carry native binaries for
every managed platform with the same pin-and-checksum shape ruff already uses.

## Acceptance criteria

- The repository shall provision clang-format 23.1.5 for every managed platform from the checksum-verified PyPI wheel, installing the native LLVM binary, not the wheel's Python launcher, at the path the C and C++ pack dependency declarations resolve.
- When a candidate `.c`, `.h`, `.cpp`, `.cc`, `.cxx`, `.hpp`, or `.hh` file is written, the gate shall normalize it with `clang-format --assume-filename <path> --style=file --fallback-style=LLVM -`, so the project's nearest `.clang-format` wins and a project without one gets LLVM density normalization.
- The repository shall keep its own C and C++ golden examples byte-identical to the pinned formatter's output under the repository's own `.clang-format`.
- If the pinned binary is absent, the test suite shall skip the live checks and keep asserting the manifest and declaration contract.
- When a pack contract changes, the agent shall bump that pack's `packVersion` in its `pack.json`, and the inventory, declarations, and tests shall agree on one pinned version.

## Related changes

- `feat/c-golden-expansion` — the goldens whose byte-stability criterion 3
  locks in.
