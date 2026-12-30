"""Rules of Skystones (Unofficial), following Skylanders: Giants, for the server.
public/js/engine.js is the same logic for the browser; tests/playouts.mjs checks they agree.
"""
import json
import random
from pathlib import Path

DATA = json.loads((Path(__file__).parent / "public" / "data.json").read_text("utf-8"))
BLOCKS = {b["id"]: b["sides"] for b in DATA["blocks"]}
ELEMENTS = {b["id"]: b.get("element", "none") for b in DATA["blocks"]}
SHEETS = {s["id"]: s for s in DATA["sheets"]}
HAND, BUDGET = DATA["hand"], DATA.get("budget", 0)
ELEMENT_KEYS = {"a": "air", "e": "earth", "f": "fire", "l": "life", "m": "magic", "t": "tech", "u": "undead", "w": "water"}
BLOCK = "#"


def set_cost(ids):
    return sum(sum(BLOCKS[i]) for i in ids)


def valid_set(ids):
    return (isinstance(ids, list) and len(ids) == HAND and all(isinstance(i, str) and i in BLOCKS for i in ids)
            and len(set(ids)) == HAND)


def random_set():
    return random.sample(list(BLOCKS), HAND)


def deal():
    ids = random.sample(list(BLOCKS), HAND * 2)
    return [ids[:HAND], ids[HAND:]]


def new_game(sheet, hands, first=None):
    sheet_data = SHEETS[sheet]
    rows = sheet_data["rows"]
    if not isinstance(first, int) or isinstance(first, bool) or first not in (0, 1):
        seat = sheet_data.get("first", 1)
        first = seat if seat in (0, 1) else 1
    return {
        "sheet": sheet, "w": len(rows[0]), "h": len(rows), "kinds": "".join(rows),
        "board": [None] * (len(rows) * len(rows[0])),
        "hands": [[{"b": b, "used": False} for b in h] for h in hands],
        "turn": first, "first": first, "seq": 0, "over": False,
    }


def neighbour(s, cell, d):
    x = cell % s["w"] + (0, 1, 0, -1)[d]
    y = cell // s["w"] + (-1, 0, 1, 0)[d]
    return y * s["w"] + x if 0 <= x < s["w"] and 0 <= y < s["h"] else -1


def breaks(s, cell, block):
    key = s["kinds"][cell]
    el = ELEMENT_KEYS.get(key)
    return bool(el) and ELEMENTS[block] != el


def edges(s, cell, block, rot=0):
    return list(BLOCKS[block])


def captures(s, cell, block, rot, owner):
    mine, out = BLOCKS[block], []
    if breaks(s, cell, block):
        return out
    for d in range(4):
        n = neighbour(s, cell, d)
        t = s["board"][n] if n >= 0 else None
        if not t or t.get("o") is None or t["o"] == owner:
            continue
        if mine[d] > BLOCKS[t["b"]][(d + 2) % 4]:
            out.append({"cell": n, "dir": d})
    return out


def legal(s, slot, rot, cell):
    if s["over"] or any(type(v) is not int for v in (slot, rot, cell)) or rot != 0:
        return False
    hand = s["hands"][s["turn"]]
    return (0 <= slot < len(hand) and not hand[slot]["used"] and 0 <= cell < len(s["board"])
            and s["board"][cell] is None and s["kinds"][cell] != BLOCK)


def play(s, slot, rot, cell):
    if not legal(s, slot, rot, cell):
        raise ValueError("illegal move")
    me = s["turn"]
    h = s["hands"][me][slot]
    h["used"] = True
    if breaks(s, cell, h["b"]):
        taken = []
        s["board"][cell] = {"block": True}
    else:
        taken = captures(s, cell, h["b"], rot, me)
        s["board"][cell] = {"b": h["b"], "o": me}
        for t in taken:
            s["board"][t["cell"]]["o"] = me
    s["seq"] += 1
    s["turn"] = 1 - me
    s["over"] = all(c or k == BLOCK for c, k in zip(s["board"], s["kinds"]))
    return taken


def score(s):
    return [sum(1 for c in s["board"] if c and c.get("o") == p) for p in (0, 1)]


def winner(s):
    """0 or 1, or -1 for a draw."""
    a, b = score(s)
    return -1 if a == b else 0 if a > b else 1
