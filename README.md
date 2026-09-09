# Mannequin Poser

A creative 3D figure studio for shaping poses, composing cameras, and exploring related visual references.

## Status

This repository contains a functional local-first MVP slice. The current UI includes an articulated procedural mannequin, visible pose presets, accessible joint controls, undo/redo, local project saving, PNG export, private in-tab image import, attributed Openverse search, and reference pinning. Image results currently use pose-derived keywords; landmark-based similarity matching and cloud accounts remain future work.

See [PRODUCT_CONCEPT.md](PRODUCT_CONCEPT.md) for the product vision and [docs/IMAGE_SOURCING.md](docs/IMAGE_SOURCING.md) for the researched image-provider strategy.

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

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run format` | Verify formatting |
| `npm run lint` | Run static lint rules |
| `npm run typecheck` | Run strict TypeScript checks |
| `npm test` | Run the test suite once |
| `npm run build` | Build the production bundle |
| `npm run check` | Run every local quality gate |

## Project structure

```text
src/
  app/                       Application entry and integration tests
  features/inspiration/      Reference types, Openverse provider, and cards
  features/studio/           Studio UI, pose model, scene, and local services
  styles/                    Shared visual tokens and global styles
  test/                      Test environment setup
.github/                     CI, dependency updates, and collaboration templates
docs/                        Architecture and GitHub setup guidance
tasks/                       Local planning and review notes
```

The application is organized by product feature. Add code to the nearest feature first; move it into a shared area only after more than one feature genuinely uses it.

## Product invariants

- Saved poses carry an explicit schema version.
- Image source, creator, license, and usage restrictions stay attached to every reference.
- User-uploaded references are private by default.
- Accessibility includes keyboard and non-drag alternatives, not only visual contrast.
- Unimplemented prototype controls must be labeled or disabled rather than presented as working.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Report vulnerabilities through the private process in [SECURITY.md](SECURITY.md), not a public issue.

## License

No open-source license has been selected. All rights are reserved until the repository owner chooses and adds a license.
