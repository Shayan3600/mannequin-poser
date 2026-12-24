# Mannequin Poser

A creative 3D figure studio for shaping poses, composing cameras, and exploring related visual references.

## Status

This repository contains an early interaction prototype and the product foundation. The current UI includes an accessible studio shell, a lightweight procedural 3D mannequin that can be orbited, pose-preset selection, and illustrative inspiration cards. Pose manipulation, image search, saving, and export are not implemented yet.

See [PRODUCT_CONCEPT.md](PRODUCT_CONCEPT.md) for the product vision and phased roadmap.

## Prerequisites

- Node.js 24 LTS
- npm 11
- A browser with WebGL support

The repository includes `.nvmrc` and `.node-version` files for compatible version managers.

## Quick start

```bash
npm install
npm run dev
```

Vite will print the local development URL. Use `Ctrl+C` to stop the server.

## Commands

| Command             | Purpose                            |
| ------------------- | ---------------------------------- |
| `npm run dev`       | Start the local development server |
| `npm run format`    | Verify formatting                  |
| `npm run lint`      | Run static lint rules              |
| `npm run typecheck` | Run strict TypeScript checks       |
| `npm test`          | Run the test suite once            |
| `npm run build`     | Build the production bundle        |
| `npm run check`     | Run every local quality gate       |

## Project structure

```text
src/
  app/                       Application entry and integration tests
  features/studio/           Studio UI, prototype scene, and feature data
  styles/                    Shared visual tokens and global styles
  test/                      Test environment setup
.github/                     CI, dependency updates, and collaboration templates
docs/                        Architecture and GitHub setup guidance
tasks/                       Local planning and review notes
```

The application is organized by product feature. Add code to the nearest feature first; move it into a shared area only after more than one feature genuinely uses it.

## Product invariants

- Saved poses will carry an explicit schema version.
- Image source, creator, license, and usage restrictions stay attached to every reference.
- User-uploaded references are private by default.
- Accessibility includes keyboard and non-drag alternatives, not only visual contrast.
- Unimplemented prototype controls must be labeled or disabled rather than presented as working.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Report vulnerabilities through the private process in [SECURITY.md](SECURITY.md), not a public issue.

## License

No open-source license has been selected. All rights are reserved until the repository owner chooses and adds a license.
