; Names public items only: each item kind carries a visibility_modifier child
; exactly when it is pub, so private items are never units. Trait method
; signatures are function_signature_item nodes and stay unlisted. The last
; four patterns extend the same obligation to the remaining public item
; kinds: constants, statics, type aliases, and unions carry a document like
; every other unit. Macro definitions stay unlisted: their doc binding is
; untested.
((function_item (visibility_modifier)) @unit)
((struct_item (visibility_modifier)) @unit)
((enum_item (visibility_modifier)) @unit)
((trait_item (visibility_modifier)) @unit)
((mod_item (visibility_modifier)) @unit)
((const_item (visibility_modifier)) @unit)
((static_item (visibility_modifier)) @unit)
((type_item (visibility_modifier)) @unit)
((union_item (visibility_modifier)) @unit)
