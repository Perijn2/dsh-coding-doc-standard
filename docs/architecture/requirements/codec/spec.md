---
slug: "codec"
title: "Codec"
system: the System
phase: P2
status: draft
---

# Codec

| id | pattern | priority | statement | adrs |
| --- | --- | --- | --- | --- |
| REQ-010 | ubiquitous | MUST | The System shall decode each language native documentation syntax into the universal contract through the language pack codec declaration. | ADR-0001 |
| REQ-011 | ubiquitous | MUST | The System shall skip the preamble a profile declares, including shebang lines, before decoding the documentation header. | ADR-0003 |
| REQ-012 | unwanted_behaviour | MUST | If the documentation header is not the first content after the declared preamble, then the System shall report the file as missing its documentation header. | ADR-0003 |
| REQ-013 | event_driven | MUST | When a codec declaration names a field spelling, the System shall decode text matching that spelling into the universal field name. | ADR-0003 |
| REQ-059 | event_driven | MUST | When a documented public unit's declaration wraps across multiple lines, the System shall find the docstring below the declaration's closing line and decode it as the unit's document. | ADR-0015 |
| REQ-060 | unwanted_behaviour | MUST | If a wrapped declaration carries no docstring, then the System shall report exactly one missing-documentation finding for the unit. | ADR-0015 |
| REQ-061 | ubiquitous | MUST | The System shall bind a single-line declaration's docstring from the first non-blank line following the declaration. | ADR-0015 |
| REQ-062 | unwanted_behaviour | MUST | If the declaration walk never returns to zero bracket depth, then the System shall report the unit undocumented instead of scanning past the end of the content. | ADR-0015 |
