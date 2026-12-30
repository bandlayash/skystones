"""Rules of Skystones (Unofficial) for the server. public/js/engine.js is the same logic for the browser."""
import json
import random
from pathlib import Path

DATA = json.loads((Path(__file__).parent / "public" / "data.json").read_text("utf-8"))
BLOCKS = {b["id"]: b["sides"] for b in DATA["blocks"]}
SHEETS = {s["id"]: s for s in DATA["sheets"]}
HAND, BUDGET = DATA["hand"], DATA["budget"]


def set_cost(ids):
    return sum(sum(BLOCKS[i]) for i in ids)


def valid_set(ids):
    return (isinstance(ids, list) and len(ids) == HAND and all(isinstance(i, str) and i in BLOCKS for i in ids)
            and len(set(ids)) == HAND and set_cost(ids) <= BUDGET)


def random_set():
    while True:
        ids = random.sample(list(BLOCKS), HAND)
        if BUDGET - 2 <= set_cost(ids) <= BUDGET:
            return ids


def deal():
    while True:
        ids = random.sample(list(BLOCKS), HAND * 2)
        a, b = ids[:HAND], ids[HAND:]
        if set_cost(a) == set_cost(b):
            return [a, b]


def new_game(sheet, hands, first=0):
    rows, turns = SHEETS[sheet]["rows"], SHEETS[sheet]["turns"]  # turns: [who starts, who follows]
    return {
        "sheet": sheet, "w": len(rows[0]), "h": len(rows), "kinds": "".join(rows),
        "board": [None] * (len(rows) * len(rows[0])),
        "hands": [[{"b": b, "used": False} for b in h] for h in hands],
        "turns": turns[::-1] if first else turns[:], "turn": first, "first": first, "seq": 0, "over": False,
    }


def neighbour(s, cell, d):
    x = cell % s["w"] + (0, 1, 0, -1)[d]
    y = cell // s["w"] + (-1, 0, 1, 0)[d]
    return y * s["w"] + x if 0 <= x < s["w"] and 0 <= y < s["h"] else -1


def edges(s, cell, block, rot):
    plus = 1 if s["kinds"][cell] == "w" else 0
    return [BLOCKS[block][(d - rot) % 4] + plus for d in range(4)]


def captures(s, cell, block, rot, owner):
    mine, out = edges(s, cell, block, rot), []
    for d in range(4):
        n = neighbour(s, cell, d)
        t = s["board"][n] if n >= 0 else None
        if not t or t["o"] == owner or s["kinds"][n] == "v":
            continue
        if mine[d] > edges(s, n, t["b"], t["r"])[(d + 2) % 4]:
            out.append({"cell": n, "dir": d})
    return out


def legal(s, slot, rot, cell):
    if s["over"] or any(type(v) is not int for v in (slot, rot, cell)):
        return False
    hand = s["hands"][s["turn"]]
    return (0 <= slot < len(hand) and not hand[slot]["used"] and 0 <= rot <= min(3, s["turns"][s["turn"]])
            and 0 <= cell < len(s["board"]) and s["board"][cell] is None and s["kinds"][cell] != "#")


def play(s, slot, rot, cell):
    if not legal(s, slot, rot, cell):
        raise ValueError("illegal move")
    me = s["turn"]
    h = s["hands"][me][slot]
    taken = captures(s, cell, h["b"], rot, me)
    s["board"][cell] = {"b": h["b"], "r": rot, "o": me}
    h["used"] = True
    s["turns"][me] -= rot
    for t in taken:
        s["board"][t["cell"]]["o"] = me
    s["seq"] += 1
    s["turn"] = 1 - me
    s["over"] = all(c or k == "#" for c, k in zip(s["board"], s["kinds"]))
    return taken


def score(s):
    return [sum(1 for c in s["board"] if c and c["o"] == p) for p in (0, 1)]


def winner(s):
    """0 or 1, or -1 for a draw. Unspent quarter-turns settle a level count."""
    a, b = zip(score(s), s["turns"])
    return -1 if a == b else 0 if a > b else 1
