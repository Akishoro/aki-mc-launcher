```text
 █████╗ ██╗  ██╗██╗
██╔══██╗██║ ██╔╝██║
███████║█████╔╝ ██║
██╔══██║██╔═██╗ ██║
██║  ██║██║  ██╗██║
╚═╝  ╚═╝╚═╝  ╚═╝╚═╝
=== Minecraft Launcher ===
```

> A lightweight, terminal-first Minecraft launcher for Windows.
> No GUI, no bloat: pick a version, type a nickname, play.

---

## Features

* **Interactive TUI** — menu-driven flow in Russian or English, with back navigation (`Esc`).
* **Installed versions** — lists everything in `minecraft/versions/` and can download any other vanilla version from Mojang.
* **Automatic Java** — detects the Java release a version needs (8, 17, 21), downloads a portable Adoptium JRE into `runtime/` on first use, with retries and a progress bar.
* **Offline mode** — instant profile by nickname; no Microsoft account required.
* **Detailed logs** — every run writes a timestamped log into `logs/`. Files are created only when something is actually logged.
* **Non-interactive CLI** — `--version`, `--username`, `--lang` and `--dry-run` for scripted use and smoke tests.
* **Modrinth Integration** — search and download mods directly to your `minecraft/mods/` folder using the Modrinth API.
* **Memory Allocation Settings** — customize the minimum and maximum RAM (e.g., 2G/4G) via the Settings menu. Preferences are saved to `settings.json`.

---

## Requirements

* **Windows x64** — the bundled Java runtime is downloaded for `windows/x64`.
* **Node.js 18+** — the launcher uses the built-in `fetch`.
* **Internet access** on first run — Minecraft files and Java are downloaded from Mojang and Adoptium.

Java does not have to be installed system-wide: the launcher keeps its own copy under `runtime/`.

---

## Quick start

```bash
git clone https://github.com/Akishoro/aki-mc-launcher.git
cd aki-mc-launcher
npm install
npm start
```

Or double-click **`Launcher.bat`** — it changes into its own folder and starts the launcher.

### Installer

`dist\mc-launcher-setup-<version>.exe` installs the launcher for the current user, no administrator rights required:

* installs into `%LOCALAPPDATA%\Programs\mc-launcher`;
* bundles the application and a portable Node.js runtime, so Node.js does not have to be installed;
* creates a Start Menu shortcut, an optional desktop shortcut and an uninstaller;
* keeps `minecraft\`, `runtime\` and `logs\` on uninstall — delete the installation folder manually to remove worlds and the Java runtime.

The installer is not code-signed, so Windows SmartScreen may show "Windows protected your PC": choose **More info → Run anyway**.

---

## Usage

Run without arguments for the interactive menu: language → nickname → version.

| Option | Description |
| --- | --- |
| `-v, --version <version>` | Minecraft version; skips the interactive menu |
| `-u, --username <name>` | Offline player name (default `Player`) |
| `--lang <ru\|en>` | Interface language (default `ru`) |
| `--dry-run` | Resolve Java and print the launch plan without starting the game |
| `-h, --help` | Show help |

```bash
# Interactive
npm start

# Non-interactive launch
npm start -- --version 1.20.4 --username Steve

# Check the setup without starting the game
node index.js --dry-run --version 1.20.4 --lang en
```

The launcher exits with the Minecraft process exit code, so scripts can detect crashes.

---

## Project layout

```text
mc-launcher/
├─ index.js          entry point: TUI flow, CLI mode, shutdown handling
├─ src/
│  ├─ args.js        command-line parsing and help
│  ├─ config.js      paths, default version/nickname, memory defaults
│  ├─ java.js        Java discovery, download, verification, extraction
│  ├─ launch.js      minecraft-launcher-core wrapper with failure handling
│  ├─ locales.js     locale loading and placeholder translation
│  ├─ logger.js      lazy timestamped log files
│  ├─ modrinth.js    Modrinth API client (search, fetch versions)
│  ├─ modrinth_menu.js TUI for searching and downloading mods
│  ├─ settings.js    read/write settings.json (memory allocation)
│  ├─ settings_menu.js TUI for launcher preferences
│  ├─ tui.js         terminal-kit menus, input, progress bar
│  └─ versions.js    version parsing and Java requirement mapping
├─ locales/          ru.json, en.json
├─ packaging/        installer sources: NSIS script, build script, icon
├─ test/             node:test suite
├─ Launcher.bat      Windows starter
└─ package.json
```

Created at runtime and ignored by git:

```text
minecraft/   game files: versions, libraries, assets, saves
runtime/     portable Java runtimes (java-8, java-17, java-21)
logs/        launcher logs
```

---

## Configuration

Defaults live in **`src/config.js`**:

```js
defaultVersion: '1.20.4',
defaultUsername: 'Player',
defaultLang: 'ru',
memory: { min: '2G', max: '4G' }
```

Game data is stored under `minecraft/` next to the project, so the folder can be moved or backed up as a whole.

---

## How Java is selected

| Minecraft | Java |
| --- | --- |
| 1.16.5 and older | 8 |
| 1.17 – 1.20.4 | 17 |
| 1.20.5 and newer, 1.21.x, 26.x | 21 |

If the required runtime is missing, it is downloaded from [Adoptium](https://adoptium.net/) (Temurin JRE, `windows/x64`). A failed download is retried, the partial archive is deleted, and the launcher reports an error instead of leaving a broken runtime behind.

---

## Logs

Each run writes to `logs/log-YYYY-MM-DD_HH-mm-ss.txt` using local time. The log contains:

* launcher settings (language, version, Java release, player name),
* Java installation steps and download attempts,
* `minecraft-launcher-core` debug output and the full launch command,
* the game's stdout/stderr and its exit code.

On failure the launcher prints the log path and exits with a non-zero code.

---

## Notes and limitations

* **Offline mode**: the game log contains `InvalidCredentialsException: Status: 401` and Realms warnings — this is expected, because no Microsoft account is used. Skins, Realms and multiplayer on online-mode servers will not work.
* **Windows only**: the portable Java download is hardcoded to `windows/x64`. The rest of the launcher is platform-independent, but only Windows is tested.
* **No checksum verification** for the downloaded Java archive; the file is fetched over HTTPS and its size is checked against `Content-Length`.
* **No mod loaders**: Forge/Fabric/Quilt versions are not installed by this launcher.

---

## Development

```bash
npm test
```

The test suite covers Java version mapping, locale completeness, argument parsing, logging, Java discovery/download behaviour and the launcher's failure handling (including the case where `minecraft-launcher-core` returns `null` without emitting `close`).

---

## Roadmap

* [ ] Microsoft account authentication (OAuth2)
* [ ] ~~Modrinth~~ / CurseForge catalog: search and one-click install of mods, modpacks, shaders
* [ ] Proxy / WARP support for unstable networks
* [ ] Version management UI: per-version icons, renaming, deletion

---

## License

ISC — see [LICENSE](LICENSE).
