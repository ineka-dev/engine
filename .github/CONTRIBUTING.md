# How to contribute

Issues and pull requests are welcome. For a big change, open an issue first, so that we agree on it before you write the code.

If you look for something to do, these labels are a good start: [help wanted](https://github.com/ineka-dev/engine/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22) and [good first issue](https://github.com/ineka-dev/engine/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

## Set up the project

You need the LTS version of [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io). Fork the repository, clone your fork, then:

```bash
pnpm install
pnpm build
```

Create a branch from `main`, with a name such as `feature/raycast-filter` or `fix/key-names`.

## See your change

| Command | What it opens |
| --- | --- |
| `pnpm example:dev` | The example game. It follows your changes in the packages |
| `pnpm docs:dev` | This documentation |
| `pnpm snapshot ../my-game engine pixi` | Puts the packages in a game of your own. The next time, leave out their names |

## Before you open a pull request

```bash
pnpm build
pnpm lint
pnpm typecheck
pnpm test
```

- Run `pnpm changeset` if people who use the packages will notice the change. Your text goes in the changelog, so write it for them. Do not change the versions or the changelogs yourself.
- Update the guide in `apps/docs/guide`. A new page also goes in `apps/docs/.vitepress/nav.ts`. The API reference comes from the comments in the code.
- Commit `pnpm-lock.yaml` when you add or update a dependency.
- Write commit messages as [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): `fix(collision): …`.
- The components in `packages/editor/src/components/ui` and `apps/docs/.vitepress/theme/ui` come from [fndn/ui](https://github.com/ColinEspinas/fndn-ui). Update them with its command line, and do not edit them by hand.

Not finished, or not sure? Open a draft pull request and ask your question in it.

## Release

For the maintainers. A push to `main` starts [`release.yml`](./workflows/release.yml), which tests the packages, then does one of two things:

- **There are changesets.** It opens or updates the pull request "Version Packages", with the new versions and the changelogs. Nothing goes to npm.
- **There are none**, because you merged this pull request. It publishes the new versions to npm, then adds the tags and the releases on GitHub.

GitHub has no npm token. npm [trusts this workflow](https://docs.npmjs.com/trusted-publishers), so do not rename the file. A new package needs this permission once, from your computer:

```bash
npm login
pnpm release:setup --dry-run
pnpm release:setup
```

Merge "Version Packages" in the 2 days that follow, or npm forgets the permission.

A package starts at 0.1.0: set `"version": "0.0.0"` and write a `minor` changeset. A minor version of the engine changes nothing for the other packages, and a major one gives them a patch. If one of them needs the newer engine, write a changeset for it too.
