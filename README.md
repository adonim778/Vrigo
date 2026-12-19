[Türkçe](README.tr.md)

# Vrigo

A desktop writing studio for novelists and storytellers. The manuscript, the planning, the characters
and the finished book live in one place, as ordinary files on your own computer. AI is optional, and
when you want it, you decide how it gets in.

![The writing page: a chapter on a paper sheet, with chapters and scenes on the left](docs/screenshots/en/editor.jpg)

Built with Tauri 2: a Rust core and a React interface. Free and open source under GPL-3.0-or-later.

## Get it

Pick a file on the [releases page](../../releases/latest):

| File | For |
| --- | --- |
| `Vrigo_…_x64-setup.exe` | Most people. Installs for your user account, no administrator rights. |
| `Vrigo_…_x64_en-US.msi` | Managed computers, or installing for all users. |
| `Vrigo_…_x64-portable.zip` | No installation: unzip and run `vrigo.exe`. Needs WebView2 (included in Windows 11). Books and settings are stored in the same places as with the installer. |

With [Scoop](https://scoop.sh) (installs the portable package):

```powershell
scoop bucket add vrigo https://github.com/adonim778/Vrigo
```

```powershell
scoop install vrigo
```

Use either the `.exe` or the `.msi`, not both. You can also [build it yourself](#build-from-source).
 Vrigo is a Windows app, developed and tested on Windows 11; it has
not been tried on Windows 10 yet. The installer is not code-signed, so SmartScreen may warn you the first time.

## Contents

- [Writing](#writing)
- [Planning a story](#planning-a-story)
- [Keeping track](#keeping-track)
- [The library](#the-library)
- [Not losing anything](#not-losing-anything)
- [Making it yours](#making-it-yours)
- [Bring your own AI](#bring-your-own-ai)
- [Your data](#your-data)
- [Build from source](#build-from-source)
- [How it works](#how-it-works)
- [Contributing](#contributing)
- [Licence](#licence)

## Writing

- Start from a blank novel, a three-act outline, a feature screenplay or a TV episode.
- A paper page with chapter openings and book-style paragraphs, or a plain full-width page.
- Chapters and scenes in a tree you can reorder, with word counts and a status for each scene.
- A toolbar that stays on top or floats: drag it anywhere, stand it upright, or fold it away.
- Focus mode, paragraph focus, and an optional typewriter sound.
- Character names are highlighted in the text, with a card on hover.
- Turn a selection into dialogue with one click, and add your own insert shortcuts.
- Facing-pages view, and a screenplay mode.
- Search the whole book. Find and replace leaves Turkish suffixed forms alone unless you pick them.
- Text clean-up for extra blank lines and double spaces.
- A command palette on `Ctrl+K`.

![The floating toolbar standing upright beside the page, with its placement menu open](docs/screenshots/en/toolbar.jpg)

## Planning a story

**Story board.** Every scene as a card under its chapter, with synopsis, characters, place and status.

![Story board with three chapter columns](docs/screenshots/en/board.jpg)

**Characters and relationships.** Detailed character sheets, and a web that shows who is what to whom.

| | |
| --- | --- |
| ![Character sheet](docs/screenshots/en/characters.jpg) | ![Relationship web](docs/screenshots/en/relationships.jpg) |

**Timeline and cards.** Events with exact, approximate or relative dates. Cards for notes, ideas,
to-dos, clues to pay off later, places and world rules.

| | |
| --- | --- |
| ![Timeline](docs/screenshots/en/timeline.jpg) | ![Cards](docs/screenshots/en/cards.jpg) |

There is also a name generator with your own lists, and story dice for when you are stuck.

## Keeping track

- A daily word goal, streaks and a writing calendar.
- Statistics: reading time, sentence length, share of dialogue, repeated words, sentence openers.
- A consistency check that compares eye colour, hair colour and age on a character sheet with the text.
- A map of who appears in which scene.
- Draft markers: write `[[check this]]` or `TODO:` in the text and find them all in one list.

All of this is rule-based and works offline.

![Daily goal, streak, last seven days and writing calendar](docs/screenshots/en/progress.jpg)

## The library

Several bookshelves, series, folders, and covers you can arrange by dragging. Pick a built-in cover
style, upload your own picture, or ask a connected AI to draw one in SVG. A book can be locked with a password
([what that does and does not protect](SECURITY.md)).

![Library with four books](docs/screenshots/en/library.jpg)

## Not losing anything

- Saves as you write, with atomic writes.
- Snapshots of the whole book, with a paragraph-by-paragraph comparison against the current text.
- ZIP backups.
- Import from TXT, Markdown and DOCX.
- Export to PDF, EPUB 3, DOCX and Fountain.

![Comparison between a snapshot and the current text](docs/screenshots/en/history.jpg)

## Making it yours

- Thirty themes, four interface styles (clean, minimal, technical, playful) and five motion packs.
- Panels on both sides that you can resize, move, add and remove.
- Your choice of interface and manuscript fonts.
- Eight interface languages: Turkish, English, German, Spanish, French, Portuguese, Russian and
  Arabic (right to left). Turkish and English get the most use; corrections to the others are welcome.

| | |
| --- | --- |
| ![Typewriter theme](docs/screenshots/en/theme-typewriter.jpg) | ![Night library theme](docs/screenshots/en/theme-library.jpg) |

![The theme picker](docs/screenshots/en/themes.jpg)

## Bring your own AI

On first run Vrigo asks how you want to use AI, and you can change the answer at any time.

- **Not at all.** No AI buttons or panels, and no text leaves your computer.
- **Inside Vrigo.** A side panel that works on your book: rewrite, continue, proofread, summarise,
  build a timeline. It uses a local model through Ollama, or your own key for Gemini, OpenAI,
  Anthropic, OpenRouter or any OpenAI-compatible endpoint.
- **With the AI you already have.** A local [MCP](https://modelcontextprotocol.io) server lets Claude
  Code, Claude Desktop, Codex, Cursor and other MCP clients work inside your library. Changes appear
  live in the window.

![Choosing how to use AI, with one-click setup for MCP clients](docs/screenshots/en/ai-connections.jpg)

The MCP server offers 75 tools: reading, writing, and deleting or restoring. It is off by default,
listens only on your own computer, needs a secret token, asks you before anything is deleted or
rolled back, and cannot open locked books or read your API keys.

Setup is in [docs/mcp.md](docs/mcp.md), and the exact safety boundaries are in
[SECURITY.md](SECURITY.md).

## Your data

Books are stored as readable folders and files in `Documents/VRIGO`. There is no account, no server
of ours and no tracking.

With AI off, your text goes nowhere. With it on, the relevant part goes to the provider you chose,
under that provider's terms. API keys are kept only in the local settings file.

## Build from source

You need Windows with WebView2 (included in Windows 11), [Node.js](https://nodejs.org) 22 or newer
and [Rust](https://rustup.rs).

```sh
npm ci
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript check |
| `npm test` | Interface tests and Rust tests |
| `npm run build` | Windows installer in `src-tauri/target/release/bundle/` |

## How it works

```mermaid
flowchart LR
  UI["React interface<br/>TipTap editor, zustand stores"]
  Core["Rust core (Tauri 2)<br/>files, snapshots, import and export"]
  Disk[("Documents/VRIGO")]
  MCP["Local MCP server<br/>127.0.0.1 and a token"]
  Client["Claude, Codex, Cursor"]
  AI["Ollama or a cloud AI<br/>(optional)"]

  UI <--> Core
  Core <--> Disk
  Client <--> MCP
  MCP <--> UI
  Core <--> AI
```

- The in-app assistant and the MCP server share one set of tool definitions, so both behave the same.
- An AI connection edits through the same stores and editor as the writer, so changes show up live
  and are saved the same way.
- Destructive actions ask first, and a snapshot is taken before an AI replaces a scene.

| Folder | What is there |
| --- | --- |
| `src-tauri/src` | Rust: files, settings, backups, import and export, network, MCP |
| `src/renderer/src` | React interface |
| `src/shared` | Shared logic: AI tools, search, themes, templates |
| `tests` | Tests |

## Ideas for later

These are not built yet.

- **Ink map:** see on the page which sentences you wrote and which an AI wrote.
- **Forks:** keep different versions of a scene or an ending side by side.
- **Character voice:** read all of one character's lines on a single page.

## Contributing

Bug reports, ideas, translations and pull requests are welcome. Start with
[CONTRIBUTING.md](CONTRIBUTING.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Licence

Copyright © 2026 Adnan Efe Yavuz.

Vrigo is free software under the [GNU General Public License, version 3 or later](LICENSE). You may
use, study, change and share it. If you distribute a changed version, you must publish its source
under the same licence.

The licence covers the code. It does not grant rights to the name Vrigo or its logo (GPLv3,
section 7(e)), so please give a modified version its own name and logo.

Bundled fonts are under the SIL Open Font License, and other dependencies under their own licences.
The books and people in the screenshots are invented.
