# T3 Code Stream Deck Mini (Windows)

A glanceable, high-contrast **6-key Stream Deck** plugin for **T3 Code** on Windows (tested on **Elgato Stream Deck 8.0.0**). Built to live on a dedicated Stream Deck page you can read from arm's length in under a second.

## 6-Key Layout

```text
+-------------------+-------------------+-------------------+
|  1. SESSION (5H)  |  2. ATTENTION (!) |  3. WORKING (●)   |
|   270° Arc Gauge  |  High-contrast    |   Active count +  |
|   Big % + 5H tag  |  Alert / Clear    |   Animated dots   |
|  Tap: Sync + TTL  |  Tap: Jump next   |  Tap: Jump active |
+-------------------+-------------------+-------------------+
|  4. WEEKLY (7D)   |  5. SPOTLIGHT     |  6. IDLE (○)      |
|   270° Arc Gauge  |  Status strip +   |   Ready count     |
|   Big % + 7D tag  |  Thread title     |   (low-noise)     |
|  Tap: Sync + TTL  | Tap:Open Hold:Nxt |  Tap: Jump recent |
+-------------------+-------------------+-------------------+
```

### Actions Included
1. **Session Quota (5H)** (`com.orifer.t3streamdeck.quota.session`) — Primary 5-hour remaining quota arc gauge (emerald >50%, amber 21–50%, red ≤20%). **Tap** to force an immediate refresh and peek the reset countdown (`3h51m`) for 3 seconds.
2. **Weekly Quota (7D)** (`com.orifer.t3streamdeck.quota.weekly`) — Primary weekly remaining quota arc gauge. **Tap** to refresh and peek the weekly reset countdown (`6d12h`).
3. **Needs Attention** (`com.orifer.t3streamdeck.attention`) — Shows active threads waiting for input/approval (`WAIT` amber beacon) or failed (`ERROR` crimson beacon), pulsing softly when >0, or a calm green checkmark (`CLEAR`) when 0. **Tap** to jump straight to the next waiting thread in T3 Code (or refresh when 0).
4. **Working Sessions** (`com.orifer.t3streamdeck.working`) — Count of actively running threads with 3 animated cyan progress dots. **Tap** to focus a working thread.
5. **Idle Sessions** (`com.orifer.t3streamdeck.idle`) — Count of unsettled idle/completed threads ready for your next prompt. **Tap** to focus the most recent finished thread.
6. **Thread Spotlight** (`com.orifer.t3streamdeck.spotlight`) — Automatically surfaces your highest-priority thread (`failed` > `waiting` > `working` > `idle`) with a semantic left color strip and pagination dots. **Short tap** opens it; **long press (~450ms)** cycles to the next thread in queue.

---

## Install

### Option A: One-click `.streamDeckPlugin` (Recommended)
1. Download `com.orifer.t3streamdeck.streamDeckPlugin` from the latest [GitHub Release](https://github.com/orifer/t3-streamdeck-mini/releases).
2. Double-click it to install into **Elgato Stream Deck**.
3. Drag the 6 actions from the **T3 Code** category onto your 6-key page.

### Option B: Install from source (Development)
Prerequisites: Windows 10/11, Elgato Stream Deck 6.5+ (tested on 8.0.0), Node.js 20+, and `t3` CLI in `PATH`.

```powershell
npm install
npm run install-plugin
```

`install-plugin` copies only production dependencies, preserves any existing `projects.json`, and cleanly restarts Elgato Stream Deck (pass `-NoRestart` to skip restarting).

---

## Multi-Project Session Tracking

Because `t3 thread list` is project-scoped, the plugin automatically polls `~/.t3/scratch` plus any workspaces you list in `projects.json` inside the installed plugin folder (`%APPDATA%\Elgato\StreamDeck\Plugins\com.orifer.t3streamdeck.sdPlugin\projects.json`):

```json
{
  "projects": [
    "C:\\Users\\you\\Workspace\\project-a",
    "C:\\Users\\you\\Workspace\\project-b"
  ]
}
```

You can also pass `-Projects` directly when installing from source:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install.ps1 -Projects "C:\path\to\project-a","C:\path\to\project-b"
```

Or set the `T3_PROJECTS` environment variable (`;` separated).

---

## Scripts
- `npm test` — Run unit tests (`t3Client`, `svgRenderer`, `plugin`, `manifest.json`).
- `npm run test:smoke` — Run live smoke check against the local `t3` CLI.
- `npm run preview` — Generate `dist/preview.html` (3×2 visual contact sheet across key states).
- `npm run pack` — Build `dist/com.orifer.t3streamdeck.streamDeckPlugin`.
- `npm run install-plugin` — Install locally into Elgato Stream Deck and restart it.
