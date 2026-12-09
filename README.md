```text
 █████╗ ██╗  ██╗██╗
██╔══██╗██║ ██╔╝██║
███████║█████╔╝ ██║
██╔══██║██╔═██╗ ██║
██║  ██║██║  ██╗██║
╚═╝  ╚═╝╚═╝  ╚═╝╚═╝
=== Minecraft Launcher ===
```

> **A lightweight, fast, and minimalist CLI Minecraft launcher built with Node.js.**  
> Zero bloatware. Pure terminal performance.

---

### ⚡ Current Features
* **Direct CLI Launch** — Fast startup right from your terminal without heavy GUI overhead.
* **Auto-Downloader** — Automatically fetches vanilla game cores, libraries, and assets from Mojang servers.
* **Offline Mode** — Instant profile generation by username.
* **Detailed Logging** — Saves timestamped execution and debug logs into separate `.txt` files inside `logs/`.

---

### 🗺️ Roadmap & Planned Features
* [ ] **Microsoft Authentication** — Official licensed account login support via OAuth2.
* [ ] **Modrinth & CurseForge Catalog** — Built-in search and one-click installation for mods, modpacks, and shaders.
* [ ] **Built-in Cloudflare Proxy** — Integrated routing/WARP support for stable downloads and bypassing network restrictions.
* [ ] **Auto Java Manager** — Automatic detection and downloading of the required Java version (Java 8 / 17 / 21).

---

### 🛠️ Requirements
* **Node.js** `v18.0+`
* **Java** `17` (for Minecraft 1.18–1.20.4) or `21` (for 1.20.5+)

---

### 🚀 Quick Start

```bash
# Clone the repository
git clone https://github.com

# Navigate to the project folder
cd aki-mc-launcher

# Install dependencies
npm install

# Run the launcher
node index.js
```
