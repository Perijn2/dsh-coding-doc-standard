---
status: proposed
type: feat
slug: c-golden-expansion
related: []
---

# c golden expansion

## Problem

The C golden `example.c` — the shape a C user is told to copy — had
compacted: the return tag sat directly under the parameter group with no
blank documentation line, `@return` named a result before its type, the
`STAGE_*` constants carried no document, and the file demonstrated only
two of the master standard's seven documented kinds — no enum, no struct,
no runnable example, no cross-reference. The C++ golden shares the
compaction. The golden test checks field presence only, so layout drift
passes the suite, and every copy of the golden repeats it.

## Acceptance criteria

- The repository shall document, in the C golden example, a file header, every constant, an enum with every variant annotated, a struct with every field annotated, and function documents carrying a parameters group, a return group, return-value entries, and a code example.
- The repository shall separate the parameter group from the return group with a blank documentation line in every golden document.
- The repository shall write every `@return` entry of the C and C++ golden examples type first, naming no result before the type.
- When a pack's skill or golden example changes, the agent shall bump that pack's `packVersion` in its `pack.json`.
- The repository shall fail its test suite for a golden example that places a return tag directly under a parameter tag or a parameter tag directly under the `@brief` summary line.

## Related changes
