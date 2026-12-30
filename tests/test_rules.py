import json, subprocess, sys, unittest
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import rules
JSC = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc")


def put(s, cell, block, owner, rot=0):
    s["board"][cell] = {"b": block, "r": rot, "o": owner}


class Rules(unittest.TestCase):
    def game(self, sheet="broadside", mine=("hare", "carp", "wasp", "owl", "toad", "snail")):
        return rules.new_game(sheet, [list(mine), ["fox", "heron", "crab", "moth", "bear", "adder"]], 0)

    def test_stronger_edge_takes_and_tie_does_not(self):
        s = self.game(); put(s, 1, "toad", 1)             # Trog Wanderer south = 2
        self.assertEqual(rules.captures(s, 4, "drow-lance-master-3", 0, 0), [{"cell": 1, "dir": 0}])  # 3 beats 2
        self.assertEqual(rules.captures(s, 4, "owl", 0, 0), [])                                       # 2 ties 2

    def test_quarter_turn_moves_edges_clockwise_and_is_spent(self):
        s = self.game("pinwheel")
        self.assertEqual(rules.edges(s, 0, "hare", 1), [2, 1, 2, 3])
        rules.play(s, 0, 2, 0)
        self.assertEqual(s["turns"], [1, 2])
        rules.play(s, 0, 0, 1)
        self.assertFalse(rules.legal(s, 1, 2, 3)); self.assertTrue(rules.legal(s, 1, 1, 3))

    def test_turn_allowance_follows_who_starts_and_breaks_ties(self):
        s = rules.new_game("broadside", [["hare"] * 6] * 2, 1)
        self.assertEqual(s["turns"], [5, 1])
        put(s, 0, "hare", 0); put(s, 1, "hare", 1); self.assertEqual(rules.winner(s), 0)
        s["turns"] = [1, 1]; self.assertEqual(rules.winner(s), -1)

    def test_well_and_varnish(self):
        s = self.game("inkwells"); self.assertEqual(rules.edges(s, 2, "wasp", 0), [3, 3, 2, 2])
        s = self.game("varnish"); put(s, 5, "wasp", 1)
        self.assertEqual(rules.captures(s, 6, "crab", 0, 0), [])

    def test_illegal(self):
        s = self.game("pinwheel")
        for bad in [(0, 0, 2), (0, 0, -1), (0, 0, 16), (6, 0, 0), (-1, 0, 0), (0, 4, 0), (0, 0, "0"), (0, True, 0), (None, 0, 0)]:
            self.assertFalse(rules.legal(s, *bad), bad)

    def test_sets(self):
        self.assertTrue(rules.valid_set(rules.random_set()))
        self.assertFalse(rules.valid_set(["conquertron", "axecutioner", "chompy-bot-9000-6", "drow-lance-master-4", "arkeyan-jouster-5", "inhuman-shield-5"]))
        self.assertFalse(rules.valid_set(["hare"] * 6)); self.assertFalse(rules.valid_set([[]] * 6))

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


if __name__ == "__main__":
    unittest.main()
