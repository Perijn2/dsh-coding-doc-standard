---
id: ADR-0016
status: accepted
date: 2026-12-12
deciders: [owner]
consulted: []
informed: []
requirements: [REQ-063, REQ-064, REQ-065, REQ-066]
diagrams: []
supersedes: null
superseded_by: null
verification: "The setUp denial carries the declared sentence verbatim between the style sentence and the guide source, a rule without the field renders exactly as before, a non-string exemption rejects the naming declaration through the unavailable path, and the shipped Python and Rust profiles' findings carry their own sentences."
evidence:
  - claim: "The Python function rule's excludeQuery exempts explicit @override and @typing.override decorators, but the finding rendered only the style sentence and the guide URL, so the first fix an agent reached for — renaming setUp — broke unittest: three denials, three full-file rewrites, zero progress."
    artifact: "agent-eval/FINDINGS.md F-3 and languages/python/profiles/modern/profile.json naming rules"
    verified: owner
  - claim: "The rule already carries the fact the message lacks: excludeQuery, excludeNamePattern, and skipAncestors declare the exemption the engine honors; only the rendering dropped it."
    artifact: "src/engine/naming.mjs applyRule message rendering and collectExcludedNodes"
    verified: owner
---

# Pack-Declared Naming Exemption Sentence

## Context and Problem Statement

A naming denial rendered `<label> '<name>' must use <style>. See <guide>.` — the style rule and the guide URL and nothing else. The Python function rule honors an exemption the message never named: a method marked with an explicit `@override` or `@typing.override` decorator is skipped. An agent that wrote `setUp` in a `unittest.TestCase`, read the denial, and reached for the obvious fix — renaming the method — broke the test framework instead. The eval measured three denials, three full-file rewrites, and zero progress, because the message pointed at PEP 8 while the checker's own exclusion was sitting in the profile, unnamed.

## Decision Drivers

- The message is the interface: a finding with a known escape hatch must carry the escape hatch, at the point of denial, not in a skill nobody loads.
- The sentence is a documented fact and the facts rule applies: it must be established from the code and the language, never invented by the renderer.
- A rule without an exemption renders exactly as before: the field is optional and additive, with no behavior change for the existing packs.
- Engine-side silent passes (backtick-escaped Swift/Kotlin/Scala names, Ruby `!`/`?`, leading underscores) are not denials with a hidden fix — they pass without a finding — so they get no hint and no machinery.

## Considered Options

- Option A: engine-derived prose — the renderer inspects each rule's `excludeQuery`, `excludeNamePattern`, and `skipAncestors` and synthesizes the exemption sentence from the declaration.
- Option B: a pack-declared `exemption` sentence per naming rule, rendered verbatim between the style sentence and the guide source.
- Option C: keep the messages and document the exemptions in the pack skills.

## Decision Outcome

Chosen option: **Option B**. A naming rule may declare `exemption` — one complete sentence, including its trailing period, describing the exemption the rule's own exclusions actually honor. `applyRule` appends it verbatim between the style sentence and the guide source; `validateNamingRules` rejects a non-string exemption exactly like the other optional rule fields. The pack owns the sentence under the same facts rule as any documented fact: the shipped Python function rule declares the `@override` exemption (Python 3.12+ or `@typing.override`), and the two Rust rules that declare `skipAncestors: ["impl_item"]` declare that trait implementations follow the trait's naming. The field is recorded in the `language-profile.schema.json` contract and in `docs/naming.md`.

### Consequences

- Good, because a denial now names its own fix: the agent's first response is the right one, and the message stays self-contained with no skill load.
- Good, because the renderer stays dumb: the engine appends a string it validates but never composes, and each pack phrases the sentence for its own language.
- Good, because the field is optional and additive: every existing rule renders unchanged until a pack declares a sentence.
- Bad, because the sentence can drift from the exclusion it describes — a pack that renames the decorator without updating the hint ships a wrong sentence. The pack owns the fact, and the golden-profile pins catch the shipped ones.
- Bad, because rules whose exemptions are engine-side (backticks, Ruby suffixes) carry no hint; their documentation lives in `docs/naming.md` prose instead.

### Confirmation

`tests/naming.test.mjs` pins the verbatim rendering, the unchanged form for a rule without the field, and the invalid-type rejection through `ProviderUnavailableError`; `tests/naming-packs.test.mjs` pins the shipped Python `setUp` denial carrying its sentence and the Rust function and constant findings carrying theirs. The probe run answers the `setUp` denial with the full message.

## Pros and Cons of the Options

### Option A

Good, because the renderer cannot drift from the declaration: the sentence is derived from the exclusions themselves.

Bad, because the engine must phrase Python, Rust, and every future language's exemption from query shapes — prose generation in the engine, the facts rule applied to text no one reviewed, and every rule's hint quality capped by the renderer's phrasing.

### Option B

Good, because the pack declares the sentence next to the exclusion it describes, under the facts rule; the renderer stays dumb; the field is optional, additive, and schema-recorded; the shipped denials become self-fixing.

Bad, because the sentence can drift from the exclusion it describes, and engine-side silent passes get no hint.

### Option C

Good, because no engine or contract change at all.

Bad, because the skill is rarely loaded — the very reason the system-prompt advisory exists — and the denial still sends the agent to rename `setUp`: the measured cost of doing nothing.

## More Information

REQ-063 through REQ-066 are owned by `docs/architecture/requirements/declaration-naming/`; the field shape is recorded in `docs/architecture/contracts/language-profile.schema.json` and `docs/naming.md`. Workstream context: `docs/plans/eval-findings-repair.md` (slice S2) and `agent-eval/FINDINGS.md` F-3.
