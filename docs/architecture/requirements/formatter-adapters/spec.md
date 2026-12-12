---
slug: "formatter-adapters"
title: "Formatter Adapters"
system: the System
phase: P2
status: draft
---

# Formatter Adapters

| id | pattern | priority | statement | adrs |
| --- | --- | --- | --- | --- |
| REQ-028 | ubiquitous | MUST | The System shall implement no formatter-specific knowledge and invoke every formatter only through the adapter contract that its profile declares. |  |
| REQ-029 | unwanted_behaviour | MUST | If a profile declares no formatter, then the System shall run no formatting check on that profile's files. |  |
| REQ-030 | ubiquitous | MUST | The System shall provide stdin-binary, npm-function, and external-command as formatter adapter contracts. |  |
| REQ-031 | ubiquitous | MUST | The System shall ship no default formatter and provision no tool that no installed pack declares. |  |
| REQ-067 | ubiquitous | MUST | The System shall format a pending shell write through the shfmt release the shell pack declares, with the Google shell style flag set and a filename hint for standard input. | ADR-0017 |
| REQ-068 | ubiquitous | MUST | The System shall provision shfmt from the release assets its manifest pins for the host platform, with SHA-256 verification, into the managed bin layout the dependency declaration resolves. | ADR-0017 |
| REQ-069 | optional_feature | MUST | Where the formatShell toggle is on, the System shall deny a pending shell write whose content differs from the formatter's output and point the denial at write_formatted. | ADR-0017 |
| REQ-070 | optional_feature | MUST | Where the formatShell toggle is off, the System shall write the shell candidate documentation-checked and unformatted, reporting the formatter as none. | ADR-0017 |
| REQ-071 | event_driven | MUST | When detailed verification receives a shell path, the System shall run the managed shfmt in diff mode under the pinned flag set. | ADR-0017 |
| REQ-072 | unwanted_behaviour | MUST | If the pinned shfmt binary is unavailable for the host platform, then the System shall degrade the shell formatting check per blockOnMissingFormatter. | ADR-0017 |
