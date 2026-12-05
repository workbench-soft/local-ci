# Accessibility checks release

`workbench-soft-accessibility-checks-0.1.6.tgz` is the unchanged development
package from [Workspace 0.1.6](https://github.com/workbench-soft/workspace/releases/tag/accessibility-checks-v0.1.6).

- Source commit: `4997aafd44c41e5bc80b8bb9ab97cfa11e5433e8`.
- Package tree: `4a0b4e6336b3dc9a43dcdbf02c932e0149a7cd97`.
- SHA-256: `a0f8c4d82ec37bc96be985d9ddddf2b2a0a116f377359c100440ad6a5e4b458d`.
- Size: 347,262 bytes.

The adjacent digest and release manifest record the archive checksum and every
packed file's source Git blob, content digests and mode. Workspace
[main Checks](https://github.com/workbench-soft/workspace/actions/runs/47323856616)
and [Release](https://github.com/workbench-soft/workspace/actions/runs/47324433159)
passed. The archive was independently compared with the release asset digest and
all 61 packed files were verified against that merged source before vendoring.
The only package metadata normalization is pnpm removing `packageManager`.

The archive is a development dependency, pinned in the package lock. Updates
require a new immutable release, its proof files and a frozen installation.

The application still supplies unmodified axe through its normal AxeBuilder
integration; this archive does not implicitly opt the dashboard into the optional
scanner source.
