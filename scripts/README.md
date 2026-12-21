# scripts/

Node scripts for the 2.0 package. Each one runs through an npm script in `package.json`, from the repo root.

| Folder | What lives there | npm scripts |
|---|---|---|
| `build/` | Builds the package into `dist/` | `build` |
| `checks/` | CI gates: each exits 1 when its criterion fails | `check:package` (AC-38), `size` (decision 0012) |
| `lib/` | Modules shared by scripts in more than one folder; never run directly | none |

Rules:

- A script that another script uses lives nested beside its user: in the same folder when one folder uses it, in `lib/` when two or more do.
- A new kind of script gets its own folder (for example `release/` in M6), not a file at the top level.
- A test sits beside the script it tests, as `<name>.test.ts`. Helpers only tests use go in that folder's `support.ts`.
