# Word Mastermind — frontend design

Players can choose a dictionary and turn limit without editing a URL or restarting the server. Keep instant play and fit seven letters on a phone.

## Approaches

Keep the existing single Vue 2 app, serve Vue locally and replace Bootstrap and its icon font with native controls and CSS. This keeps deployment build-free without relying on CDNs. Retaining Bootstrap would save some styling work but not solve board sizing. A Vue migration adds unrelated risk; defer it. See ADRs 0001–0003.

## Player flow

- Load the catalog and limits, then start immediately. Show loading and retry on failure. Prefer a valid dictionary link for this visit only, then validated browser preferences, then server defaults. Ignore stale values and tolerate unavailable storage. Refresh starts fresh; no resume.
- Above the board: **English (US) · 5 letters ▾ | Turns 7 ▾ | Hard mode □ | New game**. Controls edit the next game, not the current board. Confirm replacement only for unfinished games with accepted guesses. Cancel restores active options. Replace the board and persist explicit choices only after a successful start.
- Use system fonts, rounded square tiles, a scrolling board with the active row visible and an anchored touch keyboard. No text input or phone keyboard. Physical keys must not hijack control interactions. Keep the strongest feedback per key. Announce errors and letter feedback to assistive technology. Follow system theme unless overridden; save high contrast (blue/orange) independently of game options.
- Hard mode defaults off. Server enforces positions and minimum counts (maximum green plus yellow count for each letter in any one row). Rejections keep the editable guess and consume no turn. Prevent concurrent submissions.
- Finish with outcome, answer on loss, replay and Copy result. Example: `Word Mastermind · en-us-5 · 4/7 ★` followed by one 🟩🟨⬜ grid row per accepted guess. Use X for a loss, star only for hard mode. Never include the word or link. Briefly show Copied on success, selectable text otherwise.

## Proposed server boundary

- `GET /config` → `{defaultDictionary, defaultAttempts, minAttempts, maxAttempts}` (3–15; default 7 unless configured). The server supplies the attempt limit to each game.
- `GET /dictionaries` → an array of `{name, language, label, wordLength, wordCount}` for usable dictionaries. The server supplies the complete picker label (e.g. `English (US) · 5 letters`) using the sanitized word length. Render it verbatim; submit `name`.
- `POST /game/start` accepts `{dictName, totalAttempts, hardMode}` and returns `{id, totalAttempts, wordLength, hardMode}`. Use the returned `hardMode` for the active game and share star, never the editable options. Invalid options return `400 {error}`.
- `POST /game/submit` accepts `{id, guess}`. Successful scoring stays unchanged. A hard-mode violation returns `422 {error}` with a specific message, e.g. `Position 2 must be A` (one-based) or `Use at least 2 copies of E`. Show the message, preserve the guess and consume no turn.
- On completion remove the live game and briefly retain only its terminal response in a bounded cache. A repeat submission for that ID returns `409 {error, finished: true, won, result, word?}` with the original final result and the answer only on loss. Show the outcome without scoring the retry or adding a duplicate row. Unknown or expired IDs return `404 {error}` with a new-game prompt, never a 500.

## Acceptance

Exercise phone and desktop against the server: 7 letters and 15 turns, restart cancellation and failures, stale preferences and links, touch and physical input, duplicate hints, win/loss, clipboard denial, theme and contrast. Check for third-party requests and horizontal overflow. No stats, timers or account sync.
