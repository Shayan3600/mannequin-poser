# Architecture

## Current boundary

The repository is a web-first interaction prototype. It deliberately has no backend, router, authentication provider, global state library, or remote image integration. Those choices should follow validated user flows rather than precede them.

## Frontend layers

```text
App
└── Studio feature
    ├── Workspace components
    ├── 3D scene
    └── Feature-local data and state
```

React owns application UI and feature state. React Three Fiber owns the rendered 3D scene. Feature components communicate through typed props; a dedicated pose command/state layer should be introduced when real joint editing and undo/redo begin.

## Next technical seams

### Pose document

Define a versioned pose document before persistence. It should contain the mannequin and schema versions, root transform, local joint rotations, optional inverse-kinematics targets, proportions, camera, lighting, and background.

### Command history

Express pose edits as reversible commands. This keeps undo/redo, autosave, and later collaboration behavior predictable.

### Inspiration catalog

Keep image retrieval behind a typed service boundary. Every result must retain creator, source, license, usage restrictions, safety status, and analysis-model version. Prototype cards must never be confused with licensed real content.

### Persistence

Start with local persistence after the pose schema is stable enough to migrate. Introduce accounts and cloud sync only when cross-device project continuity is a validated need.

## Dependency rules

- Prefer browser and React capabilities before adding a package.
- Keep 3D code inside the scene boundary.
- Do not place API keys in `VITE_*` variables; all client-side variables are public.
- Review lockfile changes and dependency lifecycle scripts.
- Add large or licensed assets only with provenance and repository-size review.
