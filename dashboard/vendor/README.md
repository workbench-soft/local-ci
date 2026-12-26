# Accessibility checks release

`workbench-soft-accessibility-checks-0.2.16.tgz` is the unchanged development
package from [Workspace 0.2.16](https://github.com/workbench-soft/workspace/releases/tag/accessibility-checks-v0.2.16).

- Source commit: `5830526e741e4919652785df9d15baed7d497236`.
- Package tree: `36f806e83392cbea27de10400e63350ea21a57bf`.
- SHA-256: `5fc5e877b35de5506653b4d66ae73e8e1c9f2458d8aa8a93e49a2cfa163e2aa8`.
- Size: 393,197 bytes.

The adjacent digest and release manifest record the archive checksum and every
packed file's source Git blob, content digests and mode. The archive matched its
release digest before vendoring.

The archive is a development dependency, pinned in the package lock. Updates
require a new immutable release, its proof files and a frozen installation.

The application still supplies unmodified axe through its normal AxeBuilder
integration; this archive does not implicitly opt the dashboard into the optional
scanner source.

## Web controls release

`workbench-soft-web-ui-0.22.0.tgz` is the unchanged archive from
[Workspace web-ui v0.22.0](https://github.com/workbench-soft/workspace/releases/tag/web-ui-v0.22.0).
The dashboard imports its `Button` and stylesheet.

- Source commit: `059f2203c3eb73299a9cadd70fe5e53a95524461`.
- Package tree: `bc8dd742c3dce7b2af82b48988231975fb29ecd5`.
- SHA-256: `cc8f2e9a386fcac785777cb4ffdc540caa8dff6ef8d44476b0c86030efb70cc3`.
- Size: 50,682 bytes.
