# PK Co-Op (Milestone 1)

A website where two friends load your custom `.gba` game, join the same room with a short code, and play together in the browser.

## Run it on your laptop

1. Install Node.js (version 20 or newer) from nodejs.org.
2. In this folder, run `npm install` (downloads the building blocks, one time).
3. Run `npm run dev`, then open the address it prints (usually http://localhost:5173).

## Test two players on one laptop

1. Open the address in a Chrome tab. This is Player 1.
2. Click **Choose .gba file** and pick your game. Click **Create room** and note the code (like `PK-7429`).
3. Open the same address in a second tab (or a second window). This is Player 2.
4. Load the same `.gba` file, type the code into the box, press **Join**.
5. Both tabs should show "Connected" with a small millisecond number. Press **Wave** in one tab and the other tab shows a message. The bar also shows "same game file ✓" when both loaded the same file.

Tip: browsers slow down tabs you are not looking at. If the second tab feels slow, drag it into its own window next to the first.

## Build for the internet

`npm run build` creates a `dist` folder. `dist/_headers` already has the two special settings the emulator needs.
Milestone 4 walks through putting `dist` on Cloudflare Pages.

## What is where

- `vite.config.ts` and `public/_headers`: the two special browser settings (fast shared-memory mode).
- `src/hooks/useEmulator.ts`: starts the emulator, loads the game, handles saves.
- `src/hooks/useKeyboard.ts`: keyboard keys to GBA buttons.
- `src/net/useRoom.ts`: room codes and the direct connection between the two players.
- `src/net/messages.ts`: the list of messages players can send each other.
- `src/components/`: the room bar and the on-screen buttons.
