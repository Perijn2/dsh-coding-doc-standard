---
name: coding-doc-standard-rust
description: >-
  Native Rust syntax for the coding documentation standard: //! lines for
  the module header and /// blocks attached to every public item. Load
  together with coding-doc-standard for any task touching .rs files.
---

# Rust Syntax

Author: Perijn Huijser

The rules live in `coding-doc-standard`; this pack shows only how to write
that skeleton in Rust. The file `example.rs` next to this skill is the golden
reference — a complete, working module documented to the standard; copy its
shape when unsure.

## Declaration naming

Use the [Rust API Guidelines naming conventions](https://rust-lang.github.io/api-guidelines/naming.html)
for new declarations. These guide conventions are not a claim that the whole
guide is enforced or that every recommendation is a language requirement.

| Kind | Guide convention and example | Actual check/block coverage |
| --- | --- | --- |
| Types, traits, enum variants | `UpperCamelCase`: `RequestState`, `Ready` | Structs, enums, traits, type aliases, variants |
| Functions, methods, modules, fields | `snake_case`: `read_label`, `request_id` | Functions/signatures, inherent methods, modules, named fields |
| Constants and statics | `SCREAMING_SNAKE_CASE`: `MAX_RETRIES` | Constants/statics outside impl blocks and inherent associated constants |
| Local bindings, parameters | snake_case: `request_label` | Unchecked |

Trait implementation methods and constants are exempt: preserve the trait's
names. The guide treats acronyms as words (`Uuid`, not `UUID`), but casing
checks do not validate acronym spelling or other semantic API rules. Raw
identifier prefixes and leading/trailing underscores do not change casing;
this does not authorize reserved identifiers. References, comments, and strings
are not checked. Check/block only reports or rejects naming violations; it
never renames declarations.

## File header — leading `//!` lines

Terminate the header with a blank line before the first item. Inner
attributes (`#![...]`) may precede or follow the `//!` header — the gate
skips them wherever they sit relative to the header lines, and rustdoc
accepts either order.

```rust
//! Author: Perijn Huijser
//! Summary: Convert temperatures between Celsius and Fahrenheit.
//!
//! Description:
//!     Expand the summary briefly, then work an example through the
//!     module: how a caller feeds values in, what comes back under each
//!     condition, what to do on bad input.
//!
//! Changelog:
//!     2026-08: Added the converter struct for polling callers.
```

## Unit documents

Attach `///` lines directly above every public item — functions, structs,
enums, traits, and modules, including public items nested in a public
module. Private items are not units and need no document. The first line is
the imperative summary; the sections below it carry the contract:

```rust
/// Run fetch, retrying transient failures within the budget.
///
/// # Parameters
///
/// * `fetch` (in) - Zero-argument closure performing the network call;
///     safe to call more than once — POST writes are not.
/// * `budget` (in) - Attempts allowed; see `Budget`.
///
/// # Returns
///
/// A `RetryReport`, always: `ok` is true when some attempt returned; when
/// every attempt failed, `ok` is false and `last_error` carries the final
/// failure. This function never panics.
///
/// # Examples
///
/// ```
/// # use example::{call_with_retry, Budget};
/// let report = call_with_retry(|| Ok(String::from("ok")), Budget::Once);
/// assert!(report.ok);
/// ```
```

- The document binds to the item below it across `#[...]` attribute chains
  and blank lines: write the document first, the attributes second, the item
  last. rustdoc attaches the same way, so the gate and the rendered docs
  never disagree.
- Trait method signatures inside a trait body are not units; the trait
  itself is. `impl` blocks are not units either — document the inherent
  `pub fn` inside them.
- Types come from the signature; do not restate them in prose.
- Separate the sections with a blank `///` line, and keep the entries of one
  group adjacent. Never use a one-line block for a file, function, or type
  document; a one-line block is allowed exactly where one line carries the
  whole contract: enum variants, struct fields, and constants.

## Section spellings

The gate decodes exactly these seven heading spellings; anything else folds
into the summary as prose:

| Section | Spelling | Write it when |
| --- | --- | --- |
| Parameters | `# Parameters` | the function takes parameters |
| Returns | `# Returns` | the function returns a value |
| Errors | `# Errors` | failures arrive through a `Result` |
| Panics | `# Panics` | the function can panic |
| Safety | `# Safety` | the function is an `unsafe fn` |
| Examples | `# Examples` | the unit has a caller-facing example |
| Notes | `# Notes` | a caveat the summary cannot carry |

A section is required exactly when it applies and omitted in silence when it
does not — never an empty placeholder heading.

## Parameters

Parameter entries are bullets in the grammar `` * `name` (direction) -
constraint prose``:

```rust
/// # Parameters
///
/// * `fetch` (in) - Zero-argument closure performing the network call;
///     safe to call more than once — POST writes are not.
/// * `budget` (in) - Attempts allowed; see `Budget`.
```

- The direction marker `(in)`, `(out)`, or `(in-out)` is mandatory on every
  bullet. The gate checks the section — at least one marker must appear —
  and review checks every bullet.
- Entries stay adjacent: no blank lines between bullets, and a wrapped
  continuation is indented under the bullet it continues.
- Parameters carry constraints, not types: the signature already names the
  type; the bullet adds range, format, ownership, side effects, and "safe
  to call twice".

## Examples

`# Examples` carries fenced rust doctests. The examples are executed, so a
wrong output is a bug, not a nit:

- Hidden setup lines start with `# ` — hidden in the rendered docs, compiled
  in the test.
- When an example calls fallible code, propagate with `?` from a hidden
  `fn main() -> Result<(), Box<dyn std::error::Error>>` wrapper instead of
  unwrapping:

```rust
/// # Examples
///
/// ```
/// # use example::fetch_label;
/// # fn main() -> Result<(), Box<dyn std::error::Error>> {
/// let label = fetch_label("requests")?;
/// # Ok(())
/// # }
/// ```
```

- One example per distinct return case, separated by a blank `///` line; a
  one-line comment above an example whose case is not obvious.
- Executed by `cargo test --doc` in a crate. A single file runs with
  `rustdoc --test --edition 2021`; when the examples call the file's own
  items, build the lib and link it, because single-file rustdoc does not
  link the documented crate itself:

```bash
rustc --crate-type lib --edition 2021 example.rs
rustdoc --test --edition 2021 --extern example=libexample.rlib example.rs
```

## Other public kinds

- **Enum variants and struct fields**: a one-fact `///` stating what the
  caller does on it; a one-line block is enough.
- **Constants and statics**: meaning, unit, range, and who may change it.
- **Type aliases**: document what the alias means at the call site.
- **Inherent `pub fn` in impl blocks**: follow the function rules exactly —
  the same summary, sections, and examples.
- **`unsafe fn`**: `# Safety` states what the caller must guarantee and
  what the function guarantees in return.
- **Failure channels**: `# Errors` when failures arrive through a `Result`,
  `# Panics` when the function can panic; both name where the detail goes —
  the error type, or the panic message.

```rust
/// Seconds to wait between attempts. The dashboard times out at 10 s;
/// waiting longer stacks a second timeout on the first. Range 1..9; change
/// only together with the dashboard timeout.
pub const ATTEMPT_INTERVAL_SECONDS: f64 = 5.0;

/// Pick how many attempts one call may spend.
///
/// Chosen by caller patience, never by the callee.
pub enum Budget {
    /// No retries: callers that only log the outcome anyway.
    Once = 1,
    /// Two retries: interactive callers waiting on the result.
    Fast = 3,
}
```