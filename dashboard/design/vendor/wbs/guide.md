# How to choose a component, a token and a size

Every agent MUST walk this guide when it builds or reviews a user interface. [DESIGN.md](../../DESIGN.md) sets the rules; this guide MUST answer "which one, and why" for each choice. The [token guide](tokens.md) MUST give the role, the value and the reason for every token.

## Where the system lives

The editable sources MUST stay in `agent-skills-private`, and a consumer repo MUST only hold a read-only snapshot of them.

| What                         | Where                                                              |
| ---------------------------- | ------------------------------------------------------------------ |
| Rules                        | [DESIGN.md](../../DESIGN.md)                                       |
| Token values, the one source | [design/tokens.json](../tokens.json), DTCG 2025.10                 |
| Which token and why          | [design/guide/tokens.md](tokens.md)                                |
| Which component and why      | This page                                                          |
| Platform outputs             | `design/generate.mjs`, run by `design/sync.mjs`                    |
| Stacks, adapters, agents     | [design/architecture.md](../architecture.md)                       |
| Rollout and per-repo state   | [the adoption register](../../specs/design-foundation-adoption.md) |
| A consumer's copy            | `design/vendor/wbs/` in that repo, checked by `verify.mjs`         |

The full generator emits `public-design-docs.json` and its checksum manifest.
Review the pair before use on the public site. The snapshot carries variant
status, accessibility guidance and published React signatures and examples.

## Token discovery

Agents MUST consult the generated `token-catalog.json` or `token-catalog.md`
for the exact role, resolved value, alias and rationale. The generated DSDS
token entries MUST point at the DTCG source rather than define new values.
Agents MUST run the pinned DSDS token validation in main lint when they change the generator or token metadata; a passing schema check MUST NOT be treated as component or platform acceptance.

For a consumer, agents MUST check the source revision in `design/vendor/wbs/manifest.json`, then look up the exact ID and platform in `catalog.json` and the required roles in `token-catalog.json`. The Markdown catalogs MUST provide the equivalent readable reference. Agents MAY traverse `design.dsds.json` for component guidance and exact token dependencies, but MUST check the selected variant and platform status rather than assume every documented variant is implemented. Source rationale MUST stay beside the relevant implementation; generated files MUST NOT be edited. For changes to documentation, agents MUST follow the [DSDS/DTCG documentation contract](../../specs/design-documentation.md).

In canonical output, an agent MUST follow React API references to the matching
package inventory for signatures and source rationale. Platform support MUST
come from the canonical variant record.

## The decision flow

Each UI change MUST follow this flow from top to bottom. A step MUST NOT be skipped because legacy code skips it.

```mermaid
flowchart TD
  A[What does the person need here?] --> B{Does a shared component do it?}
  B -- yes --> C[Use it with a named variant]
  B -- no --> D{Will a second screen or app need it?}
  D -- yes --> E[Add it to the shared system first]
  D -- no --> F[Compose shared primitives in a product pattern]
  C --> G{Which token?}
  E --> G
  F --> G
  G --> H[Component token if one exists]
  H --> I[Else semantic token: layout, color, type, size]
  I --> J[Primitive spacing scale only for a gap no role covers]
  J --> K[Raw value: forbidden, except domain art and simulation]
  K --> L[Check rendered gaps, targets, contrast, text scale]
```

The token order MUST hold. The reason: a component token changes in one place for every app, a semantic token keeps meaning across themes, and a primitive or raw value freezes one screen's guess.

## Themes and product identity

Use only approved theme IDs and semantic roles. The [theme contract](../../specs/design-theme-and-branding.md) defines what may vary and what must remain invariant across products and platforms. Paint MUST use the approved warm dark mode `paint-dark` when it adopts shared controls; its gold accent and warm surfaces retain its identity. A stronger boundary role and cream focus ring separate control outlines and keyboard focus from selection.

## Visual hierarchy and composition

Use [visual-language rules](../../specs/design-visual-language.md) to establish hierarchy, alignment, density, iconography and motion. Use [interface-pattern contracts](../../specs/design-interface-patterns.md) when composing a whole screen or flow. A component catalog entry alone does not establish a complete page pattern.

## Which text and density

Typography MUST use the named roles and weights in the [token guide](tokens.md) and [typography and density contract](../../specs/design-typography-density.md). Comfortable density is the default; compact is reserved for genuinely dense data and MUST NOT shrink text, targets or canonical gaps; spacious MAY increase whitespace using existing spacing roles. Text MUST wrap and scale before a layout hides essential content.

## Which icon

Lucide MUST be the default icon family for shared UI wherever a matching glyph exists. Use the canonical semantic name and 16/20/24 size role; keep the full 44/48 interaction target independent from the glyph. Native symbols MAY serve OS-integrated controls, but a product surface MUST NOT mix icon families or use emoji as control icons.

## Which responsive layout

The [responsive layout contract](../../specs/design-responsive-layout.md) MUST determine how a screen uses available space. Reading and form flows SHOULD stay single-column; collections MAY add columns only while each item remains readable; workspaces MUST protect the canvas and collapse secondary panels; full-bleed media MAY use the viewport while controls respect safe areas. Layout transitions MUST follow content fit, not device labels.

Card MUST group related content. Use flat by default and raised when a distinct surface improves hierarchy. Choose interactive when related content has one primary destination or command. A native link or button MUST carry the visible action label. The article stays passive, and supporting actions MUST remain separate controls after the primary target. React has all three variants in source. Consume the interactive variant from a verified release of `@workbench-soft/web-ui` 0.10.0 or later.

Page gutters MUST use existing spacing roles: 16 logical units minimum, 24 as the standard and 32 on wider frames. The outer page frame MUST own the gutter; nested cards and panels MUST add only their own component padding. A component inside a narrow panel MUST adapt to that panel's width, not the overall viewport.

## Which performance

The [runtime performance contract](../../specs/design-runtime-performance.md) MUST guide perceived responsiveness, rendering, media loading and lifecycle. A direct action SHOULD receive visual acknowledgement within 100 ms at p95; longer work MUST expose honest busy/progress feedback. Measure on representative constrained hardware, not only a developer workstation. Virtualize and defer work when measurement justifies it; do not trade away accessibility or correctness.

## Action catalog

Agents MUST consult the generated catalog for `button` (primary, secondary, quiet, danger), `icon-button` (primary, secondary, quiet, toggle) and `segmented-control` (single, multiple, chips). The web button and icon-button variants have implementations. Both segmented-control variants have React source implementations; Compose, SwiftUI and React Native sources are implemented without device acceptance. The shared React package 0.4.0 is published; DF05 acceptance and consumer adoption remain separate. Agents MUST NOT treat planned metadata as an available runtime implementation. A segmented control MUST represent related persistent choices, not independent commands. Use the joined group for 2 to 4 short modes that fit one line, and `chips` for more choices, longer labels or a row of filters. Chips have React, React Native and SwiftUI sources. The Compose source waits for a compile run, so check the catalog. The single variant MUST use a named radio group and native radio choices; the multiple variant MUST use named toggle buttons with independent pressed states. Use the shared React implementation after its immutable package release passes Checks.

The web button uses `createActionButton(document, options)` from the generated `web-button.mjs` with the generated `web-button.css`. Agents MUST use the native button callback rather than add competing click handlers; asynchronous actions MUST set busy before starting and clear it when they settle. Supply a short localized busy message, retain the visible label, and reserve the progress slot. Consumer selection MUST follow the exact variant's catalog status. The React adapter MUST use the shared `@workbench-soft/web-ui` package after its immutable release passes Checks. The React Dialog MUST use Radix and the canonical dialog roles. For irreversible confirmation, the consumer MUST explicitly focus the safe action using `onOpenAutoFocus` and commit destructive work only after explicit activation. Both web variants have source compositions; verification remains outstanding. Product-specific content and localized close actions MUST remain in the consumer.

## Checkbox choices

Agents MUST use `checkbox` for independent form choices and aggregate selection, not mutually exclusive choices or immediate on/off settings. The binary and mixed variants have React source implementations in `@workbench-soft/web-ui` candidate 0.5.0. The Compose, SwiftUI and React Native sources are implemented, and device acceptance remains open. Desktop, TV and games use the adapter that the catalog names. Agents MUST check immutable release and DF05 evidence before adoption. For example, a select-all checkbox MUST derive its state from enabled child options, select all enabled options when unchecked or mixed, and clear them when checked. Disabled child values MUST remain unchanged; no enabled children means the aggregate MUST be disabled. The full visible label MUST activate the control, Space MUST toggle it, and assistive technology MUST receive the checked or mixed state. No implementation MAY be used until its platform status and release evidence permit it.

## Immediate settings

Agents MUST use `switch` for one setting that changes on or off immediately. The visible label MUST stay the same in both states. Use the native switch role and show the checked state. If an update is asynchronous, expose busy and prevent repeat activation. If the update fails, restore the prior value and show an associated error. Use Checkbox for independent choices and RadioGroup for mutually exclusive options. React package candidate 0.7.0 implements the standard variant; the consumer MUST own rollback and provide a localized busy message when pending. Agents MUST check immutable release and DF05 acceptance before adoption. The Compose, SwiftUI and React Native sources are implemented, and device acceptance remains open. Desktop, TV and games use the adapter that the catalog names.

## Mutually exclusive choices

Agents MUST use `radio-group` when a person selects one of a small set of independent alternatives, with a visible group label and individual option labels. Use vertical layout for longer labels or descriptions; the horizontal variant MUST wrap rather than shrink targets. The selected option MUST remain distinct from focus; disabled options MUST NOT activate, and validation MUST NOT erase the selection. Prefer native radio semantics, arrow navigation and Space. A checkbox is for independent choices; a segmented control is for joined modes. The React package candidate 0.6.0 implements both variants with native fieldset, legend and radio inputs. Agents MUST check immutable release and DF05 evidence before adopting them. The Compose, SwiftUI and React Native sources are implemented, and device acceptance remains open. Desktop, TV and games use the adapter that the catalog names.

Agents MUST use `select` for one value from a closed list when showing all alternatives is not useful. Prefer the native variant for a short list; use searchable for longer lists that benefit from filtering. The query and highlighted option MUST NOT commit a selection. Keep a stable visible label and explicit unselected state; never silently replace an unavailable value. Escape or selection MUST restore focus to the searchable trigger; Tab and outside activation MUST preserve their destination, Escape MUST cancel uncommitted changes, and no matches MUST remain distinct from empty data, loading and failure. Use a labeled read-only display for noneditable values. React package candidate 0.8.0 implements native Select; the consumer MUST provide localized prompts, own the controlled value and gate mandatory forms when no choices are available. Agents MUST check immutable release and DF05 evidence before adoption. React candidate 0.9.0 implements SearchableSelect using Radix Popover and cmdk, with a native required-validation proxy and independent localized source status; the consumer MUST own the committed value. The Compose, SwiftUI and React Native sources are implemented, and device acceptance remains open. Desktop, TV and games use the adapter that the catalog names. The immutable release and DF05 acceptance MUST pass before promotion.

## Which state

The [component state model](../../specs/design-component-state-model.md) MUST keep focus, selection, hover, press, disabled, busy, validation and content outcomes distinct. A selected control MAY also be focused; an invalid field MUST keep its error message when focused; a busy action MUST prevent duplicates without losing its name or focus. Read-only values MUST remain inspectable and copyable, unlike disabled controls.

## Which motion

Motion MUST follow the [motion and feedback contract](../../specs/design-motion-and-feedback.md). Use `motion.fast` for small control changes, `motion.normal` for bounded overlays and `motion.slow` only for larger context transitions; use `motion.instant` when movement is unnecessary or reduced motion is active. A transition MUST communicate a state change, remain interruptible and never delay an action.

## Which container

A container MUST be the lightest one that does the job. The lighter the container, the less it hides the work the person came for.

| The person needs to                           | Use                          | Why                                                          |
| --------------------------------------------- | ---------------------------- | ------------------------------------------------------------ |
| Change a value in place                       | Inline control               | No context switch; the result shows where the eye already is |
| Pick from a short list tied to one control    | Anchored popover or menu     | Keeps the trigger and the canvas in view                     |
| Add a short description to a labeled control  | Tooltip                      | Keeps the trigger focus and exposes supplemental help        |
| Explain a control with interactive content    | Popover                      | Keeps the work visible and restores focus on dismissal       |
| Switch between sibling views within a region  | Tabs                         | Links each labeled tab to its panel                          |
| Reveal sections within one list               | Accordion                    | Keeps each header visible and allows one open section        |
| Browse parts or tools on a phone              | Bottom sheet, max 40% height | The canvas stays usable and selection returns to placement   |
| Read help or goals while working              | Collapsible header or chip   | Reachable without covering the work                          |
| See a secondary view beside the main one      | Side panel with close        | Wide screens have room; narrow ones MUST collapse it         |
| Confirm a destructive or blocking decision    | Modal dialog                 | Only here is stopping the person the right outcome           |
| Do a focused multi-step task, such as sign-in | Full screen                  | Nothing else on screen matters until it ends                 |

## Which action style

Each screen MUST have at most one primary action per region. Two primary buttons make the person choose between equals, which slows every visit.

| Action             | Style                                | Why                                                                                                       |
| ------------------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| The main next step | Accent fill                          | The eye finds it first                                                                                    |
| Other useful steps | Outline or tonal                     | Visible, but they do not compete                                                                          |
| Rare or reversible | Text or icon with name               | Saves space; an accessible name MUST stay                                                                 |
| Destructive action | Danger; confirm only if irreversible | Reversible actions SHOULD offer immediate undo; do not add a confirmation that merely interrupts recovery |

Use the shared React ActionMenu for a group of commands. The shared
React Toolbar keeps required commands visible and moves secondary commands
to ActionMenu in priority order as space narrows.

## How many toolbar rows

Action toolbars MUST follow the [adaptive action layout contract](../../specs/design-interface-patterns.md#adaptive-action-layout). One row SHOULD be preferred; two rows MUST be the maximum. Keep the current task's essential actions and dismissal reachable; move occasional commands into labeled overflow instead of reducing gaps, targets or text. A toolbar MUST NOT gain a third row, even on narrow phones or at large text sizes. The surrounding layout MUST adapt instead.

## Which size

A size MUST come from the person's context, not from the space left over.

| Context                | Control height              | Body text   | Why                                             |
| ---------------------- | --------------------------- | ----------- | ----------------------------------------------- |
| Phone or tablet touch  | 48 on Android, 44 elsewhere | body 16     | A finger needs about 9 mm; smaller misses       |
| Desktop with a pointer | 44 minimum                  | body 16     | Same target keeps one component for both inputs |
| TV, viewed from a sofa | Scale the stage, keep roles | heading 24+ | Distance shrinks text; roles keep the hierarchy |
| Dense data table       | 44 rows, label 14           | label 14    | Density comes from fewer columns, not tiny rows |

## Component and token lifecycle

In an Expo app, import each control from the snapshot and follow [React Native controls](../react-native/README.md). Set the product palette once in `WbsProvider`. Mount a dialog, sheet or toast to open it. Use the undo toast for a result the person can take back, and an alert for one that needs an answer.

On the web, agents MUST take DatePicker, ListRow, Toast, EmptyState, Sheet, Panel, ContextMenu, the contextual Toolbar and the chips of SegmentedControl from `@workbench-soft/web-ui`. DatePicker returns a day, or a whole month with `variant="month"`. The app MUST pin a published release that holds the component, since main can be ahead of it. Wrap the app once in `ToastProvider` before the first toast.

Use the Expo Date Picker for a single civil date, and its `month` variant when the person plans by month and no day is known. Set `first` and `last` when some dates can't be picked. Set range rules in the consuming feature and keep the saved date while the person browses months and years. Keep Cancel reachable while the day or year choices scroll.

Before adding a new shared primitive, variant, pattern or token, check the [governance contract](../../specs/design-governance-lifecycle.md). Prefer composition over new variants and require a migration path before deprecation.

## Feedback catalog

The shared React Alert implements info, success, warning and danger in [Web UI 0.13.0](https://github.com/workbench-soft/workspace/releases/tag/web-ui-v0.13.0); the Compose, SwiftUI and React Native sources are implemented without device acceptance. Use localized status-bearing text and a distinct decorative icon, not color alone. Keep essential feedback available until resolved. Only the optional corrective action is focusable; static alerts do not announce automatically, and dynamic message regions announce politely unless the condition is urgent. Check the platform matrix and immutable package release before selecting an implementation.

## Component catalog

The [catalog schema](../../specs/design-catalog-schema.md) defines how to distinguish planned, implemented and verified component variants on each platform. The generated `catalog.md` provides the readable index; `catalog.json` provides complete metadata. Check the exact variant and platform status before reuse; a documented contract is not proof that an implementation is available. The web icon-button record points to the React package; the Compose, SwiftUI and React Native variants point to their sources in this repository.

## Input catalog

Agents MUST consult the `text-field` record for single-line, multiline, search and password. The shared React implementation adapts shadcn/ui Input, Textarea and Field with native input props. Use a visible label, associate hints and errors, and preserve read-only values and entered text; a placeholder MUST NOT substitute for a label. Only the search variant MAY hide its label from sight; the name is still read aloud and a search icon shows. The immutable React package 0.4.0 is published; per-variant DF05 acceptance and consumer adoption remain separate. The Compose, SwiftUI and React Native sources are implemented, and device acceptance remains open. Desktop, TV and games use the adapter that the catalog names.

## Planned shared components

The [DF03 component brief](../../specs/design-component-contracts.md) defines the intended variants, anatomy and behavior of each component family. Agents MUST check actual platform availability before selecting one. Use a button for an action, a switch for an immediate setting, a segmented control for related modes, a menu for commands and a select for a value. Keep routine panels nonmodal; feedback MUST preserve the task context.

## Before merge

Use the [design review protocol](../../specs/design-review-protocol.md) to compare the same task and states at the exact revisions. A screenshot or personal preference alone is not acceptance evidence.

Each UI PR MUST state the components, variants and token roles it used, and MUST show the rendered result at a narrow and a wide size. A choice outside this guide MUST name its reason in the PR, and a reusable one MUST come back here as a new row.

## Running design tools

Agents MUST use [design-tools](https://github.com/workbench-soft/agent-skills-private/blob/main/skills/design-tools/SKILL.md)
for source validation, snapshot delivery, offline checks and CSS migration.

## Migrating existing CSS

For an existing layout that already matches the chosen role, run the
[exact-value CSS codemod](../README.md#migrate-an-equivalent-css-value)
after verifying the consumer snapshot. Agents MUST review the role by purpose
and compare rendered geometry in the affected states and widths. The command
applies the reviewed change to one stylesheet at a time.
