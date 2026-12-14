---
status: accepted
date: 2026-12-14
decision-makers: "Perijn Huijser (maintainer)"
---

# doxygen golden shape

## Context and Problem Statement

The C golden `example.c` is the shape C users copy, yet it had compacted:
no blank documentation line between the parameter group and the return,
`@return stage int:` naming a result before its type, undocumented
`STAGE_*` constants, and demonstrations of only two of the master
standard's seven documented kinds — no enum, no struct, no runnable
example, no cross-reference. The C++ golden shares the compaction. The
golden test checks only field presence, so layout drift passes the suite
and every copy of the golden repeats it. The golden must teach all the
kinds in syntax that survives a real Doxygen run (pinned 1.18.0,
warnings-as-errors).

## Considered Options

- **Codec-minimal shape.** Keep the golden to exactly what this
  repository's codec decodes (`@author`, `@brief`, `@details`,
  `@changelog`) and leave Doxygen fidelity to the user. Rejected: the
  copied file loses its function, enum, and macro documentation under
  stock Doxygen settings (no `@file` promotes the header to the file
  page), warns on `@changelog`, and teaches none of the member shapes.
- **Doxygen-native shape.** Follow the master standard's layout grammar,
  and for everything the codec does not decode follow Doxygen's own
  idioms: `@file` in the header; one-line `/**< ... */` annotations after
  enum variants and one-line `/** ... */` blocks above struct fields; a
  preceding block for macros, whose same-line comments Doxygen does not
  read; type-first `@return` with `@retval` cases; `@par Example` with
  `@code` blocks; `@see` and `@ref` links. `@changelog` stays the house
  tag, and the skill ships the `ALIASES` line that keeps Doxygen quiet.
  Chosen.
- **Replace `@changelog` with a plain `Changelog:` label.** Rejected: the
  codec declares `@changelog` as the field spelling, a label line decodes
  as prose, and the pack profile and its golden would drift.

## Decision Outcome

Chosen option: "Doxygen-native shape", because the golden is
copy-pasted, so a shape that warns or silently drops documentation under
the pinned Doxygen teaches the wrong file into every project, and
because the master already demands the layout the native shape follows.

## Consequences

- `example.c` grows from a one-function sketch to a full demonstration of
  the master's kind table; `SKILL.md` carries the member, reference, and
  alias snippets the golden cannot show at golden length.
- The Doxygen-fidelity claims (`@file`, the `@changelog` warning, macro
  comment placement, the absence of `@value`) are backed by the Doxygen
  1.18.0 command table and a local warnings-as-errors run.
- The C++ pack follows the same shape: `@file`, group separation,
  type-first `@return`, and the `@param`/`@return` entries its methods
  were missing, with matching skill notes.
- Both packs bump `packVersion` to 1.1.0, and a new repository test pins
  the tag-group spacing mechanically instead of leaving it to prose.
