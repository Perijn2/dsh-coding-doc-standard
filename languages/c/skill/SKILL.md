---
name: coding-doc-standard-c
description: >-
  Native Doxygen syntax for the coding documentation standard: leading
  /** blocks with @author/@brief tags for file headers and functions. Load
  together with coding-doc-standard for any task touching .c or .h files.
---

# C Syntax

Author: Perijn Huijser

The rules live in `coding-doc-standard`; this pack shows only how to write
that skeleton in C. The file `example.c` next to this skill is the golden
reference — a complete, working file documented to the standard; copy its
shape when unsure.

## Declaration naming

This profile has no declaration naming check or naming block configured.
Preserve existing project conventions; the formatter never renames declarations.
C has no universal official casing policy: choose casing with the project, not
from these documentation examples. The [GNU naming guide](https://www.gnu.org/prep/standards/html_node/Names.html)
recommends lowercase underscore-separated functions/variables (such as
`read_status`) and uppercase macro/enum constants (such as `STATUS_READY`), but
those are GNU project conventions, not ISO C requirements. Its guidance also
warns against reserved identifiers; stylistic casing does not make reserved
names available to application code. See the source survey in
[Declaration naming](../../../docs/naming.md).

## File header — leading `/**` block

The header must be the first content in the file; document it with tags.

```c
/**
 * @file
 * @author Perijn Huijser
 * @brief Map raw codec status bytes to pipeline stages.
 *
 * @details
 *     Expand the summary briefly, then work an example through the
 *     file: how a caller feeds bytes in, what comes back under each
 *     condition, what to do when the map misses.
 *
 * @changelog
 *     2026-08: Added the BUSY status byte.
 */
```

- Keep the `@file` line: without documented file, Doxygen drops the
  file's functions, enums, and macros instead of documenting them.
- `@changelog` is this standard's tag, not a Doxygen command. To render
  it without a warning, add `ALIASES += changelog="@par Changelog"` to
  your Doxyfile.

## Function documents

Attach a `/** @brief ... */` block directly above every function definition;
the text after `@brief` is the imperative summary (a prototype needs no
document of its own). Separate tag groups — parameters, return, example —
with a blank documentation line; entries inside one group stay adjacent
with their columns aligned.

```c
/**
 * @brief Read a frame header from the first two bytes of a message.
 *
 * @param raw (in)  const uint8_t*: at least two readable bytes
 * @param out (out) Frame*:         filled only on success
 *
 * @return int: 0 when the header parsed
 * @retval -1  raw[0] is not a Status value; out is left untouched
 *
 * @par Example — the failure channel
 * @code
 * Frame frame;
 * if (frame_parse(raw, &frame) != 0)
 *     log_reject(raw[0]);  // header rejected; frame untouched
 * @endcode
 */
int frame_parse(const uint8_t* raw, Frame* out);
```

- The `@brief` prefix is stripped; the remainder seeds the summary.
- `@return` is type first — `@return int: meaning` — never a made-up
  result name before the type; `@retval` lines cover the named cases.
- A blank line must not sit between the closing `*/` and the declaration,
  or the block no longer belongs to the function.
- `static` helpers need no document; anything callers reach for carries one.

## Other public kinds

Only function definitions are units the gate enforces. Everything else
that leaves the file still carries a document, Doxygen-style.

Constants get a one-line block above the `#define` — Doxygen does not
read same-line comments on macros:

```c
/** Stage index for bytes no stage produced; log the raw byte, never guess. */
#define STAGE_NONE (-1)
```

Enums carry a `@brief` block plus a one-line `/**< ... */` after every
enumerator — every variant, none silently skipped:

```c
/**
 * @brief Status bytes a peer puts in byte 0 of a message header.
 *
 * @see status_stage
 */
typedef enum Status {
	STATUS_INGEST_FAILED = 0x01, /**< Ingest cut a frame short. */
	STATUS_BUSY          = 0x04, /**< Peer throttled; names no stage. */
} Status;
```

Structs say where instances come from and what they stay valid for; each
field gets a one-line block:

```c
/**
 * @brief The two header bytes of one wire message.
 *
 * Obtained from frame_parse and nothing else; plain values, so a copy
 * is valid to keep after the buffer it was read from is reused.
 */
typedef struct Frame {
	/** Status byte; one of @ref Status. */
	uint8_t status;
	/** Sequence byte; header byte 1, copied through untouched. */
	uint8_t sequence;
} Frame;
```

Link documents to each other: `@see status_stage` names a related unit,
`@ref Status` names a type inside prose.
