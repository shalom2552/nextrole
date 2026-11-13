# Chrome Autofill on non-personal inputs

Researched 2026-11-13 against Chromium `main` and the specs. Question: why do Chrome on Android (Autofill with Google) and Gboard show address, card and password chips above the keyboard on our inputs, and what is the standard way to opt out.

## Findings

1. Two separate mechanisms.
   - Autofill suggestions: chips for a real match between the field and saved data.
   - Manual fallback: the key, card and address buttons in the keyboard accessory, shown when the user has saved data of that kind.
2. `autocomplete="off"` does not opt out of Autofill. The parser ignores `on`, `off` and `false` and assigns no type, so the field is classified by heuristics: `ShouldIgnoreAutocompleteAttribute` in `components/autofill/core/common/autocomplete_parsing_util.cc`.
   - Heuristics read the field's name, id attribute, label and placeholder (`FormFieldData`).
   - `off` only clears `should_autocomplete`, which stops remembered-value history (the spec: "should not remember the control's data").
3. A made-up token (`nope`, `disabled`) parses as `kUnrecognized` and suppresses suggestions (`AutofillField::ShouldSuppressSuggestionsAndFillingByDefault`). The same file lists those values as what developers use to defeat Autofill. MDN calls this a workaround; we do not use it.
4. The accessory buttons ignore the field's attributes. `ManualFillingControllerImpl::ShouldShowAccessoryForLastFocusedFieldType` (`chrome/browser/keyboard_accessory/android/manual_filling_controller_impl.cc`) looks only at the focus type from `PasswordAutofillAgent::FocusStateNotifier::GetFieldType`:

   | Focused element | Buttons shown |
   | --- | --- |
   | password, username-like, any other text `<input>` (text, url, email, tel, number) | whenever any source has saved data |
   | `<input type=search>` | only with a real Autofill match (search-field flag `kAutofillEnableKeyboardAccessoryOnSearchFields` is off by default) |
   | `<textarea>` | never (`kAutofillAtMemorySupportTextAreaOnAndroid` off by default) |
   | contenteditable | only the AtMemory source, flag-gated |

5. Password manager: `autocomplete` `username`, `current-password`, `new-password` and `type=password` mark credential fields; MDN: browsers may ignore `off` there. None of our fields are credentials.
6. No documented per-field opt-out exists beyond the above. MDN: use `off` "only where genuinely necessary (such as for CAPTCHA or one-time token fields)", avoid made-up values. web.dev: `off` is for one-off values and honeypots, and password autofill stays on regardless.
7. GitHub (fetched 2026-11-13): the header search input has only `type=text`, `aria-label`, `placeholder`, no name, id, form or autocomplete. The issues filter has `autoComplete="off"`, `role=combobox` and a descriptive name. Login uses `autocomplete=username` and `current-password`. Nothing special; its plain text inputs get the same Android accessory (not verified on a device).

## Consequences for us

- `autocomplete="off"` stays: it is the standard value for "never reuse past values" and stops history.
- Name, label and placeholder are the only inputs to the field-type guess. Scoped names (`organizations-website`) keep the guess off personal types; they cannot hide the accessory buttons.
- The Android buttons on plain text inputs have no web-side switch. The user turns them off in Chrome settings (Passwords, Addresses, Payment methods: off) or lives with them.
- A search input would hide them, but cmdk's `Command.Input` hard-codes `type="text"` after props, so `type="search"` cannot reach it.

- 2026-11-13: tried the textarea workaround. Single-line text, url, email and phone fields are `LineInput` (`apps/web/src/components/LineInput.tsx`): `<textarea rows=1 wrap=off>`, Enter submits, pasted line breaks become spaces, `inputmode` keeps the url, email and tel keyboards. Number, integer, date and the cmdk search stay `<input>` (number needs the browser's numeric guard; cmdk is not ours). Not yet confirmed on a device.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/autocomplete
- https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill
- https://web.dev/learn/forms/autofill
- https://chromium.googlesource.com/chromium/src/+/main/components/autofill/core/common/autocomplete_parsing_util.cc
- https://chromium.googlesource.com/chromium/src/+/main/components/autofill/core/browser/autofill_field.cc
- https://chromium.googlesource.com/chromium/src/+/main/components/autofill/content/renderer/password_autofill_agent.cc
- https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/keyboard_accessory/android/manual_filling_controller_impl.cc
- https://chromium.googlesource.com/chromium/src/+/main/components/autofill/core/common/autofill_features.cc
- https://github.com/search and https://github.com/login (markup)
