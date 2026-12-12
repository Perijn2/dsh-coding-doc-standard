---
status: accepted
type: feat
slug: eval-findings-repair
related: []
---

# Eval findings repair

## Problem

The agent-eval harness scored the gate's own friction in the first measurement wave and ranked three findings first (`agent-eval/REPORT.md` §(d); `agent-eval/FINDINGS.md` F-2, F-3, F-4): a wrapped Python signature hides its docstring and denies correct code, because `collectChildDocstring` expected the docstring opener on the line right after the declaration's newline; a naming denial renders only the style sentence and the guide URL, so the `setUp` denial never names the `@override` exemption the rule itself honors and three denials cost three full-file rewrites; and the shell pack declares no formatter, so `write_formatted` and `edit_formatted` refuse `.sh`/`.bash` and the formatted-write mandate is unsatisfiable for shell. All three are friction the plugin itself manufactures, and the first contaminates the remaining wave-1 measurements by rewarding agents that leave the gated path to stop being denied.

## Acceptance criteria

The System shall format a pending shell write through the shfmt release the shell pack declares, with the Google shell style flag set and a filename hint for standard input.
When a documented public unit's declaration wraps across multiple lines, the System shall find the docstring below the declaration's closing line and decode it as the unit's document.
If a wrapped declaration carries no docstring, then the System shall report exactly one missing-documentation finding for the unit.
The System shall bind a single-line declaration's docstring from the first non-blank line following the declaration.
If the declaration walk never returns to zero bracket depth, then the System shall report the unit undocumented instead of scanning past the end of the content.
Where a naming rule declares an exemption sentence, the System shall render it verbatim between the style sentence and the guide source of every finding the rule produces.
The System shall render the findings of a naming rule that declares no exemption sentence exactly as the style sentence plus the guide source, with nothing added.
If a naming rule declares an exemption of a type other than string, then the System shall reject the naming declaration as an invalid rule.
The System shall declare, for the shipped Python and Rust profiles, the exemption sentence their own exclusion declarations honor.
The System shall provision shfmt from the release assets its manifest pins for the host platform, with SHA-256 verification, into the managed bin layout the dependency declaration resolves.
Where the formatShell toggle is on, the System shall deny a pending shell write whose content differs from the formatter's output and point the denial at write_formatted.
Where the formatShell toggle is off, the System shall write the shell candidate documentation-checked and unformatted, reporting the formatter as none.
When detailed verification receives a shell path, the System shall run the managed shfmt in diff mode under the pinned flag set.
If the pinned shfmt binary is unavailable for the host platform, then the System shall degrade the shell formatting check per blockOnMissingFormatter.

## Related changes

- `rust-pack-doc-repair` — the change whose branch carries this one; its non-selector formatter pipeline (profile-declared formatter, settings key, write-through routing, policy-gated unavailable path) is the template the shell declaration follows.
