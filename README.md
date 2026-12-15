# Bolo: speaking games for Kivi

26 browser games that train how you speak. Pick a game, press fn and talk. Kivi pastes what you said, and the game scores it with simple rules. Every turn also feeds your progress: words spoken, fillers, coherence, pace, word variety and more, with a coach that tells you what to fix next.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173. The mic meter needs `localhost` or `https`.

```bash
npm test
```

```bash
npm run build
```

## How a turn works

1. **Hands-free (default):** tap the mic once per visit. After that the mic keeps listening on game pages (a "Listening" line shows, with a pause button; it sleeps after 2 quiet minutes). Press **fn** and talk: the turn starts by itself when you speak.
2. While you talk, the tray draws an aurora ribbon from your voice: height follows pitch, thickness follows loudness, and pauses fade it.
3. Press **fn** again. Kivi types the text into the focused box, and 650 ms later the turn is sent. The tray replays your talk karaoke-style (words light up roughly when you said them, fillers in red, long pauses marked), and words you've never said in Bolo pop out as cards. Your word book count shows as 📚 in the tray.
4. Typing and pressing Enter also works, but typed turns don't count toward words spoken. Hands-free can be turned off in Settings (Kivi Lab); then you tap the mic each turn.

Game pages fit one screen on laptops and phones: the sidebar folds into an icon rail, the tray is docked under the game, and big canvases shrink to fit.

Kivi removes "um" and "uh", so pauses and hesitation come from the mic meter, not the text.

## Skills and games

| Skill | Games |
| --- | --- |
| Fluency | Word Bridge, Tiger Run, Talk City, JAM, Perfect 30 |
| Clarity | Twister Tower, Sound Shootout, Echo |
| Precision | Blind Artist, Edit Speedrun, Commentary Box, Customer Care Escape |
| Persuasion | Permission Granted?, Excuse Court, Sell This Junk, Auto Fare Fight |
| Structure | Answer Thali, Mind Garden, Hot Seat, Dadi Explainer, GD Room |
| Vocabulary | Word Upgrade, Rhyme Rush, Kahani Chain |
| Languages | No-English Challenge, Bhasha Roulette |

The home page is made for a first visit: one line on what Bolo is, 3 steps (pick a game, press fn and talk, get your score) and 6 starter games. Returning players see their words, streak, one coach tip and a Continue button. **All games** lists every game with skill filters. In the sidebar, each skill opens and closes with a click and remembers its state.

**Mind Garden:** talk about a topic and a tree grows. Every 8 s of talking a bud pops up with a cue (your point, why, an example, a number, the other side, a feeling; golden cues after a minute). Press fn any time: the text is saved as a chapter and every cue you used blooms. When you finish, cues you skipped wilt and the tip names the one you missed most.

Read-aloud games (Twister Tower, Sound Shootout, Echo) count your words, but they don't affect your word-variety, coherence or pace trends, because the words come from a script.

## Progress and coaching

- **My progress**: lifetime words, words per day, 8 trend cards ("Are you improving?") comparing your last 10 turns with the 10 before, records and badges.
- **Do these next**: ranked tips, each linked to the game that trains it.
- **Report card**: weekly grades. Optional GPT remarks (see below).
- **Find my weak spot**: talk for 30 s and get the skill to work on first.

All data stays in the browser (localStorage key `bolo.v1`). Export or reset it from My progress.

## Deploy (Vercel)

The site is static (`dist/`). The only server code is `api/remarks.js`, which writes the optional report-card remarks, and `api/host.js`, the AI host for Hot Seat.

Environment variables for the function:

| Name | Needed | What |
| --- | --- | --- |
| `OPENAI_API_KEY` | for remarks and the Hot Seat host | Kept only in the function. Use a small prepaid balance with auto-recharge off. |
| (model) | fixed | Remarks and the Hot Seat host always use `gpt-5-nano`. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | recommended | Vercel KV / Upstash, used to enforce 1 call per device per day. Without them, the limit is per server instance only. |

Remarks are opt-in: the button says that 3 short excerpts go to OpenAI. The browser sends only grades, top words, repeated phrases and three 60-word excerpts, never the full history.

Hot Seat is the one game that sends what you say: each answer (clipped to 700 characters) plus the last few questions go to `api/host.js`, which asks `gpt-5-nano` for the next question. The game says so on its start screen. Each device gets up to 400 host calls a day (needs the KV store to hold across server instances). Without a key, or offline, the host falls back to a local question deck.

## Adding a game

1. Add an entry to `GAMES` in `src/games/registry.js` (id, skill, emoji, hook, 3 rules, badges, `load`).
2. Create `src/games/<id>.js` exporting `{ mount(ctx) { …; return cleanup } }`.
3. Use `ctx.tray.onTurn(({ text, mic, analysis }) => …)` to get each turn. Call `ctx.finish({ score100, stars, title, big, stats, analysis, tip, badges, records, again })` to show the results screen and save the round.

Keep scoring rules in exported pure functions and add tests in `tests/`.
