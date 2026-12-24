# Which token, and why

Every agent MUST pick tokens from this page by role, and MUST read the reason before it bends one. Values are logical px; Android MUST map dimensions to dp and type to sp, iOS to points with Dynamic Type. Names MUST appear as `--wbs-<name>` in CSS, `wbs_<name>` in Android resources and `WbsTokens.<name>` in Kotlin and Swift.

## Generated token reference

The source-owned `design/token-rationale.json` MUST describe every semantic
and component role. The generated `token-catalog.json` and `token-catalog.md`
MUST expose each exact path, type, resolved value, alias and reason, including
all color modes. `tokens.dsds.json` MUST reference the DTCG source without
redeclaring its values. The combined `design.dsds.json` MUST link component and pattern entries to exact token IDs with `depends-on` references; its token entries MUST match `tokens.dsds.json`. Agents MUST NOT edit generated references. The upstream DSDS 0.21.2 schema and the DTCG path/type check MUST reject invalid generated token documentation in Checks.

React API references in canonical output MUST resolve to the reviewed package
inventory. Token dependencies MUST continue to resolve to canonical DTCG IDs.

For a new control or layout, agents MUST first search the exact semantic or component role in `token-catalog.json`, inspect its rationale and aliases, then consume the matching platform adapter. For example, `semantic.layout.controlGap` resolves the spacing between independent controls; choose it by purpose rather than copying its numeric value. A component role MUST take precedence when the component contract defines one. Missing or orphaned rationale MUST fail generation.

The public documentation snapshot keeps each token ID, resolved value, alias
and rationale. Its separate manifest binds those facts to the canonical source
revision. Link by token ID when generating a public page.

## Why a 4-unit scale

The spacing scale MUST stay on multiples of 4: 0, 4, 8, 12, 16, 24, 32, 48, 64. Each step is big enough to see, so two neighbours always look clearly different, and 4 divides every common screen density without blurry half pixels.

## Layout gaps: how far apart

An agent MUST choose the gap by the relationship between the two things, not by the space left. Distance tells the person what belongs together (proximity), so the gap grows as the relationship weakens.

| Token                          | Value    | Use between                                  | Why                                                 |
| ------------------------------ | -------- | -------------------------------------------- | --------------------------------------------------- |
| `spacing-xs`                   | 4        | An icon and its label, a value and a unit    | They read as one thing                              |
| `layout-control-gap`           | 8        | Two independent controls                     | The minimum that stops a mis-tap on the neighbour   |
| `layout-group-gap`             | 12       | Groups of related controls                   | Visibly more than 8, so groups separate at a glance |
| `layout-section-gap`           | 16       | Sections of a panel or form                  | A new topic starts                                  |
| `layout-region-gap`            | 24       | Major regions: sidebar, canvas, toolbar      | The layout's skeleton is clear before any detail    |
| `spacing-2xl` to `spacing-4xl` | 32 to 64 | Page margins and hero blocks on wide screens | Wide screens need air; MUST shrink on narrow ones   |
| `spacing-none`                 | 0        | Joined segments, continuous surfaces only    | Anywhere else zero makes two controls one target    |

The [adaptive action layout contract](../../specs/design-interface-patterns.md#adaptive-action-layout) MUST keep `layout-control-gap` between independent action slots, including wrapped rows and the overflow trigger. `layout-group-gap` MUST separate groups. The two-row limit MUST use reflow and disclosure, not a smaller spacing token or a smaller hit area; no additional token is needed.

Use `layout-control-gap` between action menu items and toolbar commands.
Menu items use `size-control-minimum` for the target. The menu reuses the
raised surface, label typography and focus roles.

A radio group MUST use `size-control-minimum` for each labeled option (`size-android-touch-minimum` on Android), `size-icon-small` for the indicator alone, `layout-control-gap` between independent options including wrapped rows, `layout-group-gap` between the legend and the option group, `spacing-sm` for option padding, and `spacing-xs` for supporting text. The React implementation uses those roles for both variants, including the full option focus outline and wrapping layout. Use the existing label typography, `radius-control` and `border-focus` roles; do not add a radio-specific token.

## Page gutters and safe areas

The [responsive layout contract](../../specs/design-responsive-layout.md) MUST keep page gutters on the existing spacing scale. Use `spacing.lg` (16) as the minimum, `spacing.xl` (24) as the standard and `spacing.2xl` (32) when a wider frame supports it. The outer frame owns the gutter; nested components use their own padding roles. Safe-area insets MUST add to the gutter and MUST NOT replace it or be applied twice. No new breakpoint or gutter token is needed.

## Padding: how much room inside

Padding MUST be at least the gap between the container's children. The reason: when the inside is tighter than the outside, content looks like it belongs to the neighbour.

| Token                          | Value | Use for                   | Why                                        |
| ------------------------------ | ----- | ------------------------- | ------------------------------------------ |
| `component-panel-padding`      | 16    | Cards, panels, sheets     | Matches the section gap inside             |
| `layout-panel-padding-minimum` | 12    | Compact panels on phones  | The floor; below it text touches the edge  |
| `component-dialog-padding`     | 24    | Dialogs                   | A dialog is a region of its own            |
| `component-button-gap`         | 8     | Icon to label in a button | Same as a control gap, reads as one button |

## Size: how big to touch and see

Interactive size MUST come from the hand and the eye, not from the layout.

| Token                        | Value | Use for                           | Why                                        |
| ---------------------------- | ----- | --------------------------------- | ------------------------------------------ |
| `size-control-minimum`       | 44    | Every tap or click target         | WCAG 2.2 and Apple; about a fingertip      |
| `size-android-touch-minimum` | 48    | Every Android target              | Material guidance; Android users expect it |
| `size-icon-small`            | 16    | Inline with caption or label text | Matches the text's x-height                |
| `size-icon`                  | 20    | Icons in buttons and list rows    | Clear at arm's length beside 14 to 16 text |
| `size-icon-large`            | 24    | Standalone icons, toolbars        | Recognisable without a label nearby        |

A checkbox MUST use `size-icon-small` for its glyph, `size-control-minimum` for the full labeled target, `layout-control-gap` between independent rows and between the glyph and copy, `spacing-xs` between label and guidance, the label typography role and `radius-control` for the full target focus ring. No new token is needed.

A switch MUST use `size-control-minimum` for its full target, `size-android-touch-minimum` on Android, `radius-pill` for the track, `layout-control-gap` between the control and its copy, `spacing-xs` for its supporting text, the label typography roles, `border-default` and `border-focus` for its edges, and `motion-fast` for its state change. Reduced motion MUST use `motion-instant`. The React source uses these existing roles for the full target, thumb geometry and reduced-motion transition; no new token is needed. In catalog metadata, color dependencies MUST use exact DTCG paths under each supported theme; runtime CSS uses the existing theme-aware color aliases.

An icon smaller than its target MUST keep the full target around it; the reason is that the person aims at the space, not the glyph. Shared UI MUST use Lucide semantic icon names where available and these size roles; native OS symbols are a scoped exception, not a second icon family.

## Type: which role

Text MUST take a role, not a size. Roles keep hierarchy when a platform scales text, and each step is far enough from the next to read as a different level.

| Role            | Size/line | Use for                                 | Why                                           |
| --------------- | --------- | --------------------------------------- | --------------------------------------------- |
| `caption`       | 12/16     | Timestamps, hints, metadata             | Secondary; MUST NOT label a primary control   |
| `label`         | 14/20     | Buttons, tabs, field labels, table rows | Compact but legible on every control          |
| `body`          | 16/24     | Reading text, descriptions, inputs      | The size browsers and phones treat as default |
| `heading-small` | 20/28     | Card and panel titles                   | One step above body                           |
| `heading`       | 24/32     | Section titles                          | Starts a new part of the page                 |
| `title`         | 32/40     | Screen title, one per screen            | Answers "where am I"                          |
| `display`       | 40/48     | Marketing and empty-state heroes        | Rare; it competes with everything else        |

Line height MUST stay at the paired value; the 1.33 to 1.5 ratio keeps long lines readable and stops wrapped labels from colliding. Weight MUST carry emphasis inside a role: regular 400 for text, medium 500 for labels, semibold 600 for headings, bold 700 only for short emphasis.

A product theme that shows its button labels in capitals takes the letter space from `tracking-caps` (0.14 of the text size). No other text takes it. [Label case](../../specs/design-theme-and-branding.md#label-case) holds the rule.

The [typography and density contract](../../specs/design-typography-density.md) MUST govern role selection, line length, font fallback and density profiles. Density MUST NOT create a second type scale or smaller target sizes; all profiles MUST use the existing type and spacing roles.

## Color: which role

Color MUST come from a semantic role, so a product theme MAY swap the palette while meaning and contrast stay.

| Role                           | Use for                          | Why                                                         |
| ------------------------------ | -------------------------------- | ----------------------------------------------------------- |
| `canvas`                       | The app background               | The base every surface sits on                              |
| `surface`                      | Cards, panels, sheets            | One step off the canvas groups content                      |
| `raised`                       | Popovers, menus, dialogs         | Above surfaces; pairs with an elevation                     |
| `text`                         | Primary text and icons           | Highest contrast on every surface                           |
| `muted`                        | Secondary text                   | Still meets 4.5:1; MUST NOT hold the only copy of key info  |
| `border`                       | Field outlines, dividers         | Meets 3:1 for non-text UI, so fields stay findable          |
| `accent`, `on-accent`          | The primary action and selection | One accent keeps the next step obvious                      |
| `focus`                        | The keyboard focus ring          | Distinct from accent so focus stays distinct from selection |
| `success`, `warning`, `danger` | Status, with an icon or word     | Color-blind people MUST get the same message from the text  |

## Product themes

A product MAY keep its own palette only as a theme in `design/tokens.json`: a `semantic.color.<product>Dark` or `<product>Light` mode that maps every role above. The reason: the roles, contrast checks and adapters stay shared, so a product keeps its look without a second token source. The page MUST select it with `data-wbs-theme="<product>-dark"`; Kotlin and Swift MUST read the `<product>DarkColor*` constants. Lumiere is the first: `lumiereDark`, gold accent on near black, white focus to match its TV focus pill. Paint uses `paintDark` (web: `paint-dark`), preserving the editor’s warm charcoal surfaces, gold accent and cream text. Its shared border MUST remain visible at 3:1 or more, and the cream focus role MUST stay distinct from gold accent.

## Shape, depth and motion

Radius, elevation and motion MUST signal what a thing is and how it behaves; they MUST NOT be decoration.

| Token                                 | Value  | Use for                             | Why                                                 |
| ------------------------------------- | ------ | ----------------------------------- | --------------------------------------------------- |
| `radius-small`                        | 4      | Badges, chips inside controls       | Softens small shapes without making them blobs      |
| `radius-control`                      | 8      | Buttons, fields                     | Reads as touchable                                  |
| `radius-panel`                        | 12     | Cards, panels, sheets               | Larger shapes need a larger radius to look the same |
| `radius-dialog`                       | 16     | Dialogs                             | The top layer looks the softest                     |
| `radius-pill`                         | 999    | Pills, toggles, avatars             | Fully round ends at any height                      |
| `elevation-flat` to `elevation-modal` | 0 to 3 | Canvas, raised card, overlay, modal | Depth order MUST match stacking order               |
| `border-default`                      | 1      | Outlines and dividers               | Visible without weight                              |
| `border-focus`                        | 2      | Focus rings                         | WCAG 2.2 focus appearance needs a 2 px ring         |
| `motion-instant`                      | 0 ms   | Reduced-motion mode, toggles        | No delay where motion would only slow the person    |
| `motion-fast`                         | 120 ms | Hover, press, small state changes   | Feels immediate                                     |
| `motion-normal`                       | 200 ms | Panels and sheets opening           | Long enough to follow where it came from            |
| `motion-slow`                         | 320 ms | Large view changes                  | Upper limit; slower feels sluggish                  |

Reduced-motion preference MUST switch every nonessential transition to `motion-instant`.

Motion MUST use the existing `semantic.motion` roles: instant (0 ms), fast (120 ms), normal (200 ms) and slow (320 ms). Interface transitions SHOULD stay at or below 320 ms; a longer animation MUST be a user-controlled domain activity, not routine UI chrome. Entry motion SHOULD decelerate and exit motion SHOULD accelerate using the platform adapter's shared mapping. The canonical source does not define easing tokens, so components MUST NOT add local curve constants or arbitrary duration values.

## Token lifecycle

A token role MUST be proposed, reviewed, deprecated and retired according to the [governance contract](../../specs/design-governance-lifecycle.md). A token MUST express semantic meaning rather than one screen's chosen value.

The [design review protocol](../../specs/design-review-protocol.md) defines how reviewers verify token use in the rendered interface and how exceptions are documented.

The [catalog schema](../../specs/design-catalog-schema.md) requires each component variant to reference canonical token paths. The catalog validator resolves those paths against this one token source during generation; component metadata MUST NOT embed raw color, dimension or duration values.

## Product theme acceptance

The [theme contract](../../specs/design-theme-and-branding.md) requires complete semantic role maps and contrast checks for rendered states, not just palette swatches. Product identity belongs in approved theme mappings and domain assets; layout, targets, type metrics and interaction semantics remain shared.

## Visual roles and composition

The [visual-language specification](../../specs/design-visual-language.md) governs hierarchy, alignment, density, iconography and motion without adding competing values. The [interface-pattern contracts](../../specs/design-interface-patterns.md) define how these roles compose into screens. If a pattern requires a value absent from the canonical source, propose a semantic role and reason instead of hardcoding it.

The [runtime performance contract](../../specs/design-runtime-performance.md) MUST govern rendering and resource budgets. Performance targets are measured product requirements, not visual tokens; implementations MUST NOT invent per-component duration or spacing values to hide slow work.

## Component state mapping

React Card MUST use `component-panel-padding`, `component-panel-gap`, `component-panel-radius`, the default border and the surface or raised color role. Use `elevation-flat` or `elevation-raised` to preserve the canonical stacking order. Keep the article passive and keep actions independently focusable. The catalog MUST reference each exact theme color path.

Action catalog entries MUST reuse the existing button minimum, Android minimum, label, radius, focus and motion roles; independent action slots MUST retain the control gap, while joined segments retain their individual targets. No new values are introduced by the action catalog. React segmented controls MUST reuse button target, radius and label roles and semantic border, accent, on-accent, surface and focus roles; persistent selection also uses an underline, independent of focus. Reflow MUST retain each segment's full target.

Text fields MUST use the body role for editable text, the label role for labels and guidance, the control minimum, control radius, border and focus roles. Errors MUST use the semantic danger role plus an associated message; read-only values MUST remain legible and focusable. The existing control gap MUST separate independent affordances. No new token is needed.

Select MUST use `size-control-minimum` for its full trigger and interactive option targets, `size-android-touch-minimum` on Android, `size-icon-small` for its indicator alone, `radius-control`, `border-default` and `border-focus` for its control and focus, body typography for values and label typography for guidance. Use `spacing-xs`, `spacing-sm`, `spacing-md`, `layout-control-gap` and `layout-group-gap` for field and list spacing. Searchable overlays use `elevation-overlay` with canonical theme colors. Catalog color references MUST resolve to exact theme paths. No new token is needed. Native React Select reuses the field label, description and layout roles and leaves popup styling and interaction to the platform. React SearchableSelect MUST reuse these roles for the trigger, search input, list targets, committed selection, active-option outline and nonmodal popup. No new token is needed.

The implemented web button uses the button target, radius, gap and label aliases, semantic label and caption line heights, medium weight, spacing xs/md, default and focus borders, and theme color variables. It MUST NOT shrink a target to fit a translated label; content wraps instead. Busy progress uses the existing caption role and a reserved slot; it MUST NOT replace the action label.

The React web adapters MUST use these same button roles. Focused-task and confirmation dialogs MUST use the existing dialog padding and radius, raised surface, section and action gaps, focus border, heading-small and body roles. Confirmation actions MUST retain the canonical button target and gap; use the danger variant for the irreversible action and focus the safe choice. No additional token source is allowed.

Interactive Card MUST keep the panel padding, gap and radius. Its primary link reuses the control minimum and radius, label typography, medium weight, small inline spacing and canonical focus border and color. The command uses Button. Supporting actions MUST keep the control gap when they wrap.

Tooltip MUST reuse the raised surface, text and border colors, default border, control radius, overlay elevation and label typography. Small spacing separates the message from the trigger and pads the text. The trigger retains its own size and focus tokens.

Alert MUST reuse surface, text, border, success, warning and danger color roles; use the icon role for the decorative symbol, minimum panel padding, control gap, control radius, default border and body typography. Info uses the normal text color; other variants use their respective status color for the symbol, not as the sole status cue. Corrective actions retain their own control roles. A native corrective link uses the control minimum, small inline padding, label typography and canonical focus outline.

Tabs MUST reuse the control minimum and radius, independent control gap, label typography, surface roles and canonical focus outline. Preserve the gap in both axes when labels wrap. Use a visible underline for selection and the section gap before the panel.

Popover MUST reuse the raised surface, text and border roles, panel padding and radius, group gap, overlay elevation, body and heading-small typography and the canonical focus outline. Its entry animation uses `motion-normal` and reduced motion removes it. The information variant keeps focus on the trigger; the interactive variant moves focus into the surface without trapping it.

Accordion headers MUST reuse the control minimum, independent control gap, label typography and focus outline. A list MAY supply its existing row layout while the accordion binds the expansion state. The Compose header uses the Android touch minimum. Both native headers use the small inline padding.

The [component implementation brief](../../specs/design-component-contracts.md) MUST use these existing roles before requesting new ones. The [component state model](../../specs/design-component-state-model.md) MUST govern how roles combine. Focus uses `focus` and `border-focus`, primary action uses `accent` and `on-accent`, overlays use `raised` and the appropriate elevation, and status uses the semantic status role plus text or icon. Hit area and icon size MUST remain separate. State changes use `motion-fast`, bounded overlays `motion-normal`, and reduced motion `motion-instant`; no new literal values are introduced by the brief.

Date Picker uses the control minimum, Android touch minimum and independent control gap for day and navigation buttons. The dialog uses the section gutter, dialog padding and radius. Raised surface and primary text keep the date legible, accent marks selection and the focus border remains distinct. The day layout reflows when the window or text size leaves too little room for full targets.

## When no token fits

An agent MUST NOT invent a value. It MUST first try the next role up or down, then propose a new role in `design/tokens.json` with its reason added to this page, in the same PR. A domain value, such as a game board cell or a chart scale, MAY stay raw and MUST sit outside UI chrome.

## Equivalent pixel values in CSS

Agents MAY apply the [exact-value CSS codemod](../README.md#migrate-an-equivalent-css-value)
to replace a scalar pixel value with a reviewed role that resolves to the same
value in the pinned web CSS. A shared number alone does not establish a role.
Scalable type, theme colors and compound declarations MUST use their own
migration and validation.
