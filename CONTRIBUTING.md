# Contributing

Thanks for looking. Bug reports and pull requests are welcome.

## Before you start

- Read [`AGENTS.md`](AGENTS.md) for the repo layout and conventions (it is written for coding agents
  but is the accurate list for people too), and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
  Build: `cmake --preset emscripten && cmake --build build/emscripten`, with the Emscripten version
  pinned in `.emscripten-version`.
- If you want to use the SDK in a game rather than change it, start with
  [`docs/INTEGRATION.md`](docs/INTEGRATION.md) and [`docs/SDK_REFERENCE.md`](docs/SDK_REFERENCE.md).
- **Write it yourself.** The ported parts are credited in
  [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md). For new code, re-derive from behaviour and public API
  specs. Do not paste code from EA's release, GeneralsX, other browser ports, DXVK or Wine; the
  provenance rules are in [`docs/LICENSING.md`](docs/LICENSING.md).

## Checks

- `bash scripts/ci.sh` runs the mechanical guardrails (SPDX headers, authorship, vendored binaries),
  the toolchain pin and every headless test suite. It is what the GitHub workflow runs; it should
  print `ALL GREEN`. Run it before opening a PR.
- Every feature ships a headless smoke in `runtime/test/` that asserts an exact pixel or sentinel.
  Anything you do not implement must log loudly, fall back and be counted, never render silently wrong.

## Commits and pull requests

- Use conventional prefixes, as in `git log`: `feat:`, `fix:`, `docs:`, `test:`, `build:`, `ci:`,
  `chore:`. One logical change per commit, with a message that says why.
- Update the matching docs (`docs/CONFORMANCE.md` is generated: `node scripts/conformance.mjs`).

## Licence

This project is GPL-3.0-or-later. By submitting a contribution you agree that it is licensed under
the same terms ([`LICENSE`](LICENSE)). New source files carry
`SPDX-License-Identifier: GPL-3.0-or-later` (`scripts/check.sh` enforces it). A game linked against
dx8wasm must be GPL-compatible, see [`docs/LICENSING.md`](docs/LICENSING.md).

## Security

Report vulnerabilities privately through GitHub private vulnerability reporting (the Security tab of
this repository, then Report a vulnerability), not in a public issue.
