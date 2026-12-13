#!/usr/bin/env python3
"""Draft a puzzle from a small spec (added 2026-12-12).

    python3 tools/puzzlegen.py spec.json [--seed N] > puzzles/<id>.json

What it does, in order:
  1. Shuffles a random answer key (never in-order, never the same shape as
     that kid's previous puzzle) -- same rule as `puzzletool.py shuffle`.
  2. Adds random true clues until exactly one answer fits AND the puzzle can
     be solved by plain elimination (no guessing).
  3. Removes every clue that isn't needed, so each remaining clue matters.
  4. Orders the clues roughly in the order a kid would use them, and writes
     step-by-step hints from that same solving order.

The output is a DRAFT: a person (or Claude) still reads every clue and hint
and polishes the wording, then runs `puzzletool.py verify` before shipping.

Spec shape (see tools/specs/ for real examples):
  {"id","kid","theme","title","intro","profile": "easy"|"hard",
   "characters":[{"id","label","icon"}],
   "grids":[{"colCategory","cols":[{"id","label","icon"}],
             "item":"the {x}",              # how one choice reads in a sentence
             "pos":"plays {i}", "neg":"does not play {i}"}]}
"""
import itertools, json, os, random, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import puzzletool as T  # noqa: E402

PROFILES = {
    # Hana: single grid, one giveaway at most, "not" clues only.
    "easy": {"max_is": 1, "start_with_is": True, "weights": {"is": 1.0, "not": 3.0, "link": 0, "notlink": 0}},
    # Perry: at most one giveaway, mostly clues that tie two categories together.
    "hard": {"max_is": 1, "weights": {"is": 0.4, "not": 2.0, "link": 3.0, "notlink": 1.2}},
}


def shuffle_solution(spec, rng):
    chars = [c["id"] for c in spec["characters"]]
    prev = T.last_puzzle(spec["kid"])
    prev_shape = T.shape(prev) if prev else None
    while True:
        sols = []
        for g in spec["grids"]:
            cols = [c["id"] for c in g["cols"]]
            sols.append(dict(zip(chars, rng.sample(cols, len(cols)))))
        shp = [tuple([c["id"] for c in g["cols"]].index(s[ch]) for ch in chars)
               for g, s in zip(spec["grids"], sols)]
        if shp != prev_shape and not any(x == tuple(range(len(x))) for x in shp):
            return sols


def candidates(spec, sols, rng):
    chars = [c["id"] for c in spec["characters"]]
    out = []
    for gi, g in enumerate(spec["grids"]):
        cols = [c["id"] for c in g["cols"]]
        for ch in chars:
            out.append({"is": [gi, ch, sols[gi][ch]]})
            wrong = [c for c in cols if c != sols[gi][ch]]
            for k in (1, 2, 3):
                for combo in itertools.combinations(wrong, k):
                    out.append({"not": [gi, ch, list(combo)]})
    for g1, g2 in itertools.permutations(range(len(spec["grids"])), 2):
        for ch in chars:
            c1 = sols[g1][ch]
            out.append({"link": [g1, c1, g2, sols[g2][ch]]})
            for other in chars:
                if other != ch:
                    out.append({"notlink": [g1, c1, g2, sols[g2][other]]})
    rng.shuffle(out)
    return out


def count(p, cap=2):
    return len(list(itertools.islice(T.all_answers(p), cap)))


def build(spec, seed):
    rng = random.Random(seed)
    prof = PROFILES[spec.get("profile", "easy")]
    sols = shuffle_solution(spec, rng)
    p = {"characters": spec["characters"],
         "grids": [dict(g, solution=s) for g, s in zip(spec["grids"], sols)],
         "clueLogic": []}
    pool = candidates(spec, sols, rng)
    w = prof["weights"]
    pool = [c for c in pool if w[next(iter(c))] > 0]

    def about(c):
        k, a = next(iter(c.items()))
        return (a[0], a[1]) if k in ("is", "not") else None

    def pick():
        for _ in range(5000):
            c = rng.choice(pool)
            k = next(iter(c))
            if k == "is" and sum("is" in x for x in p["clueLogic"]) >= prof["max_is"]:
                continue
            if rng.random() >= w[k] / max(w.values()):
                continue
            same = [x for x in p["clueLogic"] if about(x) and about(x) == about(c)]
            if not same:
                return c, None
            old = same[0]
            if k == "not" and "not" in old:
                # merge into ONE clue about this character (never two overlapping lists)
                a = old["not"]
                merged = sorted(set(a[2]) | set(c["not"][2]))
                if len(merged) <= 3 and merged != sorted(a[2]):
                    return {"not": [a[0], a[1], merged]}, old
        raise RuntimeError("no usable clue left")

    if prof.get("start_with_is"):
        p["clueLogic"].append(next(c for c in pool if "is" in c))
    n = count(p, 10**9)
    while not (n == 1 and T.solve_by_elimination(p)):
        c, replaces = pick()
        trial = dict(p, clueLogic=[x for x in p["clueLogic"] if x is not replaces] + [c])
        m = count(trial, n)
        if m < n or (m == 1 and not T.solve_by_elimination(p)):
            p, n = trial, m
    # minimize
    order = list(range(len(p["clueLogic"])))
    rng.shuffle(order)
    keep = list(p["clueLogic"])
    for i in order:
        c = p["clueLogic"][i]
        if prof.get("start_with_is") and "is" in c:
            continue  # Hana's puzzles keep their one friendly giveaway
        trial = dict(p, clueLogic=[x for x in keep if x is not c])
        if count(trial) == 1 and T.solve_by_elimination(trial):
            keep = trial["clueLogic"]
    p["clueLogic"] = keep
    return p


# ---------- solving order (for clue order + hints) ----------

def trace(p):
    """Solve the way a kid works a grid: read the clues in order (giveaways
    first, then "not" clues, then links), marking every X each clue gives,
    and after each clue fill in anything that's now the only choice left.
    Each newly certain answer is credited to the clue just read.
    Returns [(grid, char, col, clue_index|None)]."""
    chars = [c["id"] for c in p["characters"]]
    cand = [{ch: {c["id"] for c in g["cols"]} for ch in chars} for g in p["grids"]]
    rank = {"is": 0, "not": 1, "link": 2, "notlink": 3}
    order = sorted(range(len(p["clueLogic"])), key=lambda i: rank[next(iter(p["clueLogic"][i]))])
    known, events = set(), []

    def size():
        return sum(len(v) for gc in cand for v in gc.values())

    def note(src):
        for gi, gc in enumerate(cand):
            for ch in chars:
                if len(gc[ch]) == 1 and (gi, ch) not in known:
                    known.add((gi, ch))
                    events.append((gi, ch, next(iter(gc[ch])), src))

    progress = True
    while progress and len(known) < len(chars) * len(cand):
        progress = False
        for ci in order:
            before = size()
            _apply(dict(p, clueLogic=[p["clueLogic"][ci]]), cand, chars)
            while True:
                b2 = size()
                _grid_rules(cand, chars)
                if size() == b2:
                    break
            if size() < before:
                progress = True
                note(ci)
    return events


def _grid_rules_once(cand, chars, single_only=False):
    for gc in cand:
        for ch in chars:
            if len(gc[ch]) == 1:
                (col,) = gc[ch]
                for o in chars:
                    if o != ch: gc[o].discard(col)


def _apply(p, cand, chars):
    for l in p["clueLogic"]:
        k, a = next(iter(l.items()))
        if k == "is":
            cand[a[0]][a[1]] &= {a[2]}
        elif k == "not":
            cand[a[0]][a[1]] -= set(a[2])
        else:
            g1, c1, g2, c2 = a
            for ch in chars:
                if k == "link":
                    if c1 not in cand[g1][ch]: cand[g2][ch].discard(c2)
                    if c2 not in cand[g2][ch]: cand[g1][ch].discard(c1)
                    if cand[g1][ch] == {c1}: cand[g2][ch] &= {c2}
                    if cand[g2][ch] == {c2}: cand[g1][ch] &= {c1}
                else:
                    if cand[g1][ch] == {c1}: cand[g2][ch].discard(c2)
                    if cand[g2][ch] == {c2}: cand[g1][ch].discard(c1)


def _grid_rules(cand, chars):
    for gc in cand:
        for ch in chars:
            if len(gc[ch]) == 1:
                (col,) = gc[ch]
                for o in chars:
                    if o != ch: gc[o].discard(col)
        for col in set().union(*gc.values()):
            owners = [ch for ch in chars if col in gc[ch]]
            if len(owners) == 1:
                gc[owners[0]] &= {col}


# ---------- wording ----------

def phrase(spec, gi, col_id):
    g = spec["grids"][gi]
    col = next(c for c in g["cols"] if c["id"] == col_id)
    return col.get("say") or g.get("item", "{x}").format(x=col["label"])


def join_or(items):
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + (", or " if len(items) > 2 else " or ") + items[-1]


def clue_text(spec, l):
    k, a = next(iter(l.items()))
    name = lambda cid: next(c["label"] for c in spec["characters"] if c["id"] == cid)
    G = spec["grids"]
    if k == "is":
        return f"{name(a[1])} {G[a[0]]['pos'].format(i=phrase(spec, a[0], a[2]))}."
    if k == "not":
        colorder = [c["id"] for c in G[a[0]]["cols"]]
        items = sorted(a[2], key=colorder.index)
        return f"{name(a[1])} {G[a[0]]['neg'].format(i=join_or([phrase(spec, a[0], c) for c in items]))}."
    who = "Whoever " + G[a[0]]["pos"].format(i=phrase(spec, a[0], a[1]))
    tmpl = G[a[2]]["pos" if k == "link" else "neg"]
    return f"{who} {tmpl.format(i=phrase(spec, a[2], a[3]))}."


def poss(name):
    return name + ("'" if name.endswith("s") else "'s")


def hints(spec, p, events, order):
    name = lambda cid: next(c["label"] for c in spec["characters"] if c["id"] == cid)
    num = {old: new + 1 for new, old in enumerate(order)}
    out, seen_src = [], set()
    for gi, ch, col, src in events:
        noun = spec["grids"][gi].get("noun", spec["grids"][gi]["colCategory"])
        if src is not None and src in seen_src:
            out.append(f"Now only one {noun} is left for {name(ch)}.")
            continue
        if src is None:
            out.append(f"Only one {noun} is left for {name(ch)} -- everything else is taken.")
            continue
        seen_src.add(src)
        kind, a = next(iter(p["clueLogic"][src].items()))
        if kind in ("is", "not"):
            ch, noun = a[1], spec["grids"][a[0]].get("noun", spec["grids"][a[0]]["colCategory"])
        n = num[src]
        if kind == "is":
            out.append(f"Clue {n} tells you {poss(name(ch))} {noun} right away -- start there!")
        elif kind == "not":
            out.append(f"Clue {n} crosses off some choices for {name(ch)}. With what's already taken, only one {noun} is left.")
        elif kind == "link":
            out.append(f"Clue {n} links {phrase(spec, a[0], a[1])} with {phrase(spec, a[2], a[3])}. Use what you already know about {name(ch)}.")
        else:
            out.append(f"Clue {n} says {phrase(spec, a[0], a[1])} and {phrase(spec, a[2], a[3])} don't go together. That rules something out for {name(ch)}.")
    # drop back-to-back "now only one left" lines beyond the first, keep it short
    trimmed = []
    for h in out:
        if h.startswith("Now only one") and trimmed and trimmed[-1].startswith("Now only one"):
            continue
        trimmed.append(h)
    out = trimmed
    if len(out) > 7:
        out = out[:6] + ["Keep going! Every row gets exactly one check, so fill in whatever is left over."]
    return out


def main():
    spec = json.load(open(sys.argv[1]))
    import hashlib
    seed = (int(sys.argv[sys.argv.index("--seed") + 1]) if "--seed" in sys.argv
            else int(hashlib.sha256(spec["id"].encode()).hexdigest()[:8], 16))
    for attempt in range(20):  # a dead-end draw just tries the next seed
        try:
            p = build(spec, seed + attempt)
            seed += attempt
            break
        except RuntimeError:
            continue
    else:
        sys.exit("could not build a puzzle from this spec")
    events = trace(p)
    first_use = {}
    for i, (_, _, _, src) in enumerate(events):
        if src is not None and src not in first_use:
            first_use[src] = i
    order = sorted(range(len(p["clueLogic"])), key=lambda i: (first_use.get(i, 99), i))
    out = {k: spec[k] for k in ("id", "kid", "theme", "title", "intro")}
    out["characters"] = spec["characters"]
    out["grids"] = [{"colCategory": g["colCategory"], "cols": [{k: v for k, v in c.items() if k != "say"} for c in g["cols"]], "solution": s["solution"]}
                    for g, s in zip(spec["grids"], p["grids"])]
    out["clues"] = [clue_text(spec, p["clueLogic"][i]) for i in order]
    out["clueLogic"] = [p["clueLogic"][i] for i in order]
    out["hints"] = hints(spec, p, events, order)
    out["_seed"] = seed
    json.dump(out, sys.stdout, indent=2, ensure_ascii=False)
    print()


if __name__ == "__main__":
    main()
