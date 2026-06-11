# Atomic Bomb for VS Code

Generate Atomic Bomb artifacts without leaving VS Code.

## Requirements

Install `atomic-bomb` in the project:

```shell
npm install --save-dev atomic-bomb
```

The extension first uses `node_modules/.bin/atomic-bomb`. If no local binary
exists, it uses `atomic-bomb` from `PATH`. You can override this with
`atomicBomb.executablePath`.

On first activation for a workspace and extension version, the extension:

1. Checks for the project-local Atomic Bomb executable.
2. Offers to install it with npm or Yarn when it is missing.
3. Checks for `.atomic-bomb`.
4. Opens the interactive platform configuration when requested.

The extension never installs packages or modifies configuration without
confirmation. Run `Atomic Bomb: Check Setup` to repeat the check manually.

## Commands

- `Atomic Bomb: Check Setup`
- `Atomic Bomb: Create Artifact`
- `Atomic Bomb: Configure Platform`
- `Atomic Bomb: Update Skills`
- `Atomic Bomb: Remove Generated Artifact`
- `Atomic Bomb: Clean Unused Artifacts`
- `Atomic Bomb: Export Structure`
- `Atomic Bomb: Import Structure`

`Create Artifact` supports global artifacts, domain/subdomain scopes, modules,
and modules inside domain scopes. It also exposes the CLI's AI generation and
validation options.

Platform configuration and cleanup run in an integrated terminal because
those CLI flows require interactive confirmation.

## Development

Run:

```shell
npm install
npm run check
npm test
```

Open this directory in VS Code, select `Run Atomic Bomb Extension` in
**Run and Debug**, and press `F5`.
