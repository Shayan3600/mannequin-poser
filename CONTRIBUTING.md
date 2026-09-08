# Contributing

Thank you for helping build Mannequin Poser. Keep changes small, testable, and connected to a real creative workflow.

## Setup

1. Install Node.js 24 LTS and npm 11.
2. Run `npm install` from the repository root.
3. Run `npm run dev` and open the printed local URL.
4. Before requesting review, run `npm run check`.

## Workflow

- Open an issue before feature-sized or architectural work. Small fixes can go directly to a pull request.
- Create a short-lived branch such as `feature/pose-history` or `fix/camera-drag`.
- Keep each pull request focused on one outcome.
- Explain the user impact and include screenshots or a short recording for visual changes.
- Add or update tests when behavior changes.
- Prefer squash merging to keep `main` readable.

Commit messages should be short and specific, such as `Add camera preset controls`. A formal commit-message convention is not required.

## Quality expectations

- Keep TypeScript strict; do not hide errors with broad casts.
- Verify relevant mouse, pen, touch, keyboard, and assistive-technology paths.
- Preserve visible focus states and semantic labels.
- Call out changes to saved-pose schemas, privacy behavior, image provenance, performance, or accessibility.
- Do not commit secrets, private user references, production data, or generated build output.

## Creative assets

Do not add mannequins, models, textures, photographs, illustrations, datasets, or fonts without recording their creator, source, license, and permitted use. Get maintainer approval before adding large binary assets. Real user uploads never belong in fixtures.

## Pull requests

A pull request is ready for review when it has a clear purpose, relevant tests, successful local checks, and an honest description of remaining limitations. Reviewers should evaluate both implementation quality and whether the change preserves the product invariants in the README.
