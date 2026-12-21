<p align="center">
  <img src="public/cfgkit.svg" width="68" height="68" alt="">
</p>

<h1 align="center">CS2-CfgKit</h1>

<p align="center"><strong>A local-first configuration workbench for Counter-Strike 2</strong></p>

<p align="center">Import a config, tune your settings and key bindings visually, then preview and export a CFG.</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

![CfgKit crosshair editor with a live crosshair preview and CFG source dock](docs/images/workbench-en.png)

## Features

| Area                       | What you can do                                                                                                                                                                  |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Import and edit**        | Open `.vcfg` and `.cfg` files or start with local presets. Find settings, commands and bindings with `Ctrl K` or `⌘ K`.                                                          |
| **Visual workbench**       | Edit settings across 12 categories. Preview your crosshair, radar and viewmodel, and calculate eDPI from mouse sensitivity.                                                      |
| **Physical key bindings**  | Edit by action or use the visual keyboard. Record keyboard, mouse and wheel inputs, resolve binding conflicts, and undo or redo changes.                                         |
| **CFG preview and export** | Inspect the generated source as you edit. Choose a complete, core or custom export, then copy or download the CFG. The conversion report lists unsupported or ambiguous records. |

<table>
  <tr>
    <td width="50%"><a href="docs/images/keyboard-en.png"><img src="docs/images/keyboard-en.png" width="380" alt="Physical keyboard and mouse binding editor with Mouse 4 selected"></a></td>
    <td width="50%"><a href="docs/images/export-en.png"><img src="docs/images/export-en.png" width="380" alt="Export configuration with scope, binding policy, filename and download controls"></a></td>
  </tr>
  <tr>
    <td align="center"><strong>Keyboard and mouse bindings</strong></td>
    <td align="center"><strong>CFG export</strong></td>
  </tr>
</table>

## Quick start

Use Node.js 24 LTS and pnpm 10.23.0.

```sh
pnpm install
pnpm dev
```

Open the address printed by Vite. Select **Start editing** or drop a configuration file into the import area. When your config is ready, open **Export CFG** to review the output and download it. The in-app guide explains where to put the file and how to load it in CS2.

Under **Advanced → Custom commands**, choose **Add command** to enter a command or define an alias. The multiline editor shares local suggestions with the binding editor. Press `Tab` to complete a name or use the arrow keys and `Enter` to select a suggestion. Without an explicit selection, `Enter` inserts a new line. Use `F1` for details, `Esc` to dismiss suggestions and `Ctrl + Space` to reopen them.

Enabled commands and bindings follow the selected export scope. Names missing from the catalog and flags such as `cheat` do not prevent export. Check the preview before running a CFG in the game.

## Data and privacy

Files are processed in your browser, and autosaved drafts are stored in IndexedDB. The static build uses CS2OpenDev-Docs as its only console catalog, pinned to Windows Steam Build **27045800**. Local category JSON files define editor presets and input mappings. [Configuration sources](docs/CONFIG-SOURCES.md) · [Conversion rules](docs/CONVERSION-RULES.md)

## Development

```sh
pnpm data:verify
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Install Chromium once to run the browser tests.

```sh
pnpm exec playwright install chromium
pnpm test:e2e
```

Serve the generated `dist/` directory with a static HTTP server. For GitHub Pages, select **GitHub Actions** as the Pages source and run the publish workflow from `main`. The workflow sets `VITE_GITHUB_URL` to display the repository shortcut. [Pages workflow](.github/workflows/pages.yml)

Run `pnpm data:check-upstream` to generate a review report for upstream catalog changes.

## Documentation

- [Product scope and workflows](docs/SIMPLIFICATION-AND-POLISH.md)
- [Application architecture](docs/ARCHITECTURE.md)
- [Editing category parameters and bindings in JSON (Chinese)](docs/PARAMETER-CONFIG.md)
- [Configuration sources and update process](docs/CONFIG-SOURCES.md)
- [Conversion rules](docs/CONVERSION-RULES.md) and [key binding design](docs/KEYBIND-SPEC.md)
- [Testing](docs/TESTING.md) and [implementation status](docs/IMPLEMENTATION-STATUS.md)

## License

CfgKit is an independent project. The software is distributed under the MIT License. Game identifiers and metadata are attributable to Valve. [License](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md)
