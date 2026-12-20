# Treehouse

A little collection of kid games for Hana and Perry, live at https://chungstuff.github.io/treehouse/

| Path | What it is |
|---|---|
| `index.html`, `hub.js`, `hub.css` | The Treehouse hub: swipe through the games, tap to play. Games are listed in `GAMES` in `hub.js`. |
| `logic/` | **Bamboo + Whiskers**, daily logic puzzles (classic, mission and mystery cases). Puzzle format: `logic/schema.md`. |
| `codes/` | **Secret Paws**, a code-breaking game (shift + substitution ciphers). Content: `codes/content.json`. |
| `shared/` | Shared by every game: character icons (`icons.js`), colors and dark mode (`theme.css`), Firebase config, the treehouse scene. |
| `tools/` | Checkers and generators: `puzzletool.py` (verify logic puzzles), `puzzlegen.py` (draft a puzzle from a spec), `codetool.py` (verify Secret Paws notes). |

Product docs (PRDs, design standards, roadmap) live outside this public repo, in the family's "Kids' Games" folder.
