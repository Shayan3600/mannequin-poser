# GitHub Repository Setup

The private repository is hosted at [Shayan3600/mannequin-poser](https://github.com/Shayan3600/mannequin-poser), with `main` as its default branch.

## 1. Local setup

Clone the repository, install the pinned Node version, and install dependencies from the lockfile:

```bash
git clone https://github.com/Shayan3600/mannequin-poser.git
cd mannequin-poser
npm ci
npm run check
```

## 2. Finish repository settings

- Choose a license only after deciding whether the code will be private, source-available, or open source.
- Add a repository description and appropriate topics after the first push.

## 3. Configure the `main` ruleset

After CI passes once, create a GitHub ruleset for the default branch:

- Require pull requests before merging.
- Require the `CI / Quality gate` status check.
- Require resolved review conversations.
- Block force pushes and branch deletion.
- For a solo repository, start with zero required approvals to avoid deadlock.
- Require one approval once a second regular reviewer exists.
- Require code-owner review only after genuine owners are configured.

Enable squash merging and automatic deletion of merged branches. Keep bypass permissions limited to maintainers.

## 4. Security and dependency settings

- Set default Actions workflow permissions to read-only.
- Enable Dependency Graph, Dependabot alerts, and Dependabot security updates.
- Enable secret scanning and push protection when available for the repository plan.
- Consider CodeQL default setup for JavaScript/TypeScript after the remote exists.
- Enable private vulnerability reporting and verify the security-report link.

Do not add secrets to ordinary pull-request CI. Never use `pull_request_target` to execute contributor code.

## 5. Team workflow

Use short-lived branches and focused pull requests. Run `npm run check` before pushing. When visual behavior changes, attach a screenshot or recording and note which input methods were tested.

The repository intentionally omits GitHub Projects, Discussions, release automation, deployment, and a separate backend until the team has a concrete need for them.
