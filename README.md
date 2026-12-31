<div align="center">

# T3 Code Deck

**A glanceable 6-key cockpit for [T3 Code](https://t3.codes) on Windows Stream Deck Mini.**

*Know your quota and catch agents waiting for approval in under a second — without alt-tabbing.*

[![CI](https://github.com/orifer/t3-streamdeck-mini/actions/workflows/ci.yml/badge.svg)](https://github.com/orifer/t3-streamdeck-mini/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/orifer/t3-streamdeck-mini?color=22c55e&label=release)](https://github.com/orifer/t3-streamdeck-mini/releases/latest)
[![Platform](https://img.shields.io/badge/Windows-Stream%20Deck%208.0-0078D6?logo=windows&logoColor=white)](#install)
[![Node](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](#install-from-source)
[![License: MIT](https://img.shields.io/badge/License-MIT-64748b.svg)](package.json)

<br/>

<img src="docs/deck-preview.svg" alt="T3 Code Deck 6-key Stream Deck Mini preview" width="540"/>

</div>

---

## Why This Exists

When you run multiple AI coding threads in parallel, the two things that break your flow are:
1. **An agent silently waiting for approval** in another workspace while you're focused elsewhere.
2. **Running blind on quota** until you suddenly hit a limit mid-task.

**T3 Code Deck** turns a 6-key Stream Deck Mini into a dedicated peripheral HUD:
- **Left column = Fuel gauges:** Primary **Session (`5H`)** and **Weekly (`7D`)** quota arcs only — zero cost clutter, zero 3P noise.
- **Right 2×2 = Live session radar:** Instant counts for **Needs Attention**, **Working**, and **Idle**, plus a **Thread Spotlight** key that tells you *which* thread needs you next.
- **Built for arm's-length legibility:** `44–58px` extrabold numbers, 270° color-shifting arcs, pulsing attention beacons, and zero filler prose.

<div align="center">
  <img src="docs/states-strip.svg" alt="Key states: Reset peek, low quota, all clear, error alert, working, and offline" width="660"/>
</div>

---

## The 6 Keys & Controls

| Slot | Key | Action UUID | What It Shows | Short Tap | Long Press |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Top-Left** | **Session Quota (`5H`)** | `com.orifer.t3streamdeck.quota.session` | 270° arc gauge + remaining `%` | Force sync + **3s reset countdown peek** (`3h51m`) | — |
| **Bottom-Left** | **Weekly Quota (`7D`)** | `com.orifer.t3streamdeck.quota.weekly` | 270° arc gauge + remaining `%` | Force sync + **3s reset countdown peek** (`6d12h`) | — |
| **Top-Middle** | **Needs Attention** | `com.orifer.t3streamdeck.attention` | Pulsing amber `WAIT` / crimson `ERROR` count, or calm green `CLEAR` | Jump to waiting thread (cycles if `>1`); refreshes when `0` | — |
| **Top-Right** | **Working Sessions** | `com.orifer.t3streamdeck.working` | Running thread count + 3 animated cyan dots | Jump to active working thread (cycles if `>1`) | — |
| **Bottom-Middle** | **Thread Spotlight** | `com.orifer.t3streamdeck.spotlight` | Highest-priority thread (`failed` → `waiting` → `working` → `idle`) + queue dots | **Open displayed thread** in T3 Code | **Cycle** to next thread (~450ms) |
| **Bottom-Right** | **Idle Sessions** | `com.orifer.t3streamdeck.idle` | Unsettled idle / completed threads ready for your next prompt | Jump to most recently finished thread | — |

### Quota Pace

Drag **Quota Pace** onto a key and select an account and limit. The key estimates the percentage of quota used per hour from fresh quota readings over the last 30 minutes. It collects at least five minutes of readings before showing a rate. **FAST** means the current pace would use up the quota before the reported reset. Tap to peek at the estimated time to empty and the reset time.

### Visual Language

| Signal | Color | Meaning |
| :--- | :--- | :--- |
| **Quota Arc** | 🟢 `#22C55E` / 🟡 `#F59E0B` / 🔴 `#EF4444` | Healthy (`>50%`) → Caution (`21–50%`) → Low (`≤20%`) |
| **Attention** | 🟡 Amber pulse / 🔴 Crimson pulse / 🟢 Check | Input or approval needed (`waitingForInput` / `waiting`) → Failed thread → All clear |
| **Working** | 🔵 `#38BDF8` | Active agent runs (`running`, `starting`, `preparing`, `queued`) |
| **Idle** | 🩵 `#2DD4BF` | Unsettled ready / completed threads (excludes settled, snoozed & subagents) |
| **Offline** | 🔴 Corner dot + `--` | T3 Code server unreachable (no wasted Server Status key) |

---

## Install

### Option 1: One-Click Release Bundle *(Recommended)*

1. Download **`com.orifer.t3streamdeck.streamDeckPlugin`** from the [**Latest Release**](https://github.com/orifer/t3-streamdeck-mini/releases/latest).
2. Double-click the file to install it directly into **Elgato Stream Deck**.
3. Open Stream Deck, find the **T3 Code** category, and drag the 6 actions onto your dedicated page.

### Option 2: Install from Source

**Prerequisites:** Windows 10/11 · Elgato Stream Deck 6.5+ *(tested on 8.0.0)* · Node.js 20+ · `t3` CLI in `PATH`

```powershell
git clone https://github.com/orifer/t3-streamdeck-mini.git
cd t3-streamdeck-mini
npm install
npm run install-plugin
```

`install-plugin` copies only production dependencies (`ws`), preserves any existing `projects.json`, checks for the `t3` CLI, and cleanly restarts Elgato Stream Deck (pass `-NoRestart` to skip restarting).

---

## Multi-Project Session Tracking

Because `t3 thread list` is project-scoped, the plugin polls `~/.t3/scratch` automatically **plus** any workspaces you register so waiting threads in other repos never slip through the cracks.

Add a `projects.json` inside `%APPDATA%\Elgato\StreamDeck\Plugins\com.orifer.t3streamdeck.sdPlugin\projects.json`:

```json
{
  "projects": [
    "C:\\Users\\you\\Workspace\\project-a",
    "C:\\Users\\you\\Workspace\\project-b"
  ]
}
```

Or pass workspaces right when installing from source:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install.ps1 `
  -Projects "C:\Users\you\Workspace\project-a","C:\Users\you\Workspace\project-b"
```

*(You can also set the `T3_PROJECTS` environment variable as a `;`-separated list of project paths.)*

---

## Under the Hood

```mermaid
flowchart LR
  CLI["t3 CLI (usage limits, thread list, app)"] -->|4s sessions / 60s quota| Client["lib/t3Client.js"]
  Client -->|classified buckets & priority queue| Plugin["plugin.js"]
  Plugin -->|144x144 SVG data URIs| Renderer["lib/svgRenderer.js"]
  Renderer -->|WebSocket setImage| SD["Elgato Stream Deck Mini"]
  SD -->|keyDown / keyUp| Plugin
```

- **Zero external UI bloat:** Pure Node.js + `ws` + crisp inline SVG rendering (`144×144` native Retina-sharp keys).
- **Smart polling:** 4-second session loop + 60-second quota loop with in-flight guards; the 1.2s animation tick only redraws when attention or working states are active.

---

## Development & Releases

| Command | Description |
| :--- | :--- |
| `npm test` | Run unit tests (`t3Client`, `svgRenderer`, `plugin`, `manifest.json`) |
| `npm run test:smoke` | Run live smoke test against your local `t3` CLI |
| `npm run preview` | Generate `dist/preview.html` (3×2 interactive contact sheet of all states) |
| `npm run pack` | Build `dist/com.orifer.t3streamdeck.streamDeckPlugin` |
| `npm run install-plugin` | Install locally into Elgato Stream Deck and restart |
| `node scripts/generate-docs.js` | Regenerate `docs/deck-preview.svg` and `docs/states-strip.svg` from `svgRenderer.js` |

### Automated CI/CD
- **PRs & pushes to `main`:** [ci.yml](.github/workflows/ci.yml) runs unit tests, builds the visual preview, packs `.streamDeckPlugin`, and uploads both as downloadable workflow artifacts.
- **Releases:** Pushing a version tag (e.g. `git tag v2.0.1 && git push origin v2.0.1`) runs [release.yml](.github/workflows/release.yml) to build and publish a GitHub Release with `com.orifer.t3streamdeck.streamDeckPlugin` attached.
