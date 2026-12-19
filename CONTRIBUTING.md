# Contributing

Thank you for helping. Bug reports, ideas, translations and code are all welcome.

For anything larger than a small fix, please open an issue first so we can agree on the direction
before you spend time on it.

## Setup

You need Windows with WebView2 (included in Windows 11), Node.js 22 or newer, and
[Rust](https://rustup.rs).

```sh
npm ci
npm run dev
```

## Never test on real books

The app normally reads and writes `Documents/VRIGO`. Point it at a throwaway folder while you work
(debug builds only):

```powershell
$env:VRIGO_DATA_DIR = "$env:TEMP\vrigo-dev"
npm run dev
```

## Before opening a pull request

```sh
npm run typecheck
npm test
```

`npm test` runs the interface tests and the Rust tests.

## Things to keep in mind

- **Eight languages.** Every piece of interface text goes into Turkish and English
  (`src/renderer/src/i18n/locales/ui.tr.ts`, `ui.en.ts`) and into `locales/core/` for German,
  Spanish, French, Portuguese, Russian and Arabic. A test fails if one is missing. Arabic is
  right-to-left, so use logical CSS properties (`inline-start`, not `left`).
- **Themes** are listed once, in `src/shared/themes.ts`; their colours live in
  `src/renderer/src/styles/global.css`. A test checks contrast.
- **The writer's files are sacred.** Writes are atomic and destructive actions take a safety copy
  first. Keep it that way.
- **AI is optional.** The app must work completely with it turned off.
- Comments explain why, not what. Match the style of the code around you.

## Where things are

| Path | What is there |
| --- | --- |
| `src-tauri/src` | Rust: files, settings, snapshots, import and export, network, MCP server |
| `src/renderer/src` | React interface |
| `src/shared` | Logic shared across the interface: AI tools, search, themes, templates |
| `tests` | Tests |

## Licence of contributions

Vrigo is licensed under [GPL-3.0-or-later](LICENSE). By sending a pull request you agree that your
contribution is licensed under the same terms, and you confirm that you have the right to give it.

Everyone taking part is expected to follow the [code of conduct](CODE_OF_CONDUCT.md).
