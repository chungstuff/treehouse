#!/usr/bin/env python3
"""Puzzle authoring helpers for Bamboo + Whiskers.

  shuffle <kid> <n_grids> <char ids...> -- <col ids grid1...> [-- <col ids grid2...>]
      Random answer key (drawing names from a hat), re-drawn if it matches
      the kid's most recent puzzle. Write clues to fit what comes out.

  verify <puzzle.json> [...]
      Checks: icons exist, clueLogic lines up with clues, brute force finds
      exactly ONE answer and it equals `solution`, and the puzzle is solvable
      by plain elimination (no guessing) -- the "same level" check.

Clues may be plain strings or witness statements {"text","speaker"}.
A mystery case adds "mystery": {"question","evidence","culprit","culpritLogic":[[grid,col],...]}
and an "ending": {"title","text","icon"?} (the ending is optional on ordinary puzzles).

clueLogic entries (one per clue, same order; grids are indexes):
  {"is":     [g, char, col]}
  {"not":    [g, char, [cols...]]}
  {"link":   [g1, col1, g2, col2]}   whoever has col1 in g1 has col2 in g2
  {"notlink":[g1, col1, g2, col2]}   whoever has col1 in g1 does NOT have col2 in g2
"""
import itertools, json, os, random, re, sys

# The logic game lives in logic/ since the Treehouse hub moved to the site root (2026-12-20).
APP = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "logic")

def icon_keys():
    src = open(os.path.join(os.path.dirname(APP), "shared", "icons.js")).read()
    return set(re.findall(r"^\s*'?([a-zA-Z][\w-]*)'?\s*:", src, re.M))

def last_puzzle(kid):
    idx = json.load(open(os.path.join(APP, "puzzle-index.json")))
    dates = sorted(d for d in idx if not d.startswith("_") and kid in idx[d])
    return json.load(open(os.path.join(APP, idx[dates[-1]][kid]))) if dates else None

def shape(p):  # answer key as positions, so different labels still compare
    return [tuple(g["cols"].index(next(c for c in g["cols"] if c["id"] == g["solution"][ch["id"]]))
                  for ch in p["characters"]) for g in p["grids"]]

def shuffle(argv):
    kid, n = argv[0], int(argv[1])
    parts, cur = [], []
    for a in argv[2:]:
        if a == "--": parts.append(cur); cur = []
        else: cur.append(a)
    parts.append(cur)
    chars, grids = parts[0], parts[1:1 + n]
    prev = last_puzzle(kid)
    prev_shape = shape(prev) if prev else None
    while True:
        sols = [dict(zip(chars, random.sample(cols, len(cols)))) for cols in grids]
        s = [tuple(cols.index(sol[c]) for c in chars) for cols, sol in zip(grids, sols)]
        identity = any(x == tuple(range(len(x))) for x in s)  # the old habit
        if s != prev_shape and not identity:
            break
    print(json.dumps(sols, indent=1))

def flat(clue_logic):
    """A clueLogic entry may be one fact or a list of facts (2026-12-20), e.g.
    "I was reading in the Kitchen" = [{"is":[0,"luna","kitchen"]}, {"is":[1,"luna","reading"]}]."""
    out = []
    for l in clue_logic:
        out.extend(l if isinstance(l, list) else [l])
    return out


def holds(logic, assign):  # assign[g][char] = col
    if isinstance(logic, list):
        return all(holds(x, assign) for x in logic)
    k, a = next(iter(logic.items()))
    if k == "is":  return assign[a[0]][a[1]] == a[2]
    if k == "not": return assign[a[0]][a[1]] not in a[2]
    if k in ("link", "notlink"):
        who = next(c for c, v in assign[a[0]].items() if v == a[1])
        same = assign[a[2]][who] == a[3]
        return same if k == "link" else not same
    raise ValueError(k)

def all_answers(p):
    chars = [c["id"] for c in p["characters"]]
    per_grid = [[dict(zip(chars, perm)) for perm in itertools.permutations([c["id"] for c in g["cols"]])]
                for g in p["grids"]]
    for combo in itertools.product(*per_grid):
        if all(holds(l, combo) for l in p["clueLogic"]):
            yield combo

def solve_by_elimination(p):
    chars = [c["id"] for c in p["characters"]]
    cand = [{ch: {c["id"] for c in g["cols"]} for ch in chars} for g in p["grids"]]
    changed = True
    def rm(g, ch, col):
        nonlocal changed
        if col in cand[g][ch]: cand[g][ch].discard(col); changed = True
    while changed:
        changed = False
        for l in flat(p["clueLogic"]):
            k, a = next(iter(l.items()))
            if k == "is":
                for col in list(cand[a[0]][a[1]]):
                    if col != a[2]: rm(a[0], a[1], col)
            elif k == "not":
                for col in a[2]: rm(a[0], a[1], col)
            else:
                g1, c1, g2, c2 = a
                for ch in chars:
                    has1 = cand[g1][ch] == {c1}; can1 = c1 in cand[g1][ch]
                    has2 = cand[g2][ch] == {c2}; can2 = c2 in cand[g2][ch]
                    if k == "link":
                        if not can1: rm(g2, ch, c2)
                        if not can2: rm(g1, ch, c1)
                        if has1:
                            for col in list(cand[g2][ch]):
                                if col != c2: rm(g2, ch, col)
                        if has2:
                            for col in list(cand[g1][ch]):
                                if col != c1: rm(g1, ch, col)
                    else:
                        if has1: rm(g2, ch, c2)
                        if has2: rm(g1, ch, c1)
        for g, gc in enumerate(cand):  # standard grid rules
            for ch in chars:
                if len(gc[ch]) == 1:
                    (col,) = gc[ch]
                    for o in chars:
                        if o != ch: rm(g, o, col)
            for col in set().union(*gc.values()):
                owners = [ch for ch in chars if col in gc[ch]]
                if len(owners) == 1 and len(gc[owners[0]]) > 1:
                    for o in list(gc[owners[0]]):
                        if o != col: rm(g, owners[0], o)
    return all(len(v) == 1 for gc in cand for v in gc.values())

def first_checks(p):
    """How many answers the given clues pin down by plain elimination."""
    chars = [c["id"] for c in p["characters"]]
    cand = [{ch: {c["id"] for c in g["cols"]} for ch in chars} for g in p["grids"]]
    for _ in range(20):
        for l in flat(p["clueLogic"]):
            k, a = next(iter(l.items()))
            if k == "is": cand[a[0]][a[1]] &= {a[2]}
            elif k == "not": cand[a[0]][a[1]] -= set(a[2])
        for gc in cand:
            for ch in chars:
                if len(gc[ch]) == 1:
                    for o in chars:
                        if o != ch: gc[o] -= gc[ch]
            for col in set().union(*gc.values()):
                owners = [ch for ch in chars if col in gc[ch]]
                if len(owners) == 1: gc[owners[0]] &= {col}
    return sum(len(v) == 1 for gc in cand for v in gc.values())


def verify(path):
    p = json.load(open(path)); ok = True
    def bad(msg):
        nonlocal ok; ok = False; print(f"  FAIL: {msg}")
    print(path)
    keys = icon_keys()
    for item in p["characters"] + [c for g in p["grids"] for c in g["cols"]]:
        if item["icon"] not in keys: bad(f"missing icon '{item['icon']}'")
    if len(p.get("clueLogic", [])) != len(p["clues"]): bad("clueLogic count != clues count")
    for g in p["grids"]:
        if len(g["cols"]) < 4 or len(p["characters"]) < 4: bad("below 4x4 floor")
        if sorted(g["solution"].values()) != sorted(c["id"] for c in g["cols"]): bad("solution not one-to-one")
    answers = list(itertools.islice(all_answers(p), 2))
    if len(answers) != 1: bad(f"{'no' if not answers else 'more than one'} answer fits the clues")
    elif [dict(x) for x in answers[0]] != [g["solution"] for g in p["grids"]]: bad("unique answer != stored solution")
    else: print("  unique answer: yes, matches solution")
    # Mystery cases (2026-12-19): every speaker is a suspect, and the evidence
    # ("culpritLogic": [[grid, col], ...]) picks out exactly the stated culprit.
    ids = {c["id"] for c in p["characters"]}
    for c in p["clues"]:
        if isinstance(c, dict) and c.get("speaker") not in ids: bad(f"unknown speaker {c.get('speaker')}")
    fmt = p.get("format", "classic")
    if fmt not in ("classic", "mystery", "mission", "race", "fibber"): bad(f"unknown format {fmt}")
    if fmt == "mystery" and not p.get("mystery"): bad("format is mystery but there is no mystery block")
    if fmt == "mission" and not p.get("ending"): bad("a mission needs an ending")
    m = p.get("mystery")
    if m:
        hits = [ch for ch in ids if all(p["grids"][g]["solution"][ch] == col for g, col in m["culpritLogic"])]
        if hits != [m["culprit"]]: bad(f"evidence points to {hits or 'nobody'}, not {m['culprit']}")
        else: print(f"  evidence points to the culprit: {m['culprit']}")
        if not p.get("ending"): bad("mystery has no ending (confession)")
    if ok:
        # "Fun" test (2026-12-20, from Perry's first Fallen Star): the simple
        # clues alone ("X was in the Garden", "Y wasn't in the Attic"), plus the
        # one-check-per-row/column rule, must already give at least one check.
        # Otherwise there's nowhere to start and the kid is left with lonely X's.
        simple = dict(p, clueLogic=[l for l in flat(p["clueLogic"]) if next(iter(l)) in ("is", "not")])
        if not first_checks(simple): bad("no foothold: the simple clues alone give no first check")
        else: print("  foothold: yes")
        if solve_by_elimination(p): print("  solvable without guessing: yes")
        else: bad("needs guessing (elimination stalls)")
    return ok

if __name__ == "__main__":
    cmd, rest = sys.argv[1], sys.argv[2:]
    if cmd == "shuffle": shuffle(rest)
    elif cmd == "verify": sys.exit(0 if all([verify(x) for x in rest]) else 1)
