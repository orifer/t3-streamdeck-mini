# T3 Code Stream Deck Plugin (Windows)

A lightweight Windows Stream Deck plugin (tested with **Elgato Stream Deck 8.0.0**) designed for **6-button Stream Decks** (like the Stream Deck Mini) to display live **T3 Code** usage limits, daily cost, and active thread status.

## Actions Included
1. **Quota / Limits** (`com.orifer.t3streamdeck.limits`) — Shows remaining quota % with a color-coded progress bar. Press the key to cycle through quota windows (`Session`, `Weekly`, `3P Session`, `3P Weekly`).
2. **Daily Cost** (`com.orifer.t3streamdeck.cost`) — Shows today's API-equivalent cost and cache savings from `t3 usage cost`.
3. **Thread Status** (`com.orifer.t3streamdeck.thread`) — Shows an active T3 Code thread's status; press to open T3 Code (`t3 app`).
4. **T3 Server & Refresh** (`com.orifer.t3streamdeck.refresh`) — Shows T3 Code server status and thread count; press to force an immediate refresh.

## Prerequisites
- Windows 10/11
- Elgato Stream Deck 6.5+ (tested on 8.0.0)
- `t3` CLI installed and in `PATH` (`t3 usage`, `t3 thread`, `t3 app`)
- Node.js 20+

## Install
```powershell
npm install
npm run install-plugin
```
Then restart the **Elgato Stream Deck** app and drag the **T3 Code** actions onto your 6 keys.
