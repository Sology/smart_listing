# Contributing to smart_listing

Thank you for helping. Two things are required before a pull request can be merged: a sign-off on every commit (DCO) and a signed Contributor License Agreement (CLA). Both are checked automatically on every pull request.

## 1. Sign off every commit (DCO)

By signing off a commit you confirm the [Developer Certificate of Origin](DCO): that you wrote the change or have the right to submit it under the project's license.

Add the sign-off with `-s`:

```sh
git commit -s -m "Add frame adapter"
```

This appends a line to the commit message:

```
Signed-off-by: Jane Doe <jane@example.com>
```

The name and email must match the commit author. To fix the commits in an open pull request:

```sh
git rebase --signoff origin/master
git push --force-with-lease
```

## 2. Sign the CLA once

The [Contributor License Agreement](CLA.md) grants the maintainer a license to your contributions, including the right to distribute them under other license terms. You keep the copyright.

On your first pull request a bot posts a comment with the exact sentence to sign. Reply with that sentence on the pull request. You sign once; it covers all your future contributions.

## 3. Pull requests

- One pull request per change. Link the issue it addresses.
- Tests pass and new behaviour has tests.
- A change to the documented behaviour or the server contract updates the documentation in the same pull request.

## License

smart_listing is released under the [MIT License](LICENSE). Your contributions are distributed under the same license, and under the terms of the CLA.
