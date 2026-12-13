# Bolo: speaking games for Kivi

23 browser games that train how you speak. Pick a skill, pick a game, press fn and talk. Kivi pastes what you said, and the game scores it with simple rules. Every turn also feeds your progress: words spoken, fillers, coherence, pace, word variety and more, with a coach that tells you what to fix next.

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

1. Tap the mic button. The live meter starts (seconds spoken, estimated words, pauses).
2. Press **fn**, talk, press **fn** again. Kivi types the text into the focused box.
3. 650 ms after the paste, the turn is sent. Typing and pressing Enter also works, but typed turns don't count toward words spoken.

Kivi removes "um" and "uh", so pauses and hesitation come from the mic meter, not the text.

## Skills and games

| Skill | Games |
| --- | --- |
| Fluency | Word Bridge, Tiger Run, JAM, Perfect 30 |
| Clarity | Twister Tower, Sound Shootout, Echo |
| Precision | Blind Artist, Edit Speedrun, Commentary Box, Customer Care Escape |
| Persuasion | Permission Granted?, Excuse Court, Sell This Junk, Auto Fare Fight |
| Structure | Answer Thali, Dadi Explainer, GD Room |
| Vocabulary | Word Upgrade, Rhyme Rush, Kahani Chain |
| Languages | No-English Challenge, Bhasha Roulette |

Read-aloud games (Twister Tower, Sound Shootout, Echo) count your words, but they don't affect your word-variety, coherence or pace trends, because the words come from a script.

## Progress and coaching

- **My progress**: lifetime words, words per day, 8 trend cards ("Are you improving?") comparing your last 10 turns with the 10 before, records and badges.
- **Do these next**: ranked tips, each linked to the game that trains it.
- **Report card**: weekly grades. Optional GPT remarks (see below).
- **Find my weak spot**: talk for 30 s and get the skill to work on first.

All data stays in the browser (localStorage key `bolo.v1`). Export or reset it from My progress.

## Deploy (Vercel)

The site is static (`dist/`). The only server code is `api/remarks.js`, which writes the optional report-card remarks.

Environment variables for the function:

| Name | Needed | What |
| --- | --- | --- |
| `OPENAI_API_KEY` | for remarks | Kept only in the function. Use a small prepaid balance with auto-recharge off. |
| (model) | fixed | Remarks always use `gpt-5-nano` (set in `api/remarks.js`). |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | recommended | Vercel KV / Upstash, used to enforce 1 call per device per day. Without them, the limit is per server instance only. |

Remarks are opt-in: the button says that 3 short excerpts go to OpenAI. The browser sends only grades, top words, repeated phrases and three 60-word excerpts, never the full history.

## Adding a game

1. Add an entry to `GAMES` in `src/games/registry.js` (id, skill, emoji, hook, 3 rules, badges, `load`).
2. Create `src/games/<id>.js` exporting `{ mount(ctx) { …; return cleanup } }`.
3. Use `ctx.tray.onTurn(({ text, mic, analysis }) => …)` to get each turn. Call `ctx.finish({ score100, stars, title, big, stats, analysis, tip, badges, records, again })` to show the results screen and save the round.

Keep scoring rules in exported pure functions and add tests in `tests/`.
