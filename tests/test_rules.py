import json, re, subprocess, sys, unittest
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import rules, server
JSC = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc")


def put(s, cell, block, owner):
    s["board"][cell] = {"b": block, "o": owner}


class Rules(unittest.TestCase):
    def game(self, sheet="broadside", mine=("hare", "carp", "wasp", "owl", "toad"),
             theirs=("fox", "cat", "crab", "moth", "bear"), first=0):
        return rules.new_game(sheet, [list(mine), list(theirs)], first)

    def test_stronger_edge_takes_and_tie_does_not(self):
        s = self.game(); put(s, 1, "toad", 1)             # Trog Wanderer south = 1
        self.assertEqual(rules.captures(s, 4, "owl", 0, 0), [{"cell": 1, "dir": 0}])  # 2 beats 1
        self.assertEqual(rules.captures(s, 4, "hare", 0, 0), [])                       # 1 ties 1
        self.assertEqual(rules.captures(s, 4, "cat", 0, 0), [])                        # 1 ties 1

    def test_giants_rules_play_takes_claimed_stones(self):
        s = self.game(); put(s, 1, "toad", 1)
        taken = rules.play(s, 3, 0, 4)                     # place owl (top 2) under toad (south 1)
        self.assertEqual(taken, [{"cell": 1, "dir": 0}])
        self.assertEqual(s["board"][4], {"b": "owl", "o": 0})
        self.assertEqual(s["board"][1]["o"], 0)            # claimed stone flips to the attacker
        self.assertEqual(s["turn"], 1)

    def test_elemental_square_breaks_a_mismatched_stone(self):
        s = self.game("inkwells"); put(s, 1, "fox", 1)     # Enfuego Chompy (Fire) beside centre
        taken = rules.play(s, 0, 0, 4)                     # Dragonet (Air) on the Fire square
        self.assertEqual(taken, [])
        self.assertEqual(s["board"][4], {"block": True})
        self.assertEqual(s["board"][1]["o"], 1)            # a breaking stone takes nothing
        self.assertEqual(rules.score(s), [0, 1])
        s2 = self.game("inkwells"); put(s2, 1, "toad", 1)
        taken = rules.play(s2, 2, 0, 4)                    # Boom Fiend (Fire) matches the square
        self.assertEqual(taken, [{"cell": 1, "dir": 0}])
        self.assertEqual(s2["board"][4], {"b": "wasp", "o": 0})

    def test_blocked_squares_and_board_full(self):
        s = self.game("pinwheel")                          # blocks at 0 and 8
        self.assertFalse(rules.legal(s, 0, 0, 0))
        self.assertTrue(rules.legal(s, 0, 0, 1))
        s = rules.new_game("inkwells", [["hare"] * 5, ["wasp"] * 5], 0)
        rules.play(s, 0, 0, 4)                             # breaks -> becomes a block
        self.assertTrue(rules.legal(s, 0, 0, 0))
        self.assertEqual(rules.edges(s, 4, "hare", 0), [1, 3, 2, 2])

    def test_no_rotating_stones(self):
        s = self.game()
        self.assertTrue(rules.legal(s, 0, 0, 0))
        self.assertFalse(rules.legal(s, 0, 1, 0))
        self.assertFalse(rules.legal(s, 0, 2, 0))
        self.assertFalse(rules.legal(s, 0, 3, 0))

    def test_turn_order_comes_from_the_board(self):
        self.assertEqual(rules.new_game("broadside", [["hare"] * 5, ["hare"] * 5])["first"], 1)
        self.assertEqual(rules.new_game("pinwheel", [["hare"] * 5, ["hare"] * 5])["first"], 0)
        self.assertEqual(rules.new_game("inkwells", [["hare"] * 5, ["hare"] * 5], 0)["first"], 0)

    def test_score_and_draw(self):
        s = self.game(); put(s, 0, "hare", 0); put(s, 1, "hare", 1)
        self.assertEqual(rules.score(s), [1, 1]); self.assertEqual(rules.winner(s), -1)
        put(s, 2, "hare", 0)
        self.assertEqual(rules.score(s), [2, 1]); self.assertEqual(rules.winner(s), 0)
        s["board"][2] = {"block": True}
        put(s, 3, "hare", 1)
        self.assertEqual(rules.score(s), [1, 2]); self.assertEqual(rules.winner(s), 1)

    def test_full_game_ends_with_board_filled(self):
        s = rules.new_game("broadside", [["hare", "owl", "toad", "wasp", "crab"], ["fox", "cat", "crab", "moth", "bear"]], 1)
        moves = 0
        while not s["over"]:
            slot = next(i for i, h in enumerate(s["hands"][s["turn"]]) if not h["used"])
            cell = next(c for c in range(9) if rules.legal(s, slot, 0, c))
            rules.play(s, slot, 0, cell); moves += 1
        self.assertEqual(moves, 9)
        self.assertEqual(sum(rules.score(s)), 9)
        self.assertGreaterEqual(rules.winner(s), -1)

    def test_illegal(self):
        s = self.game()
        for bad in [(0, 5, 0), (5, 0, 0), (0, 0, -1), (0, 0, 9), (0, 1, 0), (0, 0, "0"), (0, True, 0), (None, 0, 0)]:
            self.assertFalse(rules.legal(s, *bad), bad)

    def test_sets_and_hands(self):
        self.assertTrue(rules.valid_set(rules.random_set()))
        self.assertFalse(rules.valid_set(["hare"] * 5))
        self.assertFalse(rules.valid_set(["hare"] * 4))
        self.assertFalse(rules.valid_set(["hare", "hare", "owl", "toad", "wasp"]))
        self.assertFalse(rules.valid_set(["nope", "hare", "owl", "toad", "wasp"]))
        a, b = rules.deal()
        self.assertEqual((len(a), len(b), len(set(a + b))), (5, 5, 10))

    @unittest.skipUnless(JSC.exists(), "needs macOS JavaScriptCore")
    def test_browser_rules_match_server_rules(self):
        out = subprocess.run([str(JSC), "-m", "tests/playouts.mjs", "--", "parity"], cwd=ROOT, capture_output=True, text=True, check=True).stdout
        games = json.loads(out)
        self.assertEqual(len(games), 400)
        for g in games:
            s = rules.new_game(g["sheet"], g["hands"], g["first"])
            for step in g["log"]:
                m = step["move"]
                self.assertEqual(rules.play(s, m["slot"], m["rot"], m["cell"]), step["taken"])
                self.assertEqual(s, step["after"])
            self.assertEqual(rules.winner(s), g["winner"])

    def test_computer_hands_use_real_stones(self):
        app = (ROOT / "public/js/app.js").read_text("utf-8")
        decks = re.findall(r"\[('[^\]]*')\]", app.split("const AI_DECKS = [")[1].split("];")[0])
        self.assertEqual(len(decks), 3)
        for deck in decks:
            ids = re.findall(r"'([^']+)'", deck)
            self.assertEqual((len(ids), [i for i in ids if i not in rules.BLOCKS]), (5, []))

    @unittest.skipUnless(JSC.exists(), "needs macOS JavaScriptCore")
    def test_ratings(self):
        reach = json.dumps([server.reach(s) for s in (0, 0.999, 1, 30.5)])
        done = subprocess.run([str(JSC), "-m", "tests/ranked.mjs", "--", reach], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual((done.stdout + done.stderr).strip(), "ok")


if __name__ == "__main__":
    unittest.main()
