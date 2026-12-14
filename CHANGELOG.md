# Changelog

## [Unreleased]

### Added

- Shell writes format through the managed shfmt 3.13.1 formatter: the shell
  pack declares the Google-shell-style check, provisioning verifies the pinned
  release digest, and `formatShell` gates it like the other managed formatters.
- Naming rules may declare an `exemption` sentence; the gate renders it verbatim
  into every finding the rule produces, so a denial names its own escape hatch.
- The C golden example now demonstrates every documented kind — annotated
  constants, an enum with a one-line note per variant, a struct with per-field
  documents, `@return` entries written type first with `@retval` cases, and
  `@ref`/`@see` cross-links — with a blank documentation line between every tag
  group, verified clean under the pinned Doxygen 1.18.0 with warnings as errors.
- A repository test fails any pack golden that stacks a `@return` directly under
  a `@param` tag or an `@param` directly under the `@brief` summary line.
- C and C++ writes format through the managed clang-format 23.1.5 formatter:
  the packs declare `--style=file --fallback-style=LLVM` with the candidate's
  real path as `--assume-filename`, provisioning copies the native binary out
  of the checksum-verified PyPI wheel, the repository's own `.clang-format`
  keeps the goldens byte-stable, and `formatC`/`formatCpp` gate the check.

### Fixed

- A Python signature wrapped across lines no longer hides its docstring: the
  declaration walk keeps the docstring search below the closing bracket.
