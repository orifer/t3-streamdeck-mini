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

Set up your six keys with any combination of quota gauges, quota pace, and live session controls. Add more than one **Quota Gauge** to track different accounts or limits on their own keys.

<div align="center">
  <img src="docs/states-strip.svg" alt="Key states: Reset peek, low quota, all clear, error alert, working, and offline" width="660"/>
</div>

---

## Actions and controls

| Action | What it shows | Short tap | Long press |
| :--- | :--- | :--- | :--- |
| **Quota Gauge** | Quota remaining for one limit or a 5H and 7D pair | Refresh and show reset countdowns for three seconds | ? |
| **Quota Pace** | Recent quota use per hour and whether that pace could exhaust the limit before reset | Show estimated time to empty and time to reset | ? |
| **Session Status** | A priority card for sessions that need help, are ready to review, or are running | Open the next thread in the highest-priority group | - |
| **Working Sessions** | Number of active sessions | Open a working thread or cycle through them | ? |
| **Thread Spotlight** | Highest-priority thread | Open the displayed thread | Cycle to the next thread |
| **Idle Sessions** | Number of idle or completed sessions | Open the most recently finished thread | ? |

### Quota Gauge

1. Drag **Quota Gauge** onto a key from the **T3 Code** category and select an **Account**.
2. Choose **Classic gauge**, **Large numbers**, **Stacked bars**, or **Concentric rings**. Classic gauge always shows a single limit. The other layouts can show a 5H and 7D pair when the account reports both. With a pair, Large numbers gives each percentage its own row, and Concentric rings puts 5H on the outside and 7D on the inside. Colors show quota health in every layout. Ring layouts show the remaining percentage as a number without the percent sign. Tap the key to see reset times.
3. Enter an optional label, or leave it blank for the automatic account and limit label.

Double gauges use the 5H and 7D limits reported for the same account and quota group. This works with direct Claude accounts when T3 reports both limits. Antigravity's primary and Claude & GPT limits appear as separate pairs. Accounts with only a monthly limit display that limit in the selected layout. Existing Session Quota and Weekly Quota keys keep working and can be configured in place.

### Session Status

Add **Session Status** to see help requests, completed work, and running sessions on one key. The large count highlights the first group with work, in this order.

1. **Help** includes approvals, questions, and failed sessions.
2. **Review** includes completed sessions you have yet to settle in T3.
3. **Run** includes active sessions.

Tap to open a thread from the group shown on the card. Repeated taps cycle through that group, and opening a completed thread leaves it in Review until you settle it in T3. Use Session Status for new keys. Existing Needs Attention keys still work.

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
3. Open Stream Deck, find the **T3 Code** category, and drag the actions you want onto your deck.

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
- **Releases:** Pushing a version tag (e.g. `git tag v2.1.0 && git push origin v2.1.0`) runs [release.yml](.github/workflows/release.yml) to build and publish a GitHub Release with `com.orifer.t3streamdeck.streamDeckPlugin` attached.
