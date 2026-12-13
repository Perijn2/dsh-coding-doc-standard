---
slug: "declaration-naming"
title: "Declaration Naming"
system: the System
phase: P2
status: draft
---

# Declaration Naming

| id | pattern | priority | statement | adrs |
| --- | --- | --- | --- | --- |
| REQ-063 | optional_feature | MUST | Where a naming rule declares an exemption sentence, the System shall render it verbatim between the style sentence and the guide source of every finding the rule produces. | ADR-0016 |
| REQ-064 | ubiquitous | MUST | The System shall render the findings of a naming rule that declares no exemption sentence exactly as the style sentence plus the guide source, with nothing added. | ADR-0016 |
| REQ-065 | unwanted_behaviour | MUST | If a naming rule declares an exemption of a type other than string, then the System shall reject the naming declaration as an invalid rule. | ADR-0016 |
| REQ-066 | ubiquitous | MUST | The System shall declare, for the shipped Python and Rust profiles, the exemption sentence their own exclusion declarations honor. | ADR-0016 |
