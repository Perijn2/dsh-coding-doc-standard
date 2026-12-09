# Rust Pack Documentation Repair

Status: approved 2026-12-09 — implementation handoff (slice E first)
Author: lead (assessment + plan, 2026-12-09)
Evidence: lead inspection + measured gate runs; probe scripts in `.temp/rust-audit/`

## Goal

Bring the Rust pack back to the standard's documentation contract. After this
change:

1. The golden `example.rs` and the pack skill teach the full universal
   skeleton in native rustdoc syntax — Parameters with direction markers,
   Returns, Examples (executable doctests), Notes, and the Rust-native
   Panics/Errors/Safety sections — the way the Python, TypeScript, Lua, C,
   and Go packs teach it.
2. The write gate binds a `///` document across `#[...]` attributes and
   inner `#![...]` attributes, so idiomatic Rust (doc first, derive after,
   crate-level inner attributes) no longer false-positives.
3. Declared section spellings decode; the parameter direction check engages
   for Rust; the units query names every documented public kind.
4. Doctests run in detailed verification; the rustfmt declaration degrades
   per policy when the toolchain lacks the component instead of hard-blocking.

Success criteria (measured):

1. **Binding** — gate runs (`validateCandidate`, formatting off):
   - `///` doc + `#[derive(...)]` + `pub struct` → no findings.
   - `#[derive(...)]` + `///` doc + `pub struct` (attribute-first) → no findings.
   - Multi-line `#[cfg(all(...))]` between doc and item → no findings.
   - Attributed item with no doc → `Missing unit documentation` finding.
   - `#![warn(...)]` / `#![no_std]` above the `//!` header → header decodes,
     no `Missing 'Summary:'` finding; inner attributes with no `//!` block
     at all → finding still reported.
2. **Sections** — `# Parameters` bullets decode as section entries; a
   direction-less section is denied with the direction finding; an empty
   section heading produces no finding; every other pack decodes unchanged
   (`npm test` fully green).
3. **Units query** — `pub const`, `pub static`, `pub type`, `pub union` are
   discovered as units: documented → clean, undocumented → finding,
   private → ignored.
4. **Golden** — the rewritten `example.rs` passes:
   (a) `tests/engine.test.mjs` "every pack decodes its own golden example
   without findings"; (b) doctests pass — bare single-file
   `rustdoc --test --edition 2021 languages/rust/skill/example.rs` collects
   them but cannot link the documented crate (E0463, the rust#50784 class),
   so the per-file proof is the two-step `rustc --crate-type lib` +
   `rustdoc --test --extern example=…rlib`, and the in-crate proof is
   `cargo test --doc`; (c) `rustfmt --check` clean once the component is
   installed; (d) the opt-in rustdoc adapter's `missing_docs` is clean.
5. **Formatter degradation** — an external-command formatter exiting 1 with
   the toolchain-missing signature yields the policy-gated unavailable
   message (`blockOnMissingFormatter: true`) or `null` (false), on both the
   gate path (`runFormatterAdapter`) and write-through
   (`formatWithDeclaredFormatter`); a healthy formatter is unaffected.
6. `npm test` fully green; `node scripts/verify/verify.mjs` passes in this
   repository.
7. The skill teaches exactly the section spellings the profile declares, and
   every section the golden uses is declared.

## Diagnosis (evidence, 2026-12-09)

Compressed from the full assessment; all findings re-verified with
`validateCandidate` and `pack-probe` runs on this machine.

- **F1 (blocker) — golden demonstrates no unit-document skeleton.** All 8
  gate-discovered units in `languages/rust/skill/example.rs` carry a single
  summary line (lines 19, 24, 32, 38, 44, 49, 56, 63). No Parameters,
  Returns, Example, Notes, doctests, or constants. `record`
  (example.rs:49-53) has a parameter, a return, and a hidden clamp contract
  (`-273.15..1000.0`) and documents none. The standard calls the golden "the
  reference … copy from the golden file". The intended shape exists only in
  `doc-probes/example.rs:7-19` (`# Arguments` + direction + `# Returns`),
  which the probe README demotes to "not a set of golden examples".
- **F2 (blocker) — SKILL.md teaches no section grammar.** 88 lines: naming,
  header, "Unit documents" (lines 56-75, summary-line only), "Other public
  kinds" (lines 77-88, enum variants only). Python (120 lines), TS (139),
  Lua (105), C (73) each teach the parameter/return/example skeleton; Rust
  teaches none. An agent following the pack produces summary-only rustdoc —
  the observed divergence.
- **F3 (major) — attribute breaks doc binding; the skill codifies the
  workaround.** tree-sitter-rust makes `attribute_item` a sibling of the
  item node (verified via `--tree`); `collectUnits` takes `node.startIndex`
  (`src/engine/providers.mjs:188`) so the offset lands on `pub`;
  `collectPrecedingLines` (`src/engine/codec.mjs:265-277`) stops at the first
  non-token line. Measured: doc + `#[derive]` + `pub struct` →
  `Missing unit documentation for 'Attributed'`. Only attribute-first /
  doc-last passes. rustdoc itself attaches in both orders and across blank
  lines (verified with `rustdoc --crate-type lib`). SKILL.md:70-71 ("no
  attribute or blank line between the last `///` line and `pub`") encodes the
  defect as an authoring rule; the blank-line half is stricter than engine
  and rustdoc (blank-line gap verified passing).
- **F4 (major) — no `units.sections` declared.** Rust profile
  (profile.json:36-44) declares none; Lua is the only pack that does
  (lua profile.json:32-36). Measured: `decodeUnitDoc` folds everything past
  the first line into `summary` (the probe file decodes as one blob);
  `contract.mjs:76-85` fires the direction check only when
  `sections.parameters` exists → Lua is the only pack with direction
  enforcement. REQ-009 never engages for Rust.
- **F5 (major) — units.scm misses const/static/type/union.** units.scm:4-8
  captures only fn/struct/enum/trait/mod. Verified: `pub const`, `pub
  static`, `pub type`, `pub union`, `macro_rules!` are invisible to the gate
  while the naming rules do check their names (profile.json:60-74).
- **F6 (major) — doctests: no guidance, no runner.** The main standard:
  doctest-runner languages get executed examples, run by
  `/coding-doc-verify`. `scripts/verify/verify.mjs:168` runs
  `python -m doctest`; the `.rs` branch (lines 177-178) runs `cargo fmt
  --check` + `cargo clippy` — no doctest run. The skill never mentions
  doctests; the golden has none. API guidelines C-EXAMPLE/C-QUESTION-MARK
  untaught.
- **F7 (major) — formatter hard-blocks on a component-less rustup shim.**
  Degradation fires only on ENOENT (`src/engine/formatters.mjs:228-233`); a
  rustup proxy runs and exits 1 ("not installed for the toolchain") →
  blocking "could not validate". Durable policy: `formatRust: true` +
  `blockOnMissingFormatter: true`; no rustfmt component in either toolchain
  on this machine. Measured: the golden example itself fails the live gate
  at the formatting pass. `tests/hook-runner.test.mjs:359-383` already knows
  the shim can be "broken"; the gate does not.
- **F8 (minor) — inner attributes before the header kill the header.**
  `collectLineHeader` (codec.mjs:53-91) starts at offset 0 (preamble handles
  only shebang). Verified: `#![warn(missing_docs)]` above the `//!` header →
  `Missing 'Summary:' in file header`.
- **F9 (nit) — the blank-line rule is stricter than engine and rustdoc.**
  Folded into F3's fix.
- **Decoding fact that shapes the design:** `decodeUnitDoc` merges
  consecutive non-spelling lines into the previous entry (codec.mjs:419-421).
  Verified: two adjacent `# Parameters` bullets decode as ONE entry (blank
  lines do not split). Heading-style sections therefore give section-level,
  not entry-level, direction enforcement.

## Design decisions (fixed — do not re-decide)

1. **Section spellings (D1 — rustdoc headings).** Rust profile `units`:
   `sections` declares exactly:
   `parameters: "# Parameters"`, `returns: "# Returns"`, `errors: "# Errors"`,
   `panics: "# Panics"`, `safety: "# Safety"`, `examples: "# Examples"`,
   `notes: "# Notes"`. Parameter entries are bullets:
   `` * `name` (in) - constraint prose`` (the probe file's bullet grammar,
   name in backticks, direction marker, `-` separator). The probe file keeps
   its `# Arguments` spelling — probes are not goldens.
2. **Direction enforcement is section-level for Rust — recorded limitation.**
   The codec merges adjacent bullets into one entry (design fact above), so
   the gate requires at least one direction marker in the section; the skill
   and review require the marker on every bullet. The standard's layout
   grammar wins ("entries of one group stay adjacent" — bullets stay
   adjacent, no blank lines between them). Recorded upgrade path: blank-line
   entry splitting in `decodeUnitDoc` (verified safe for the Lua pack) or a
   declared entry marker, if entry-level enforcement is ever wanted.
3. **Golden module (D2 — the shared retry module).** The golden mirrors
   `languages/python/skill/example.py` item-for-item in rustdoc syntax:
   header (Author/Summary/Description+quickstart/Changelog), a documented
   `pub const` (meaning, unit, range, change-owner), a `Budget` enum (type
   doc, one-fact variant docs, `# Examples` choice table), a
   `TransientNetworkError` struct, a `RetryReport` struct (one-fact `///`
   per pub field), and `call_with_retry` with `# Parameters` (direction
   bullets), `# Returns` (every case + never-panics claim), `# Examples`
   (executable doctests), `# Notes` (interval → Patient blocks ~45 s).
   Implementation constraints: std only (`std::time::Duration`,
   `std::thread::sleep`); the `Result` error type closes the failure channel
   (documented honestly, no invented propagation case); doctests use
   `Budget::Once` only so none sleeps 5 s; hidden setup lines prefixed `#`;
   `assert_eq!`-style; `#[derive(Debug)]` on the structs — which also
   exercises the F3 binding fix in the golden itself. Naming must satisfy the
   existing rules: UpperCamelCase types/variants, snake_case fns/fields,
   SCREAMING_SNAKE const.
4. **Attribute-aware doc binding (D4 — scan-side, profile-declared, Rust
   opt-in).** New optional profile key `units.docBinding.attributePrefixes`
   (Rust: `["#["]`). In `collectPrecedingLines`, per line above the unit,
   trimStart then: token match → collect; else if inside an attribute region
   or the line starts with a declared prefix → skip it, tracking net bracket
   depth (`([{` = +1, `)]}` = −1) until depth ≤ 0 (handles multi-line
   `#[cfg(all(...))]`); else → stop. The token check runs first, so doc lines
   are never eaten. Safety argument: `#[...]` is the only `#`-prefixed form
   that can legally sit above an item mid-file (`#![` is module-level), and a
   previous item's declaration line always terminates the upward walk, so an
   attribute chain can only be skipped into the doc that binds to it. Mark
   the heuristic's ceiling with a `// ponytail:` comment (bracket counting is
   string-blind; upgrade path = grammar-declared attribute node ranges).
   The engine never learns the syntax: packs that declare no prefixes are
   byte-identical.
5. **Inner-attribute-tolerant header.** New optional profile key
   `codec.headerSkipPrefixes` (Rust: `["#!["]`). In `collectLineHeader`, a
   line starting with a declared prefix is skipped wherever it appears
   relative to the token lines — before the first token line or inside the
   block; it is never header text and never ends the header. Blank-line
   termination and the sawBlank tolerance are unchanged.
6. **Empty-section guard.** `contract.mjs` direction loop skips entries that
   are empty after trim (a heading with nothing under it decodes to an empty
   entry and must not draw a finding).
7. **Formatter degradation (F7).** New optional formatter declaration key
   `unavailablePatterns` (Rust: `["is not installed for the toolchain"]`).
   In `runStdinCapture` (`src/engine/formatters.mjs`), after the ENOENT
   check and before the generic non-clean-exit branch: when the exit is not
   clean and any declared pattern matches the captured output, return
   `{ finding: unavailable(formatter, policy), formatted: null,
   unavailable: true }`. One insertion point covers both `runFormatterAdapter`
   (gate) and `formatWithDeclaredFormatter` (write-through, which already
   maps `unavailable` to status `unavailable` + `blocked`). Update the Rust
   profile's `unavailableHint` to name the real fix:
   `rustup component add rustfmt`.
8. **Profile load validation.** The three new keys validate when present, in
   the existing "validate when declared" style (`src/engine/registry.mjs`):
   `headerSkipPrefixes` (validateCodec branch), `attributePrefixes`
   (units/docBinding branch of validateProfile), `unavailablePatterns`
   (validateFormatter) — each must be an array of non-empty strings when
   present; otherwise the pack names itself at load.
9. **units.scm kinds (F5).** Add
   `(const_item (visibility_modifier))`, `(static_item (visibility_modifier))`,
   `(type_item (visibility_modifier))`, `(union_item (visibility_modifier))`
   alongside the existing five patterns. `macro_definition` is deferred
   (binding untested; `#[macro_export]` hits the attribute chain) — recorded.
10. **Doctest verification (D3).** `verify.mjs` `.rs` branch gains
    `execute("cargo", ["test", "--doc"])` beside fmt/clippy — crate-wide,
    consistent with the branch's existing crate assumption. The golden's own
    doctests are checked per file at verification time with
    `rustdoc --test --edition 2021 languages/rust/skill/example.rs` (the
    golden is self-contained; `rustdoc --test` needs no crate).
11. **Skill structure (F2).** Keep frontmatter, intro, Declaration naming.
    Keep File header, plus: inner attributes may precede or follow the
    `//!` header (the gate tolerates either). Replace "Unit documents" with
    the full skeleton: imperative first line; the declared section inventory
    with exact spellings; blank `///` line between sections; one-line blocks
    allowed exactly for enum variants, fields, and constants; parameter
    bullet grammar with mandatory direction (gate-enforced section-level,
    review-enforced per bullet); parameters carry constraints, not types;
    attribute rule after the fix (doc binds across `#[...]` chains and blank
    lines); keep the trait/impl and nested-module rules. New "Examples"
    section: `# Examples` + fenced rust doctests, hidden `#` setup lines,
    `?` not `unwrap` (C-QUESTION-MARK), one example per distinct return
    case, executed by `cargo test --doc`. "Other public kinds" extended:
    enum variants, struct fields, constants (meaning/unit/range/change-owner),
    type aliases, inherent `pub fn` in impl blocks, `# Safety` for unsafe fns,
    `# Panics`/`# Errors` for failure channels. Drop the "no blank line"
    rule; keep "the document must touch the item" as rustdoc-true prose.
12. **Slices, order, delegation, and version control.** Slice E (engine +
    Rust profile + engine tests) lands first — it is the enabling layer and
    its blast radius is shared engine code; slice P (skill + golden + units
    query + verify script) lands on it. Two serial implementer spawns,
    lead-verified between slices; one `dev-reviewer` pass over the full
    change set afterwards; two-cycle cap. Route (validated 2026-12-09 with
    `list_subagent_models`): implementer =
    `strix-halo/qwen4-35b-a3b-uncensored` (user-selected), reasoning effort
    high; reviewer = session-inherited until the user selects otherwise.

    Version control — corrected after provisioning inspection:
    coding-standard is **not** rsd-managed (no `.rsd/`; the rsd MCP server
    and the rsd binary live under dsh-repo-standard), so the rsd change
    lifecycle does not apply here. The repository was provisioned with
    GitButler on 2026-12-09 (but skill install, project registration, and
    pre-commit/commit-msg hooks via `install-repository-hooks.mjs`). Flow
    per the `but` skill: `but diff` → `but commit -b rust-pack-doc-repair
    -m "<conventional msg>" <own file/hunk ids>` — the branch is created at
    the first commit; slice P commits onto the same branch. The checkout is
    **shared**: the user's ~96-file uncommitted wave already touches
    `src/engine/{codec,contract,registry}.mjs` and
    `languages/rust/{pack.json,profiles/modern/profile.json}` — an
    implementer commits only its own IDs (but rule 6: "commit, amend, and
    discard only the IDs or paths you changed"), whole-file IDs for new
    files, hunk IDs for files carrying the user's edits; if a user edit and
    an implementer edit land in the same hunk, report it, do not guess.
    `docs/plans/*` and `.temp/` belong to the lead — never commit them. If
    but reports "No target branch is configured": `but config target
    origin/main`.

    Baseline (2026-12-09, dirty tree): `npm test` = 270 pass / 0 fail /
    1 skipped. Environment: the lead runs `rustup component add rustfmt`
    once before slice P verification (both toolchains currently lack it;
    slice E needs no rustfmt — its gate runs disable formatting and its
    degradation test uses a synthetic binary).

## File/module map

### Slice E — engine + Rust profile declarations

| File | Responsibility | Change |
| --- | --- | --- |
| `src/engine/codec.mjs` | Header/unit-doc decoding | `collectLineHeader`: `headerSkipPrefixes` skip. `collectPrecedingLines`: `attributePrefixes` skip + bracket-depth continuation. Nothing else changes. |
| `src/engine/contract.mjs` | Universal contract check | Direction loop skips empty-after-trim entries. |
| `src/engine/formatters.mjs` | Formatter adapters | `runStdinCapture`: declared `unavailablePatterns` degrade a non-clean exit to the policy-gated unavailable notice. |
| `src/engine/registry.mjs` | Pack load validation | Validate the three new keys when present. |
| `languages/rust/profiles/modern/profile.json` | Rust gate declarations | `codec.headerSkipPrefixes`, `units.docBinding.attributePrefixes`, `units.sections` (7 spellings), `formatter.unavailablePatterns` + rewritten `unavailableHint`. |
| `tests/rust-pack.test.mjs` (new) | Rust pack gate tests | Binding, header, sections, direction, degradation tests via the embedded registry + synthetic fixture registries. |

### Slice P — pack content

| File | Responsibility | Change |
| --- | --- | --- |
| `languages/rust/skill/example.rs` | Golden reference | Full rewrite: retry module per decision 3. |
| `languages/rust/skill/SKILL.md` | Pack skill | Expanded per decision 11. |
| `languages/rust/queries/units.scm` | Unit discovery | Four item kinds added (decision 9). |
| `scripts/verify/verify.mjs` | Detailed verification | `.rs` branch: `cargo test --doc`. |
| `tests/rust-pack.test.mjs` (append) | Rust pack gate tests | Units-kinds tests appended after E (serial, no file conflict). |

Dependency direction: P depends on E (spellings declared, binding fixed).
E depends on nothing. The slices are file-disjoint; `tests/rust-pack.test.mjs`
is created by E and appended by P in serial order.

## Tasks by file

### Slice E

- **E1 — `codec.mjs` header skip.** `collectLineHeader` accepts
  `profile.codec.headerSkipPrefixes`; a trimStart line starting with a
  declared prefix is skipped wherever it appears (before the first token
  line and inside the block), never pushed to `text`, never ends the header.
  Acceptance: `#![warn(...)]` + `#![no_std]` above a `//!` header decodes
  with all fields; `#![...]` interleaved inside the block decodes; a file of
  only inner attributes + code still reports `Missing 'Summary:'`; a profile
  with no declaration is byte-identical (all existing codec tests green).
- **E2 — `codec.mjs` attribute skip.** `collectPrecedingLines` accepts
  `profile.units.docBinding.attributePrefixes`; per-line order: token →
  collect; attribute prefix or open attribute region → skip with net bracket
  depth tracking; else stop. `// ponytail:` comment names the string-blind
  depth ceiling. Acceptance: all four binding arrangements from success
  criterion 1 behave as listed; a Lua/Go/Swift fixture (no declaration)
  unchanged.
- **E3 — `contract.mjs` empty-entry guard.** Acceptance: `# Parameters`
  heading with content → per-section entries checked; heading with nothing
  under it → no finding; existing Lua direction test unchanged.
- **E4 — `formatters.mjs` degradation.** Acceptance: synthetic
  external-command declaration + fixture binary exiting 1 with the signature
  on stderr → `runFormatterAdapter` returns the unavailable message with
  `blockOnMissingFormatter: true`, `null` with `false`;
  `formatWithDeclaredFormatter` returns status `unavailable` with `blocked`
  set per policy; a clean-exit fixture is unaffected; a non-matching failure
  still produces the "could not validate" finding.
- **E5 — `registry.mjs` validation.** Acceptance: a staged profile with a
  non-array or empty-string entry in any of the three keys is excluded with
  the reason naming the profile at load (existing exclusion-test style).
- **E6 — Rust profile declarations.** The four declaration keys per
  decisions 1, 4, 5, 7. Acceptance: registry loads the pack; `pack-probe`
  on the current golden still passes (old golden has no sections — must not
  regress); the golden-example golden test stays green.
- **E7 — `tests/rust-pack.test.mjs`.** Tests for E1-E6 via the embedded
  registry and synthetic fixture registries (follow the patterns in
  `hook-runner.test.mjs` / `write-through.test.mjs` / `naming-packs.test.mjs`).
  Acceptance: every success criterion 1, 2, 5 has a named test; `npm test`
  green.

### Slice P

- **P1 — `units.scm` kinds.** Acceptance: `pack-probe --units` discovers
  documented and undocumented `pub const/static/type/union`; private ones
  ignored; the golden's units list matches its items.
- **P2 — golden rewrite.** Acceptance: success criterion 4 (all four checks);
  the golden passes the gate through the full `validateCandidate` path with
  formatting on (after the rustfmt install); every section the golden uses
  is declared in the profile; doctests compile and pass under
  `rustdoc --test --edition 2021`.
- **P3 — SKILL.md expansion.** Acceptance: every spelling taught matches
  `units.sections` exactly; the skeleton example in the skill is rustdoc- and
  grammar-conformant (blank doc lines between sections, adjacent bullets,
  one-line blocks only for variants/fields/constants); no rule contradicts
  the engine's post-E behavior.
- **P4 — `verify.mjs` doctest run.** Acceptance: `.rs` branch runs fmt,
  clippy, then `cargo test --doc`; a failing doctest fails verification —
  demonstrated with a minimal synthetic crate, because the `.rs` path mode
  runs crate-wide cargo commands and this repo root has no Cargo.toml (the
  golden itself is verified via `rustdoc --test` and pack-probe, not path
  mode); the no-path bundle check still passes.
- **P5 — units-kinds tests appended** to `tests/rust-pack.test.mjs`.
  Acceptance: green; no E test modified.

## Verification commands

Run by the lead after each slice (and the reviewer):

```bash
# Full suite (after E and after P)
npm test

# Binding + header + sections probes (after E; formatting off)
node .temp/rust-audit/run.mjs --no-format .temp/rust-audit/edge.rs .temp/rust-audit/order.rs .temp/rust-audit/blank.rs .temp/rust-audit/inner.rs
# expected after E: edge.rs, order.rs, blank.rs, inner.rs all pass
# (edge.rs still reports Attributed only while E2 is absent)

# Units discovery (after P)
node scripts/dev/pack-probe.mjs --units src/lib.rs languages/rust/skill/example.rs

# Golden gate run (after P; real policy)
node .temp/rust-audit/run.mjs languages/rust/skill/example.rs

# Golden doctests + formatting (after P + rustup component add rustfmt)
rustdoc --test --edition 2021 languages/rust/skill/example.rs
rustfmt --check --edition 2021 languages/rust/skill/example.rs

# Detailed verification (after P)
node scripts/verify/verify.mjs              # no-path bundle check → exit 0
# .rs path mode runs crate-wide cargo commands (pre-existing): demonstrate the
# branch with a minimal synthetic crate; the golden is verified via rustdoc --test
# and pack-probe, not path mode.

Note: the golden lives under `languages/rust/skill/`, which the gate ignores
by path (`**/skill/**`); gate-level checks on it run through pack-probe
(direct `validateWithPacks`) or a copy outside `skill/`.
```

Note: `.temp/` is gitignored scratch; the probe fixtures are duplicated as
inline test content in `tests/rust-pack.test.mjs` (E7), so the tests stand
without `.temp/`.

## Edge cases and failure modes

- **Bracket-depth skew**: the depth is string-blind — a bracket inside an
  attribute string (`#[doc = "a]b"]`) skews it — and a dip can traverse a
  preceding block item (that item's closing brace directly above the doc, or
  a false-open region from string skew), collecting its `///` lines into the
  current unit. Bounded: a previous item's declaration line with an open
  brace nets +1 and terminates the walk, so only `///` lines inside that
  item can leak; the token check runs first on every line. Ceiling recorded
  in the `ponytail:` comment and pinned by two regression tests.
- **`#![` skip**: a file whose first lines are inner attributes with no
  `//!` block anywhere must still draw the missing-summary finding (skip
  without a token line ever yields `present: false`).
- **A `///` line inside a falsely-open attribute region**: token check first
  → collected as doc; harmless (rustdoc would bind the same way).
- **Singular `# Error`** does not prefix-match `# Errors` → folds into the
  previous section (cosmetic; no checker consumes it). The skill teaches the
  canonical seven spellings.
- **`unavailablePatterns` false positive**: a formatter that genuinely fails
  with output containing the signature degrades to unavailable instead of
  erroring — accepted; the signature is toolchain-specific text.
- **Golden doctests**: `Budget::Patient`/`Fast` with a failing fetch would
  sleep 5-45 s inside the doctest — doctests use `Budget::Once` only.
- **Golden test during the E window**: the old golden (no sections) must
  keep passing `engine.test.mjs:834` after E declares sections (folding into
  summary is finding-free) — E6 acceptance covers it.
- **Write-through**: `formatWithDeclaredFormatter` must return
  `status: "unavailable"` with `blocked` per policy for the degraded shim —
  E4 covers it.
- **`cargo test --doc` outside a crate**: fails like the branch's existing
  fmt/clippy calls (same crate assumption) — not a new failure mode.
- **rustfmt component missing mid-verification**: after E the gate degrades
  with the hint; the lead installs the component before P verification.

## Out of scope

- `macro_definition` in units.scm (deferred; binding untested).
- Block-syntax packs' attribute binding (Kotlin/C++ `/** */` + annotations) —
  probe after E if evidence shows the same defect; the mechanism is
  line-binding-only for now.
- The thin-sister packs: Swift, Dart, PHP, Haskell goldens and skills.
- README.md:207 "Python also checks known parameter and return sections"
  overclaim (cross-cutting honesty fix; separate change).
- `provision-tools` rustfmt-component provisioning (detection covers it).
- Promoting `doc-probes/example.rs` to golden (probes are not goldens).
- The legacy `usage` codec field; the REQ-038 Author-vs-engine drift.

## Assumptions (C — recorded)

- A1: `#[` is the only attribute opener that can legally sit above an item
  mid-file, so the prefix skip is safe for Rust; other packs opt in only by
  declaring prefixes.
- A2: Bracket-count depth heuristic accepted with the `ponytail:` ceiling
  comment; upgrade path = grammar-declared attribute node ranges.
- A3: `macro_definition` deferred until its binding is tested.
- A4: The "no blank line" rule is dropped from the skill (engine tolerates
  blank lines; rustdoc attaches across them — both verified).
- A5: Golden uses `std::thread::sleep`; doctests are `Budget::Once`-only.
- A6: Section spellings are exact prefix matches; the skill teaches the
  canonical seven and nothing else.
- A7: Direction enforcement is section-level for Rust (decision 2) with the
  upgrade path recorded.
- A8: `rustup component add rustfmt` is run by the lead once before P
  verification (environment change on the dev machine; standard tooling).

## Lead verification — slice E (2026-12-09)

Change set: commit `unvz` on branch `rust-pack-doc-repair` (base `eb4ab7b`),
6 files, +742/−7 — profile.json, codec.mjs, contract.mjs, formatters.mjs,
registry.mjs, tests/rust-pack.test.mjs (new, 19 tests).

- `npm test`: **290 tests / 289 pass / 0 fail / 1 skipped** (baseline
  270/0/1 + 19 new).
- Binding fixtures via `run.mjs --no-format`: `edge.rs`, `order.rs`,
  `blank.rs`, `inner.rs` all **pass**.
- Golden regression: `pack-probe` lists the unchanged 8 units, **zero
  findings** with sections declared.
- User-root pack sync (`~/.dsh/plugins/coding-doc-standard/packs/rust`):
  `diff -rq` clean.
- Full diff read by the lead: every hunk matches the design; JSDoc headers
  in house style; `validateStringList` + three validate-when-declared
  checks; the `runStdinCapture` insertion sits between the ENOENT and
  generic-failure branches as specced.
- Implementer C-decisions **accepted**: §4.1 depth form (`opensAttribute ||
  depth > 0 || depth + net < 0` — the upward walk meets closers before
  openers); §4.2 the whole attribute walk gated on `prefixes.length > 0`
  (makes D4's byte-identity literally true; test 6 proves it); §4.3
  `startLine` captured at the first token line (more accurate finding
  lines; absent-header fallback byte-identical); §4.4 E5 as one top-level
  `profile.units?.docBinding?.attributePrefixes` check covering both
  profile shapes (GitButler hunk-split rationale verified by the final
  diff); §4.5 user-root rust pack re-synced; §4.6 test-first ordering;
  §4.7 no same-hunk collisions survived.
- Lead environment step: `rustup component add rustfmt` → 1.11.0-stable.
  P's files (`units.scm`, `skill/*`, `verify.mjs`, `rust-pack.test.mjs`)
  confirmed clean in `but status` — whole-file IDs for P's commit.

## Lead verification — slice P (2026-12-09)

Change set: commit `pwp` on `rust-pack-doc-repair` (above `unvz`, base
`eb4ab7b`), 5 files, +362/−72; full change set 10 files, +1104/−79 —
units.scm, example.rs (rewritten, 157 lines), SKILL.md (207 lines),
verify.mjs, rust-pack.test.mjs (3 tests appended after E's 19).

- `npm test`: **293 / 293 pass / 0 fail / 0 skipped** (the baseline's one
  skip was the hook-runner rustfmt-probe test; it now runs and passes).
- C1 measured by the lead: bare `rustdoc --test --edition 2021` collects
  **exactly 2** doctests and both fail E0463 (single-file rustdoc does not
  link the documented crate); the two-step
  (`rustc --crate-type lib` → rlib → `rustdoc --test --extern
  example=…`) passes **2/2**. C2 confirmed: exactly 2 collected — the
  header's fenced blocks are not collected.
- `rustfmt --check --edition 2021` on the golden: clean.
- `pack-probe`: **5 units** including `const_item ATTEMPT_INTERVAL_SECONDS`
  (the new kind); zero findings. `run.mjs` full gate (formatting + packs):
  **pass**. `verify.mjs` no-path: bundle assets complete.
- User-root sync: pack dir and installed skill dir both `diff -rq` clean.
- Content audit by the lead: the golden mirrors `example.py` item-for-item
  (header/quickstart, documented const with unit+range+change-owner, Budget
  with choice table and one-fact variants, honest single-channel
  TransientNetworkError, RetryReport with per-fact field docs,
  call_with_retry with adjacent direction bullets, never-panics Returns,
  two per-case doctests on Budget::Once, Notes); the skill's seven taught
  spellings equal the seven declared; the binding rule matches E2's
  behavior; doctest discipline (hidden `#` lines, `?`-not-unwrap,
  per-return-case) present.
- C-decisions **accepted**: C1 (two-step recorded in the acceptance line
  and taught in the skill — a true rule instead of a false one); C2
  (```text fences for non-collected header blocks); C3 (verify.mjs cargo
  calls run in `dirname(resolve(path))`); C4 (**clippy 0.1.100 installed —
  lead-accepted as an environment step**, same class as the rustfmt
  install; follow-up recorded: verify.mjs's clippy call could degrade on
  the toolchain-missing signature, F7 class — out of P4 scope); C5 (gate
  language for `.mjs` is `javascript`); C6 (test-first ordering); C7
  (units.scm trailing newline restored); C8 (no `# Concurrency` section in
  the golden — undeclared spellings fold into the summary, and the
  P2 inventory never listed it; concurrency goes in prose); C9 (run.mjs
  argv quirk — **lead-fixed** with `slice(2)`).
- Lead environment steps: `rustup component add clippy` (accepted from the
  implementer's flag); run.mjs argv fixed.

## Lead verification — fix loop (2026-12-09)

Reviewer verdict **CHANGES REQUESTED** (1 blocker, 1 minor, 3 nits; all 16
C-decisions accepted). Fix commit `zsn` on `rust-pack-doc-repair` above
`pwp`: 4 files, +138/−10 — codec.mjs (blank-line rule in
`collectPrecedingLines`, true ceiling comment, dead `startLine` initializer
deleted, two `(in)` markers), registry.mjs (three `(in)` markers),
tests/rust-pack.test.mjs (5 new, 27 total), example.rs (RetryReport
`# Examples` mirror).

- `npm test`: **298 / 298 pass / 0 fail / 0 skipped**.
- Blocker fixture (`blank-attr.rs`, the doc-blank-attr-item arrangement):
  **pass**; the reviewer's other five blank-line positions re-probed pass;
  the break pin (blank above a collected doc still ends the block) holds.
- Two-step doctests: 2/2; `rustfmt --check` clean; `pack-probe` finding-free;
  `run.mjs` full gate pass; user-root pack + skill re-synced, both
  `diff -rq` clean.
- Lead-confirmed before routing: the blocker reproduction
  (`Missing unit documentation for 'Total'` at the gate) and the dead
  `startLine` initializer.
- Fix-loop C-decisions **accepted**: blank-rule placement (token → blank
  rule → attribute clause, inside the `attributeWalk` gate); ceiling-test
  observability (the `'Next'` finding is the leak signal; `inner_fn`'s own
  direction finding is legitimate in control and leak alike); PROBE2 pinned
  at decode level; RetryReport mirror as a ```text illustrative block (no
  doctest — a fail-then-succeed doctest would sleep 5 s); family marker
  drift recorded, not fixed; fixture copied to `.temp/rust-audit/
  blank-attr.rs`.
- Open questions: (1) bare `rustdoc --test` E0463 machine-wide — already
  C1, measured in P and recorded; the two-step is the standing proof.
  (2) registry.mjs touched beyond the lead's file list — the finding-4
  text names it; the lead's list omitted it. Accepted.

## Review (2026-12-09)

**Change set**: branch `rust-pack-doc-repair` — commits `unvz` (slice E,
6 files +742/−7), `pwp` (slice P, 5 files +362/−72), `zsn` (fix loop,
4 files +138/−10), base `eb4ab7b`; 10 files, +1242/−89.

**Reviewer**: `dev-reviewer`, session-inherited route, fresh context.
Cycle 1 — full change set: **CHANGES REQUESTED** (1 blocker, 1 minor,
3 nits; all 16 C-decisions accepted). Fix loop → `zsn`. Cycle 2 — the fix
diff: **APPROVED**, no new findings.

**Findings accepted and fixed:**

1. **Blocker** — blank line between doc and attribute chain breaks binding:
   the skill promises binding across attributes and blank lines, the engine's
   walk stops at the blank, rustdoc binds. Fix: blank-line rule in
   `collectPrecedingLines` (`attributeWalk && docLines.length === 0`),
   byte-identical for no-declaration packs; tests 23 (pin) + 24 (negative
   pin — fails under an over-running rule, verified by analysis).
2. **Minor** — the depth-dip ceiling understated: a dip can traverse a whole
   preceding block item (reviewer PROBE1/PROBE2). Fix: true ceiling comment
   in code + plan edge-case text; regression pins 25 (control) / 26 (leak) /
   27 (string-blind, decode level).
3. **Nit** — dead `startLine` initializer (codec.mjs:60). Fixed: deleted.
4. **Nit** — five new JSDoc entries lacked `(in)` markers. Fixed: markers
   added; the changed families' pre-existing marker-less entries recorded as
   cross-cutting drift, not fixed in place.
5. **Nit** — golden `RetryReport` lacked the `# Examples` mirror. Fixed:
   ```text illustrative block mirroring example.py:79-82 (not collected;
   doctests remain exactly 2).

**Findings rejected**: none — all five accepted.

**C-decision adjudications**: 16 change-set (E §4.1–4.7, P C1–C9) + 6
fix-loop + 2 open questions (OQ1 bare-rustdoc E0463 = C1, already recorded;
OQ2 registry.mjs scope — the finding's text governs) — **all ACCEPT**.

**Verification** (reviewer cycle 2, all re-run): `npm test` 298/298/0/0;
rust-pack suite 27/27; `blank-attr.rs`/`edge.rs`/`inner.rs` pass; two-step
doctests 2/2; bare `rustdoc --test` 2×E0463 (C1 reproduced); `rustfmt
--check` clean; `pack-probe` 5 units, zero findings; `run.mjs` full gate
pass; `verify.mjs` bundle complete; user-root pack + skill `diff -rq` clean;
`but diff zsn --stat` matches the record; read-only confirmed (wave still
96 files, every write to /tmp).

**Conformance summary** (reviewer): the fix diff closes the blocker at its
root and holds the depth-dip ceiling honestly — the golden teaches the
complete skeleton, the gate and rustdoc no longer disagree at any probed
binding position, and the recorded heuristic ceiling is the only remaining
known divergence: documented, bounded, and pinned.

## Pack version rule (2026-12-09, post-review)

The user's instruction after the repair: the rust pack was already registered
before the patch, and the repair never bumped its stamp — "otherwise I cannot
see it." The settings panel renders `packVersion` from the manifest
(`src/client/index.js:854-859`), and all 18 packs still read 1.0.0.

- **Bumped**: `languages/rust/pack.json` `packVersion` 1.0.0 → 1.1.0 (the
  repair's declarations, units query, skill, and golden are additive),
  committed on the branch and re-synced to the user root.
- **Rule**: a change to a pack bumps its `packVersion`. Recorded in the main
  skill's Language packs section (ships with the plugin, loaded every
  session; mirrored to `~/.dsh/skills/coding-doc-standard/SKILL.md`) and
  here.
- **Stale zips**: `.temp/pack-zips/*.zip` predate the repair; rebuild with
  `node scripts/dev/pack-zips.mjs` before a settings-panel zip import.
- The other packs' wave changes (descriptions, profiles) remain the user's
  wave to stamp.

## Report format (implementer → lead)

1. Slice id and files changed.
2. Each task: done / adjusted, with the acceptance evidence (command +
   result line).
3. Verification commands run, with outputs (pass/fail per line).
4. Any C-decision taken or plan conflict encountered, with the reasoning.
5. Open questions for the lead. No prose narration.
