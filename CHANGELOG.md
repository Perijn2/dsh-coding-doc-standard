# Changelog

## [Unreleased]

### Added

- Shell writes format through the managed shfmt 3.13.1 formatter: the shell
  pack declares the Google-shell-style check, provisioning verifies the pinned
  release digest, and `formatShell` gates it like the other managed formatters.
- Naming rules may declare an `exemption` sentence; the gate renders it verbatim
  into every finding the rule produces, so a denial names its own escape hatch.

### Fixed

- A Python signature wrapped across lines no longer hides its docstring: the
  declaration walk keeps the docstring search below the closing bracket.
