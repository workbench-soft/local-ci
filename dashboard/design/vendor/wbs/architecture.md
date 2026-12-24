# One Workbench Soft design system

This architecture MUST govern [the rollout specification](../specs/design-foundation-rollout.md). [DESIGN.md](../DESIGN.md) and [tokens.json](tokens.json) MUST remain the single normative rule and token sources until an atomic, documented format migration replaces the token source.

## Architecture

Product theme and brand adaptation MUST follow the [theme contract](../specs/design-theme-and-branding.md), including complete role maps, rendered contrast and cross-platform verification.

- The system MUST separate primitive values, semantic roles, component roles and product patterns. Product code MUST consume semantic or component roles, not raw palette values or arbitrary dimensions.
- The canonical token source MUST use the [DTCG 2025.10 format](https://www.w3.org/community/reports/design-tokens/CG-FINAL-format-20251028/) with typed values, aliases and explicit theme modes. Compatibility exports MUST be generated; the old untyped editable format MUST NOT return.
- Platform packages MUST be generated deterministically from that source. Each release MUST contain an immutable version, source SHA, schema version, generated artifact checksums and migration notes. Builds MUST work offline after dependency resolution.
- Product themes MAY supply centrally reviewed semantic color and font mappings, and MAY map four component radii to named radius roles, and MAY show button labels in capitals. They MUST NOT change shared spacing, typography roles, control behavior, minimum targets or accessibility constraints. Existing brand identity MUST remain distinguishable.
- Product-specific drawing, media, chart data and simulation geometry MAY use domain values outside UI tokens. UI chrome around those domains MUST follow the shared system.

## Distribution across every stack

Each platform adapter MUST resolve aliases and theme modes from the same version. A new technology MUST get an adapter before new UI is delivered.

| Platform                                                | Required generated contract and shared components                                                            |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| React, Preact, Astro, Next.js, plain web, extensions    | CSS variables and typed exports; semantic utility aliases where used; shared accessible web primitives       |
| Expo, React Native, React Native Web                    | Typed theme and style resources; native-accessible shared primitives with web parity                         |
| Android, Jetpack Compose and legacy XML                 | Kotlin theme values, typography in sp, dimensions in dp, day/night XML resources where needed                |
| iOS, SwiftUI and UIKit                                  | Swift theme resources, scalable typography, asset catalog colors where needed                                |
| Tauri, Electron and desktop webviews                    | Web adapter with native window, keyboard and system-theme behavior                                           |
| Native desktop, Qt, Python GUIs and any remaining stack | Generated typed or resource adapter with equivalent roles and interaction contracts                          |
| webOS and TV                                            | Web adapter plus remote focus, viewing-distance typography and spatial navigation patterns                   |
| Games, canvas and WebGL                                 | Appropriate platform adapter for all interactive UI, overlays, menus and HUD; separate simulation/art values |

### Families served by another adapter

Desktop, TV and games get no component source of their own. The catalog names the adapter that serves each one in `servedBy`. The status stays `planned` and `openEvidence` lists what is untested, because a passing web or Android check doesn't cover a remote, a native window or a canvas.

| Catalog family | Adapter                                 | Why                                                                                                              |
| -------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `desktop`      | `web`                                   | Tauri and Electron apps draw their UI in a webview. A native toolkit such as Qt needs its own adapter and record |
| `tv`           | `web` on webOS, `android` on Android TV | Each app already runs that stack. Both MUST add remote focus and viewing distance checks                         |
| `game`         | `web` for menus, overlays and the HUD   | The canvas keeps its own drawing and simulation values                                                           |

A family moves to `implemented` once its own focus and input tests exist and the record links them.

## Components and patterns

Shared asset admission, versioning, deprecation and retirement MUST follow the [design governance contract](../specs/design-governance-lifecycle.md).

The component and pattern catalog MUST follow the [catalog schema and generation contract](../specs/design-catalog-schema.md). Metadata is canonical in `design/catalog/`; generated indexes MUST travel with the immutable token snapshot.

The normative visual and composition contract lives in [visual-language](../specs/design-visual-language.md); type roles and density profiles live in [typography-and-density](../specs/design-typography-density.md); motion timing and feedback live in [motion-and-feedback](../specs/design-motion-and-feedback.md); responsive containers and grid behavior live in [responsive-layout](../specs/design-responsive-layout.md); UI responsiveness and resource budgets live in [runtime-performance](../specs/design-runtime-performance.md); reusable screen-level composition lives in [interface-patterns](../specs/design-interface-patterns.md). These contracts MUST remain above product-specific composition and below the shared token/component contracts.

- Each shared component MUST define purpose, anatomy, named variants, states, keyboard/touch/remote behavior, accessibility, token dependencies and usage guidance. State combinations MUST follow the [component state model](../specs/design-component-state-model.md). Agents MUST choose an existing component and variant before inventing a local equivalent.
- Platform implementations MUST share the behavioral contract, not necessarily source code. Native controls SHOULD supply platform accessibility where suitable; web primitives SHOULD build on proven accessible primitives rather than duplicate focus, ARIA and keyboard handling.
- Each component MUST keep machine-readable metadata and examples alongside its implementation. A generated searchable component catalog MUST expose available components, variants, examples, token roles and platform support; CI MUST fail on missing or stale metadata.
- Product patterns MUST compose primitives (forms, toolbars, panels, dialogs, empty states, navigation, lists, media controls and editor overlays). A catalog MUST distinguish shared patterns from domain-specific features.
- A new component or variant MUST be added centrally when reusable, with interaction tests, accessibility tests, visual examples and migration guidance. App code MUST NOT override shared geometry or state colors ad hoc.

## Agent enforcement

- Every Claude, GPT, Codex, Copilot, Cursor, Gemini, Kimi, OpenCode and other agent MUST load the canonical rules before planning, editing, generating, reviewing or approving UI. This applies to manual sessions, scheduled workers, subagents, prototypes, bug fixes, tests and refactors.
- Each repository MUST expose a managed `AGENTS.md` entry pointing to the exact canonical source, with client-specific imports or instruction files for supported clients. Local and cloud setup MUST use the same policy; a stale or missing source MUST block new UI changes until resolved. The repo MUST include a versioned, integrity-checked read-only rule snapshot for clients without private source access; it MUST NOT become another editable source.
- Before work the agent MUST identify its stack, canonical revision, affected components, variants and token roles. It MUST consult the component catalog and relevant contracts; before merge it MUST provide evidence for the changed states and layouts.
- The agent MUST NOT create another editable design system, silently fork tokens, weaken checks, bypass a shared primitive with raw styling or treat legacy code as permission to introduce another violation.
- A centrally approved exception MUST name the scope, reason, owner, expiry or removal condition and evidence. Accessibility and minimum control gaps MUST NOT be waived. A repo-local rule MUST NOT weaken the canonical policy.

### Client entry points

Each repository MUST keep its managed pointers synchronized from the canonical policy and preserve unrelated project instructions. The supported clients MUST load these entry points or a verified equivalent:

| Client                                         | Entry point                                                                      |
| ---------------------------------------------- | -------------------------------------------------------------------------------- |
| Codex, OpenCode, Kimi and AGENTS-aware clients | `AGENTS.md` and installed global rules                                           |
| Claude Code                                    | `CLAUDE.md` importing the managed `AGENTS.md`                                    |
| GitHub Copilot                                 | `.github/copilot-instructions.md` and applicable `AGENTS.md`                     |
| Cursor                                         | An always-applied repository rule in `.cursor/rules/`                            |
| Gemini CLI                                     | `GEMINI.md`                                                                      |
| ChatGPT, Claude chat and other cloud sessions  | Authorized project instructions or role preflight loading the canonical revision |

- The agent MUST record verified client adoption, not assume an install or file edit reaches active conversations. New clients MUST receive an equivalent entry point before UI work.
- The consumer CI gate MUST enforce the same contract even if a person or agent ignores these pointers.

## Delivery and ratchet

Every visual review MUST follow the [design review protocol](../specs/design-review-protocol.md), including exact-revision evidence and the severity rubric.

- A shared design validation entry point MUST check source schema, alias resolution, semantic coverage, contrast, deterministic generation and version drift. Every applicable repo MUST run a stack-aware check in its existing main CI and publication gate.
- Consumer checks MUST reject new raw UI values, noncanonical token sources, handwritten generated resources, unknown semantic roles, unauthorized overrides and missing component metadata. Existing debt MUST have a reviewed baseline that can only shrink; the baseline MUST NOT hide a new violation.
- Codemods MUST first migrate provably equivalent values; risky changes MUST get scoped PRs and before/after evidence. Tests MUST measure rendered control geometry and supported interaction states, not only scan styles.
- Versioned artifacts MUST propagate through bounded consumer update PRs, deduplicated by target revision; compatibility and rollback MUST be verified. The existing main-first CI, AutoHeal and release protections MUST remain intact.
- Adoption MUST be tracked per repo, platform and surface. New repos MUST enter the compliant path on their first UI change. Runtime and real-device evidence MUST remain distinct from static compliance and generated package success.

## Architecture references

These previous-project write-ups MUST inform the Workbench Soft implementation through independently authored patterns, without copying proprietary assets, source code or product-specific branding.

- [Shift UI](https://github.com/workbench-soft/project-architecture/tree/main/shift-ui) MUST inform the primitive/pattern split, component variants and agent discovery workflow.
- [Token pipeline](https://github.com/workbench-soft/project-architecture/tree/main/figma-to-tailwind) MUST inform deterministic multi-platform artifacts, alias resolution and version propagation.
- [Docs engine](https://github.com/workbench-soft/project-architecture/tree/main/docs-engine) MUST inform co-located component contracts and generated documentation drift checks.
- [Accessibility tooling](https://github.com/workbench-soft/project-architecture/tree/main/a11y-checks) and [token fallbacks](https://github.com/workbench-soft/project-architecture/tree/main/token-fallbacks) MUST inform incremental codemods, baseline ratchets and regression prevention.
- [Prototyping kit](https://github.com/workbench-soft/project-architecture/tree/main/prototype-kit) and [UI settings](https://github.com/workbench-soft/project-architecture/tree/main/theme-settings) MUST inform agent preflight, visual proof and theme propagation. A Figma integration MAY follow if it provides value; it MUST NOT block a code-first release.
