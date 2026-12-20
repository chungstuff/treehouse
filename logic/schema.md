# Puzzle JSON Schema (finalized)

This is the real schema, replacing the illustrative-only example in `puzzle-authoring-context.md`. It's designed to represent both a single-grid puzzle (Hana's style so far) and a linked multi-grid puzzle (Perry's style so far) with one shape.

## Shape

```json
{
  "id": "field-day-mystery",
  "kid": "hana",
  "theme": "Field Day",
  "title": "\ud83c\udfc5 The Field Day Mystery",
  "intro": "Panda, Rabbit, Elephant, and Otter are racing to Field Day -- but their favorite sports got all mixed up! Can you help match each friend to the sport they love best?",
  "characters": [
    { "id": "panda", "label": "Panda", "icon": "panda" }
  ],
  "grids": [
    {
      "colCategory": "sport",
      "cols": [
        { "id": "swimming", "label": "Swimming", "icon": "swimming" }
      ],
      "solution": { "panda": "gymnastics" }
    }
  ],
  "clues": [ "Otter's favorite sport is Swimming." ],
  "hints": [ "Clue 1 just tells you Otter's answer outright — mark a check in Otter's Swimming box to get started." ]
}
```

## Field notes

- **`title`** is the fun, kid-facing puzzle name shown as the big headline in the app (e.g. "\ud83c\udfc5 The Field Day Mystery") -- include a leading emoji that fits the puzzle. This is distinct from `theme`, which stays a short plain category label (used in `puzzle-index.json`'s daily pairing, not shown prominently to the kid).
- **`intro`** is one warm, playful sentence that sets up the puzzle's little story before the clues start (e.g. "Panda, Rabbit, Elephant, and Otter are racing to Field Day..."). Keep it short (1-2 sentences), fun and cute in tone, and specific to the characters/theme -- never generic ("Match the animals to their favorites!"). See `puzzle-authoring-context.md` for the fuller voice guide.
- **`characters`** are the shared row entities (the "who") — always defined once per puzzle, even when there are multiple linked grids. Every grid's rows are this same character list.
- **`grids`** is an array, always. A single-grid puzzle (Field Day, Science Fair) has one entry. A linked multi-grid puzzle (Dance Studio, Art Studio) has two or more, each with its own `colCategory`, `cols`, and `solution`, but sharing the same `characters`.
- **`icon`** values reference keys in the shared `icons.js` library (e.g. `"icon": "panda"`). A puzzle should only use icons that exist there; new icons get added to the library when a new puzzle needs art that doesn't exist yet — not invented inline.
- **`solution`** maps each character id to the correct column id for that grid.
- **`clueLogic`** (added 2026-12-12; required for new puzzles) is a machine-readable copy of `clues`, one entry per clue in the same order, used only by `tools/puzzletool.py verify` (the shell ignores it). Forms: `{"is":[g,char,col]}`, `{"not":[g,char,[cols]]}`, `{"link":[g1,col1,g2,col2]}` (whoever has col1 in grid g1 has col2 in grid g2), `{"notlink":[...]}`. Grids are 0-based indexes into `grids`. Puzzles from before 2026-12-12 don't have it.
- **`hints`** are bespoke per puzzle and describe the actual next deduction step (not a generic "look at clue 2"). Order matters — the shell reveals them one at a time, in order, on repeated hint-button presses.
- **No `date` or `completions` fields live in this file.** This schema describes static puzzle *content* only. The daily pairing (one theme, two tiers, under a date key) and the completions/reset tracking are a separate concern, handled by the shell + Firestore once real daily batches are authored (Backlog Phase 4). These four converted files are standalone content for shell development and testing, not yet paired into dated two-tier documents.

## Minimum bar (per the PRD's difficulty-tier rules)

- 4×4 floor (at least 4 characters × 4 columns) for both kids' tiers.
- Linked multi-grid puzzles are fair game for either kid, not just the harder tier.

## Authoring workflow (2026-12-12)

1. `python3 tools/puzzletool.py shuffle <kid> <n_grids> <chars...> -- <cols grid1...> [-- <cols grid2...>]` -- draws a random answer key (never in-order, never identical to that kid's previous puzzle). Write the clues to fit it; don't pick answers by hand.
2. `python3 tools/puzzletool.py verify puzzles/<file>.json` -- must report one unique answer matching `solution`, and "solvable without guessing: yes" before shipping.

## Mystery cases (added 2026-12-19)

A puzzle can be a whodunnit. Two optional additions:

- **Witness statements:** any entry in `clues` may be an object `{"text": "...", "speaker": "<character id>"}` instead of a string. The app shows the speaker's face and name with the quote. Statements are always true (a "fibber" variant may come later). `clueLogic` works exactly as before.
- **`mystery`:** `{"question": "Who nibbled the gingerbread house?", "evidence": "Crumbs were found in the Kitchen.", "culprit": "<character id>", "culpritLogic": [[grid, colId], ...]}`. The evidence card shows under the clues from the start. "Check my answer" becomes "Name the culprit": once the grid is fully correct, the kid picks a suspect; the wrong one gets a gentle nudge, the right one finishes the puzzle. `culpritLogic` lets `puzzletool.py verify` confirm the evidence points to exactly that culprit.
- **`ending`** (optional on ANY puzzle, required on a mystery): `{"title", "text", "icon"?}` -- a short story payoff shown on the celebration card instead of the plain "You solved it!" (for a mystery: the culprit's confession; `icon` defaults to the culprit's face).

Room icons (`kitchen`, `living-room`, `bedroom`, `attic`, `garden`) and clock icons (`clock-4` ... `clock-8`) exist for "where were you / when" grids; a column may carry `"say"` in a spec so clues read naturally ("7 o'clock" for a column labelled "7:00").

## Story type: `format` (added 2026-12-19)

Optional top-level field naming the puzzle's story type: `"classic"` (the default when missing), `"mystery"` (must also have a `mystery` block), `"mission"` (a goal with stakes, plus an `ending`), and later `"race"` and `"fibber"`. The catalog of types and their rules lives in `design-content-standards.md` (Kids' Games folder); the day-by-day rotation lives in the PRD.
