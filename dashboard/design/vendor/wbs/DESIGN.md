# Workbench Soft design foundation

All agents MUST apply this foundation to new or changed user interfaces in every Workbench Soft repository. Product identity MAY vary; interaction quality, accessibility and semantic token contracts MUST NOT vary.

## One system, every agent and platform

- [The architecture](design/architecture.md) MUST define the shared component, token, adapter and validation contract for every current and future technology stack. The organization MUST have exactly one editable design system.
- All agents, including Claude, GPT, Codex, Copilot, Cursor, Gemini, Kimi, OpenCode and subagents, MUST read the current rules and component contracts before UI planning, implementation or review. Missing or stale canonical context MUST block new UI changes.
- Product-specific themes MUST use centrally reviewed semantic mappings. Agents MUST NOT introduce competing local token sources, component variants with arbitrary values, or overrides that weaken the foundation.
- Each UI change MUST use shared primitives and named variants when available, and MUST add reusable gaps to the shared system instead of inventing parallel implementations. Product patterns MAY compose them.
- Every applicable repository MUST enforce the design contract through its existing main Checks and publication gate; agents MUST NOT bypass or weaken checks. Existing violations MUST have a shrinking baseline.

## Choosing components and tokens

- Shared components, patterns, variants and tokens MUST follow the [governance and lifecycle contract](specs/design-governance-lifecycle.md); deprecated assets MUST have an explicit migration path.

- Agents MUST use the [design review protocol](specs/design-review-protocol.md) to record evidence, classify findings and decide acceptance; subjective preference MUST NOT replace reproducible task evidence.

- Agents MUST apply the [visual language and composition rules](specs/design-visual-language.md), the [typography and density contract](specs/design-typography-density.md), the [responsive layout contract](specs/design-responsive-layout.md), the [motion and feedback contract](specs/design-motion-and-feedback.md), the [runtime performance contract](specs/design-runtime-performance.md) and shared [interface patterns](specs/design-interface-patterns.md) rather than inventing local conventions.
- Shared UI icons MUST use Lucide glyphs and semantic names wherever a matching icon exists; native symbols MAY be used for OS-integrated controls when platform conventions require them, without mixing icon families arbitrarily.
- Component state combinations MUST follow the [component state model](specs/design-component-state-model.md); focus, selection, availability, activity, validation and content outcomes MUST remain semantically distinct.

- Agents MUST walk [the decision guide](design/guide/README.md) for every component, container and size choice, and MUST take each token by role and reason from [the token guide](design/guide/tokens.md). A new role or pattern MUST add its row and reason there in the same change.

## Spacing and density

- Layouts MUST use a named spacing scale: 0, 4, 8, 12, 16, 24, 32, 48, 64 logical units.
- Independent adjacent controls MUST have at least 8 units of visible separation in both axes; groups MUST have 12, sections 16, major regions 24.
- Panels and cards MUST have at least 12 units of internal padding (16 by default); dialogs SHOULD use 24.
- Page content MUST keep at least 16 logical units of inline gutter; 24 SHOULD be the standard and 32 MAY be used on wider frames, using canonical spacing aliases. Safe-area insets MUST be added without double padding.
- Tight text/icon pairs MAY use 4; only explicitly joined segmented controls or continuous surfaces MAY use zero. Dense toolbars MUST reflow, prioritize or disclose secondary actions rather than eliminate gaps or shrink touch targets.
- Agents MUST verify actual rendered edge distances, including wrapped rows, not only the presence of a gap declaration.
- Persistent action toolbars and contextual command groups MUST occupy no more than two visible rows at any supported size. Agents MUST follow the [adaptive action layout contract](specs/design-interface-patterns.md#adaptive-action-layout) to retain essential actions, move secondary commands into accessible overflow and preserve canonical gaps and targets.

## Typography and hierarchy

- Type MUST use named roles: caption 12/16, label 14/20, body 16/24, heading-small 20/28, heading 24/32, title 32/40, display 40/48 (size/line height).
- Body and control text MUST remain legible at system text scaling; caption MUST NOT substitute for primary controls. Fonts MUST support localized scripts.
- Regular 400, medium 500, semibold 600 and bold 700 MUST form the weight scale. Product fonts and platform accessibility scaling MAY vary.
- Headings, primary actions, supporting text and status MUST remain visually distinct; decorative emphasis MUST NOT compete with the primary task.

## Tokens and surfaces

- Product theme and brand mappings MUST follow the [theme adaptation contract](specs/design-theme-and-branding.md); a palette change MUST preserve semantic roles and every supported state.

- Implementations MUST map the canonical [tokens](design/tokens.json) to native theme resources, CSS variables or equivalent typed constants. Component styles MUST use semantic aliases instead of scattered literal values.
- Color roles MUST cover canvas, surface, raised surface, text, muted text, border, accent/on-accent, focus, success, warning and danger. Each theme MUST verify actual foreground/background combinations; status MUST NOT rely on color alone.
- Radius, elevation, icon size, border, motion and control size MUST use named roles. Product theme palettes MAY override colors while preserving semantics and contrast. A theme MAY also map the button, card, dialog and field radius to another named radius role, per the [theme contract](specs/design-theme-and-branding.md#corner-radius), and MAY show its button labels in capitals, per [label case](specs/design-theme-and-branding.md#label-case).
- Light/dark and forced-color modes MUST respect the supported platform; reduced-motion preferences MUST disable nonessential motion.

## Interaction and responsive layout

- Touch controls MUST target at least 44 by 44 logical units (48 on Android where applicable); keyboard focus MUST be visible and unobscured. Applicable web interfaces MUST meet WCAG 2.2 AA.
- Default, hover, pressed, selected, focus, disabled, busy, empty, error and success states MUST be distinguishable when applicable. Icons without labels MUST have accessible names.
- Interfaces MUST reflow according to available container/window size, orientation, safe areas, long translations and large text without clipping essential actions or unintended page-wide horizontal scroll.
- Workspace overlays MUST be dismissible with a discoverable control; secondary panels MUST NOT permanently cover the primary content. Dialogs MUST manage focus and return it to a sensible target.
- Modal dialogs MUST be reserved for genuinely blocking decisions or focused tasks, not routine actions that need the underlying workspace.

## Mobile editors and games

- The main canvas, preview or game board MUST remain the primary interaction area. Adding an item, selecting a tool, editing properties or viewing goals MUST NOT normally replace it with a fullscreen modal.
- Parts and tools MUST use a compact dock, anchored popover or bounded bottom sheet with explicit close/collapse; selecting a part MUST return directly to placement on the canvas. Inspectors MUST allow quick in-context edits.
- Mission/goals/help overlays MUST collapse to a small discoverable header or chip; expanded content MUST scroll within a bounded height with the collapse control reachable. Panel state MUST NOT reset unrelated selections or progress.
- On normal portrait phones an open routine sheet SHOULD occupy no more than 40% of available workspace height; at least half of the workspace MUST remain usable where practical. Expanded views MAY be explicitly requested for complex browsing.
- Agents MUST test the full add/select/place/edit/run loop on narrow portrait and landscape screens, including dismissal, touch gestures, and no accidental canvas input behind controls.

## Changing the system

- A change to these rules, `design/tokens.json`, a generator or a component contract MUST update [the overview](docs/design-system.md), both guides under `design/guide/` and the public page `src/pages/docs/design-system.md` of `workbench-soft.github.io` in the same change set. The site update MUST ship as its own PR, merged in the same session and linked from the design PR.
- A design change without those updates MUST count as incomplete, the same as a failing check.

## Delivery gate

- Each UI PR MUST identify affected token roles and demonstrate spacing, accessibility, and responsive acceptance for the changed area; automated geometry checks SHOULD guard critical independent controls.
- Agents MUST follow [the rollout specification](specs/design-foundation-rollout.md); existing UI MUST migrate in bounded slices without breaking functionality or flattening product identity.
- Agents MUST NOT claim compliance from source inspection alone when visual or runtime verification is still outstanding.
