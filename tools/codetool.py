#!/usr/bin/env python3
"""Check every Secret Paws note (added 2026-12-20).

    python3 tools/codetool.py            # checks codes/content.json
    python3 tools/codetool.py --show     # also prints each coded note

A note is plain text + cipher settings; the app computes the coded text, so
this checks the settings and the promises the note makes:
  - text is only A-Z, spaces and simple punctuation
  - shift is 1-25; a substitution key is a full A-Z shuffle that never maps a
    letter to itself; "given" letters really appear in the note
  - key hints are true ("starts with HI", "sign my notes SWEET POTATO", riddles)
  - a "crib" word really appears in the note
  - Hana's notes stay short and use only the decoder wheel (shift)
  - every sender is a known character; ids are unique; dates are real dates
  - mail (v1.1): letters from friends store only plain text; the game writes
    each one in the newest code the kid has learned (codes/mail.js). So every
    letter is checked in EVERY level's mail style, using mail.js itself via node.
"""
import datetime, json, os, re, string, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = string.ascii_uppercase
SENDERS = {"panda", "red-panda", "sweet-potato", "white-fluffers", "fox", "koala", "otter", "rabbit",
           "whiskers", "luna", "bella", "mushroom"}
RIDDLES = {"how many legs a cat has": 4, "how many days are in a week": 7, "how many colors are in a rainbow": 7,
           "how many legs a spider has": 8, "how many fingers are on two hands": 10, "how many months are in a year": 12}


def encode(plain, cipher):
    out = []
    for ch in plain:
        if ch not in A:
            out.append(ch)
        elif cipher["type"] == "shift":
            out.append(A[(A.index(ch) + cipher["shift"]) % 26])
        else:
            out.append(cipher["key"][A.index(ch)])
    return "".join(out)


def decode(code, cipher):
    if cipher["type"] == "shift":
        return encode(code, {"type": "shift", "shift": -cipher["shift"]})
    inv = {c: A[i] for i, c in enumerate(cipher["key"])}
    return "".join(inv.get(ch, ch) for ch in code)


def check_note(n, kid, where, problems):
    p = lambda msg: problems.append(f"{where} {n.get('id')}: {msg}")
    plain, c = n["plain"], n["cipher"]
    if not re.fullmatch(r"[A-Z ,.!?'\-]+", plain): p("text has characters other than A-Z, spaces, , . ! ? ' -")
    if n["from"] not in SENDERS: p(f"unknown sender {n['from']}")
    if not n.get("after"): p("missing the sender's reply line ('after')")
    if c["type"] == "shift":
        if not 1 <= c["shift"] <= 25: p("shift must be 1-25")
        if "wheelStart" in c and c["wheelStart"] not in range(26): p("wheelStart must be 0-25")
    elif c["type"] == "sub":
        k = c["key"]
        if sorted(k) != list(A): p("substitution key is not a full A-Z shuffle")
        if any(k[i] == A[i] for i in range(26)): p("substitution key maps a letter to itself")
        for g in c.get("given", []):
            if g not in plain: p(f"given letter {g} isn't in the note")
        if kid == "hana": p("Hana's notes use the decoder wheel (shift) only")
    else:
        p(f"unknown cipher {c['type']}")
    if decode(encode(plain, c), c) != plain: p("doesn't decode back to its plain text")
    hint = (c.get("keyHint") or "").lower()
    m = re.search(r"starts with ([A-Z' ]+)\.", c.get("keyHint", ""))
    if m and not plain.startswith(m.group(1).strip()): p(f"hint says it starts with {m.group(1)!r}")
    m = re.search(r"sign my notes ([A-Z' ]+)\.", c.get("keyHint", ""))
    if m and not plain.endswith(m.group(1).strip()): p(f"hint says it's signed {m.group(1)!r}")
    if "starts with your name" in hint and not plain.startswith(kid.upper()): p("hint says it starts with her name")
    for r, val in RIDDLES.items():
        if r in hint and c.get("shift") != val: p(f"riddle answer is {val} but the key is {c.get('shift')}")
    if c.get("keyHidden") and not c.get("keyHint"): p("hidden key needs a keyHint")
    if n.get("crib") and n["crib"] not in plain.split() and n["crib"] not in plain: p(f"crib word {n['crib']} isn't in the note")
    if kid == "hana" and len(plain) > 24: p(f"too long for Hana ({len(plain)} characters)")


def mail_cipher(note, style, level_id):
    """Ask codes/mail.js (the game's own code) how this letter is written in this style."""
    js = ("import('./codes/mail.js').then(m => process.stdout.write(JSON.stringify("
          "m.mailCipher(JSON.parse(process.argv[1]), JSON.parse(process.argv[2]), process.argv[3]))))")
    out = subprocess.run(["node", "--input-type=module", "-e", js, json.dumps(note), json.dumps(style), level_id],
                         cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def main():
    content = json.load(open(os.path.join(ROOT, "codes", "content.json")))
    problems, ids, count = [], set(), 0
    for kid in ("hana", "perry"):
        for lv in content[kid]["levels"]:
            for n in lv["notes"]:
                check_note(n, kid, f"{kid} {lv['id']}", problems); count += 1
                if n["id"] in ids: problems.append(f"duplicate id {n['id']}")
                ids.add(n["id"])
                if "--show" in sys.argv: print(f"{n['id']:8} {encode(n['plain'], n['cipher'])}  =  {n['plain']}")
        styles = [(lv["id"], lv.get("mail")) for lv in content[kid]["levels"]]
        for lid, st in styles:
            if not st: problems.append(f"{kid} level {lid}: missing its mail style")
        for date, n in content[kid]["deliveries"].items():
            try: datetime.date.fromisoformat(date)
            except ValueError: problems.append(f"bad date {date}")
            if "cipher" in n: problems.append(f"{kid} delivery {date}: mail stores plain text only (no cipher)")
            if n["id"] in ids: problems.append(f"duplicate id {n['id']}")
            ids.add(n["id"])
            for lid, st in styles:
                if not st: continue
                made = mail_cipher(n, st, lid)
                v = dict(n, cipher=made["cipher"], **({"crib": made["crib"]} if made.get("crib") else {}))
                check_note(v, kid, f"{kid} delivery {date} as {lid} code", problems); count += 1
                if "--show" in sys.argv: print(f"{n['id']:8} [{lid}] {encode(n['plain'], v['cipher'])}  =  {n['plain']}")
        if not content[kid].get("welcome", {}).get("lines"): problems.append(f"{kid}: missing welcome note")
    for pr in problems: print("FAIL:", pr)
    print(f"{count} notes checked, {len(problems)} problems")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
