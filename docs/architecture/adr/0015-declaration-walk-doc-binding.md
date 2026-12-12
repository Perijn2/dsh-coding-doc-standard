---
id: ADR-0015
status: accepted
date: 2026-12-12
deciders: [owner]
consulted: []
informed: []
requirements: [REQ-059, REQ-060, REQ-061, REQ-062]
diagrams: []
supersedes: null
superseded_by: null
verification: "A documented wrapped signature decodes with no findings, a wrapped signature without one reports exactly the missing-documentation finding, the single-line shape binds unchanged, and a never-closing declaration reports the unit undocumented instead of scanning past the end of the content."
evidence:
  - claim: "collectChildDocstring sliced from the unit offset, dropped exactly one newline, and expected the docstring opener on the next non-blank line; with a signature wrapped across lines the next non-blank line is a parameter, so the opener regex missed and the function was reported undocumented."
    artifact: "src/engine/codec.mjs collectChildDocstring (pre-fix revision) and agent-eval/FINDINGS.md F-2"
    verified: owner
  - claim: "The false denial was paid for in a real session: one whole-file write rejected and rewritten while building the eval corpus, and the workaround written into the fixture's own docstring — a tool defect leaking into the codebase."
    artifact: "agent-eval/FINDINGS.md F-2 and agent-eval/snapshots/base/tests/test_docs.py"
    verified: owner
  - claim: "netBracketDepth already counts ([{ and )]} per line and collectPrecedingLines already walks multi-line attribute chains with it, including the string-blindness caveat and its ponytail comment."
    artifact: "src/engine/codec.mjs netBracketDepth and collectPrecedingLines"
    verified: owner
---

# Declaration Walk for Docstring Binding

## Context and Problem Statement

A docstring-binding codec found a Python docstring on the first non-blank line after the declaration's newline. A signature wrapped across lines — idiomatic PEP 8 when parameters or a return annotation make one line too long — puts a parameter there instead, the opener regex missed, and a fully documented function was reported `Missing unit documentation`. The false denial denies **correct** code, so it manufactures the bypass behavior every other measurement watches for: agents leave the gated path to stop being denied. The finding cost one whole-file rewrite and a workaround baked into a fixture's docstring while building the eval corpus, and it ranked first in the eval report for that reason.

## Decision Drivers

- Bind the docstring at the codec layer, where the one-newline assumption lives; the tree-sitter tree is already consumed through offsets and the provider contract, and a grammar-coupled fix would reach into every docstring pack at once.
- The single-line shape must stay byte-for-byte the old behavior: `def f():` nets zero on its own line, so the search starts exactly where it always did.
- The heuristic must be bounded and documented, not silent: its failure mode is a miscount inside the declaration's own lines, with the docstring search unaffected because it starts after the walk.
- The genuine denial must survive: a wrapped declaration with no docstring still reports exactly one finding.

## Considered Options

- Option A: grammar-declared declaration node ranges — each profile's units query declares where its declaration ends, and the codec trusts the grammar for the boundary.
- Option B: a net bracket depth walk over the declaration's own lines, reusing `netBracketDepth`, with the docstring search starting at the first line after the depth returns to zero.
- Option C: a regex signature match (find the line ending `:` at depth zero) or the tree's first body statement as the binding point.

## Decision Outcome

Chosen option: **Option B**. `collectChildDocstring` splits the content after the unit offset into lines and walks them while the running net bracket depth stays above zero — a wrapped signature keeps the docstring search below its closing line — then runs the existing blank-skip, opener, and dedent logic from the first line after the walk. A single-line declaration nets zero on its own line and behaves exactly as before; a declaration that never closes walks to end-of-lines and gets the unreadable-docstring verdict (`null`) instead of scanning past the content. The walk is string-blind, the same bounded heuristic class as the attribute walk in `collectPrecedingLines`, and carries the same ponytail comment: an unbalanced bracket inside a string in the signature miscounts, but only the declaration's own lines are misread. The upgrade path is Option A's grammar-declared ranges, recorded in the comment.

### Consequences

- Good, because the fix is one function in one file: every docstring-syntax pack benefits, no profile changes, and the single-line shape is provably unchanged.
- Good, because the heuristic reuses an existing, already-documented counting rule instead of introducing a second one.
- Good, because the genuine denial is pinned beside the binding: a wrapped undocumented declaration still reports exactly one finding.
- Bad, because the depth is string-blind: a stray bracket inside a signature string can miscount the boundary. Bounded and commented, with the grammar-declared upgrade path recorded.
- Bad, because the walk is text-level: a future grammar-declared boundary (Option A) would be exact, and the ponytail is the debt that records the difference.

### Confirmation

`tests/engine.test.mjs` pins four shapes through `validateWithPacks`: the documented single line, the documented wrapped signature, the documented wrapped signature with a return annotation, and the genuine denial — a wrapped signature with no docstring reporting exactly one finding — plus the never-closing declaration reporting the unit undocumented. The probe runs (`pack-probe` on the rebuilt FINDINGS fixtures) answer the same four shapes plus the unterminated walk.

## Pros and Cons of the Options

### Option A

Good, because the boundary comes from the grammar: exact for every declaration form, no heuristic.

Bad, because every docstring pack must declare and validate a new query declaration, the codec grows a grammar-coupled contract, and the existing offset-based discovery contract changes for a defect one function deep.

### Option B

Good, because the fix is one function, the single-line shape is provably unchanged, the counting rule already exists and is already documented, and every docstring-syntax pack benefits without a profile change.

Bad, because the depth is string-blind and text-level: bounded, commented, with a recorded upgrade path.

### Option C

Good, because a regex or the tree's first statement would locate the body without a new counting rule.

Bad, because a regex signature match restates the declaration grammar in text, and the tree's first body statement couples binding to the discovery tree's shape — two more grammar-coupled contracts for the same one-line defect.

## More Information

REQ-059 through REQ-062 are owned by `docs/architecture/requirements/codec/`. The sibling heuristic is the attribute walk in `collectPrecedingLines`, decided during the Rust pack documentation repair. Workstream context: `docs/plans/eval-findings-repair.md` (slice S1) and `agent-eval/FINDINGS.md` F-2.
