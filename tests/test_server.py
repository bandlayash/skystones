import asyncio, json, os, random, struct, sys, time, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import rules, server


class Peer:
    async def open(self, port, headers="", path="/ws"):
        self.r, self.w = await asyncio.open_connection("127.0.0.1", port)
        self.w.write(f"GET {path} HTTP/1.1\r\nHost: localhost:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                     f"Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n{headers}\r\n".encode())
        self.head = (await self.r.readuntil(b"\r\n\r\n")).decode()
        return self

    def raw(self, data, op=1, fin=0x80):
        mask, n = os.urandom(4), len(data)
        head = bytes([fin | op]) + (bytes([0x80 | n]) if n < 126 else bytes([0xFE]) + struct.pack(">H", n))
        self.w.write(head + mask + bytes(c ^ mask[i % 4] for i, c in enumerate(data)))

    def send(self, **m):
        self.raw(json.dumps(m).encode())

    async def get(self, kind):
        while True:
            a, n = await asyncio.wait_for(self.r.readexactly(2), 3)
            if n == 126: n = struct.unpack(">H", await self.r.readexactly(2))[0]
            data = await self.r.readexactly(n)
            if a & 15 == 8: raise ConnectionError("closed")
            if a & 15 == 1:
                m = json.loads(data)
                if m["t"] == kind: return m


class Net(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.game = server.Game(["http://10.0.0.5:8000"])
        self.srv = server.Server(self.game, trust_proxy=1)
        self.listener = await asyncio.start_server(self.srv.connection, "127.0.0.1", 0, limit=16384)
        self.port = self.listener.sockets[0].getsockname()[1]
        self.peers = []

    async def asyncTearDown(self):
        for p in self.peers: p.w.close()
        self.listener.close()
        await asyncio.sleep(0.05)

    async def peer(self, ip=None):
        p = await Peer().open(self.port, f"X-Forwarded-For: {ip}\r\n" if ip else "")
        self.peers.append(p)
        return p

    async def table(self, **opts):
        a, b = await self.peer(), await self.peer()
        a.send(t="create", name="Ada", sheet="broadside", **opts)
        room = await a.get("room"); ta = (room, )
        b.send(t="join", code=room["code"].lower(), name="Bo")
        return a, b, await a.get("room"), await b.get("room")

    async def test_handshake(self):
        p = await self.peer()
        self.assertIn("s3pPLMBiTxaQ9kYGzzhZRbK+xOo=", p.head)
        self.assertEqual((await p.get("hello"))["origins"], ["http://10.0.0.5:8000"])

    async def test_foreign_page_refused(self):
        p = await Peer().open(self.port, "Origin: https://evil.example\r\n"); self.peers.append(p)
        self.assertIn("403", p.head)

    async def test_full_game_and_rematch(self):
        a, b, va, vb = await self.table()
        self.assertEqual((va["you"], vb["you"], va["status"]), (0, 1, "playing"))
        s = va["state"]
        while not s["over"]:
            who, other = (a, b) if s["turn"] == 0 else (b, a)
            opts = [(sl, 0, c) for sl in range(6) for c in range(9) if rules.legal(s, sl, 0, c)]
            sl, r, c = random.choice(opts)
            other.send(t="move", slot=0, rot=0, cell=c, seq=s["seq"])       # out of turn: ignored
            who.send(t="move", slot=sl, rot=r, cell=c, seq=s["seq"])
            ma, mb = await a.get("move"), await b.get("move")
            self.assertEqual(ma, mb); self.assertEqual(ma["move"], {"slot": sl, "rot": r, "cell": c})
            s = ma["state"]
        self.assertEqual(ma["status"], "over"); self.assertEqual(sum(ma["score"]), 1)
        a.send(t="rematch"); self.assertEqual((await b.get("votes"))["votes"], [0])
        b.send(t="rematch"); n = await a.get("room")
        self.assertEqual(n["status"], "playing"); self.assertNotEqual(n["state"]["first"], va["state"]["first"])

    async def test_illegal_move_resyncs(self):
        a, b, va, _ = await self.table()
        who = a if va["state"]["turn"] == 0 else b
        who.send(t="move", slot=99, rot=0, cell=0, seq=0)
        self.assertEqual((await who.get("room"))["state"]["seq"], 0)

    async def test_resume_after_drop(self):
        a = await self.peer(); a.send(t="create", name="Ada", sheet="varnish")
        seat = await a.get("seat"); b = await self.peer(); b.send(t="join", code=seat["code"], name="Bo")
        await b.get("room"); a.w.close()
        self.assertFalse((await b.get("presence"))["here"])
        c = await self.peer(); c.send(t="resume", code=seat["code"], token="wrong")
        self.assertEqual((await c.get("refused"))["why"], "missing")
        c.send(t="resume", code=seat["code"], token=seat["token"])
        self.assertEqual((await c.get("room"))["you"], 0); self.assertTrue((await b.get("presence"))["here"])

    async def test_third_player_and_leaving(self):
        a, b, va, _ = await self.table(); c = await self.peer()
        c.send(t="join", code=va["code"], name="Cy"); self.assertEqual((await c.get("refused"))["why"], "taken")
        b.send(t="leave"); self.assertEqual((await a.get("closed"))["who"], "Bo"); self.assertEqual(self.game.rooms, {})

    async def test_nearby_only_same_network_and_only_when_shown(self):
        host, near, far = await self.peer("9.9.9.9"), await self.peer("9.9.9.9"), await self.peer("8.8.8.8")
        for p in (near, far): p.send(t="nearby", on=True); self.assertEqual((await p.get("nearby"))["rooms"], [])
        host.send(t="create", name="Pat", sheet="pinwheel", nearby=False); await host.get("room")
        host.send(t="create", name="Pat", sheet="pinwheel", nearby=True); room = await host.get("room")
        while not (rooms := (await near.get("nearby"))["rooms"]): pass
        self.assertEqual([r["code"] for r in rooms], [room["code"]])
        far.send(t="nearby", on=True); self.assertEqual((await far.get("nearby"))["rooms"], [])
        near.send(t="join", code=room["code"], name="Q"); await near.get("room")
        far.send(t="join", code="ZZZZZ"); await far.get("refused")

    async def test_code_guessing_slows_down(self):
        p = await self.peer("7.7.7.7")
        for _ in range(16): p.send(t="join", code="AAAAA")
        self.assertEqual([(await p.get("refused"))["why"] for _ in range(16)][-1], "slow")

    async def test_bad_input_survives(self):
        p = await self.peer(); await p.get("hello")
        for junk in (b"", b"{", b"[]", b"3", b'{"t":5}', b'{"t":"handle"}', b'{"t":"create","sheet":[]}', b'{"t":"join","code":{}}', b"[" * 3000):
            p.raw(junk)
        p.raw(b'{"t":"nea', fin=0); p.raw(b"hi", op=9); p.raw(b'rby","on":true}', op=0)
        self.assertEqual((await p.get("nearby"))["rooms"], [])
        p.raw(b"x" * 5000)
        with self.assertRaises((ConnectionError, asyncio.IncompleteReadError)): await p.get("never")

    async def test_static_and_traversal(self):
        async def fetch(path):
            r, w = await asyncio.open_connection("127.0.0.1", self.port)
            w.write(f"GET {path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n".encode()); d = await r.read(); w.close(); return d
        self.assertIn(b"200 OK", await fetch("/data.json"))
        for bad in ("/../server.py", "/%2e%2e/server.py", "//etc/hosts", "/..%2f..%2frules.py", "/%00", "/js"):
            self.assertIn(b"404", (await fetch(bad))[:20], bad)

    async def test_sweep_ends_abandoned_game(self):
        a, b, va, _ = await self.table(); b.w.close(); await a.get("presence")
        self.game.rooms[va["code"]].seats[1].away_since = time.monotonic() - 999
        self.game.sweep(); self.assertEqual((await a.get("closed"))["who"], "Bo")

    async def ranked(self, ra=1200, rb=1200):
        a, b = await self.peer(), await self.peer()
        for p, r in ((a, ra), (b, rb)):
            p.send(t="queue", name=f"P{r}", card={"rating": r, "games": 3, "id": f"id{id(p)}"}); await p.get("queued")
        return a, b

    async def test_ranked_match_plays_once(self):
        a, b = await self.ranked(1200, 1300)
        self.assertTrue((sa := await a.get("seat"))["ranked"]); va, vb = await a.get("room"), await b.get("room")
        self.assertEqual((va["you"], vb["you"], va["ownSets"], va["nearby"]), (0, 1, True, False))
        self.assertEqual(va["ranked"], [{"rating": 1200, "games": 3}, {"rating": 1300, "games": 3}])
        self.assertTrue(44000 < va["clock"] <= 45000); self.assertEqual(self.game.queue, {})
        s = va["state"]
        while not s["over"]:
            sl, c = next((sl, c) for sl in range(5) for c in range(9) if rules.legal(s, sl, 0, c))
            (a if s["turn"] == 0 else b).send(t="move", slot=sl, rot=0, cell=c, seq=s["seq"])
            m = await a.get("move"); s = m["state"]
        self.assertIsNone(m["clock"])
        a.send(t="rematch"); b.send(t="rematch"); a.send(t="leave")
        self.assertEqual((await b.get("closed"))["lost"], 0)
        self.assertEqual((self.game.rooms, self.game.ended), ({}, {}))      # finished matches aren't forfeits

    async def test_ranked_asking_twice_keeps_the_match(self):
        a, b = await self.ranked(); v = await b.get("room")
        b.send(t="queue", name="B", card={"rating": 1200, "games": 0, "id": "b"}); await asyncio.sleep(0.1)
        self.assertEqual((list(self.game.rooms), self.game.queue), ([v["code"]], {}))

    async def test_ranked_search_widens(self):
        a, b = await self.ranked(1200, 1500)
        self.assertEqual(len(self.game.queue), 2)
        next(iter(self.game.queue.values())).since -= 6; self.game.pulse()
        self.assertEqual(len(self.game.queue), 2)
        next(iter(self.game.queue.values())).since -= 3; self.game.pulse()
        self.assertEqual((await a.get("room"))["code"], (await b.get("room"))["code"])

    async def test_ranked_picks_nearest_and_never_yourself(self):
        ps = [await self.peer() for _ in range(4)]
        for p, r, who in zip(ps, (1200, 1200, 1600, 1250), ("me", "me", "far", "near")):
            p.send(t="queue", name=who, card={"rating": r, "games": 0, "id": who}); await p.get("queued")
        self.assertEqual([x["name"] for x in (await ps[0].get("room"))["players"]], ["me", "near"])
        self.assertEqual(sorted(w.name for w in self.game.queue.values()), ["far", "me"])
        ps[1].send(t="unqueue"); ps[2].w.close(); await asyncio.sleep(0.1)
        self.assertEqual(self.game.queue, {})

    async def test_ranked_clock_runs_out(self):
        a, b = await self.ranked(); v = await a.get("room"); room = self.game.rooms[v["code"]]
        room.turn_at -= 46; self.game.pulse(); self.assertIn(v["code"], self.game.rooms)
        room.turn_at -= 2; self.game.pulse()
        for p in (a, b):
            m = await p.get("closed"); self.assertEqual((m["lost"], m["why"], m["code"]), (v["state"]["turn"], "time", v["code"]))

    async def test_ranked_forfeit_reaches_an_offline_player(self):
        a, b = await self.ranked(); seat = await b.get("seat"); await b.get("room"); b.w.close(); await a.get("presence")
        a.send(t="leave"); await asyncio.sleep(0.1)
        c = await self.peer(); c.send(t="resume", code=seat["code"], token="wrong"); await c.get("refused")
        c.send(t="resume", code=seat["code"], token=seat["token"]); m = await c.get("closed")
        self.assertEqual((m["lost"], m["why"]), (0, "left"))

    async def test_ranked_absence_loses_after_a_minute(self):
        a, b = await self.ranked(); v = await a.get("room"); b.w.close(); await a.get("presence")
        gone = self.game.rooms[v["code"]].seats[1]
        gone.away_since -= 58; self.game.sweep(); self.assertIn(v["code"], self.game.rooms)
        gone.away_since -= 3; self.game.sweep()
        self.assertEqual({k: x for k, x in (await a.get("closed")).items() if k in ("lost", "why")}, {"lost": 1, "why": "away"})

    async def test_ranked_bad_cards(self):
        p = await self.peer()
        for card in (None, [], "x", {"rating": True}, {"rating": 1e9, "id": {}}, {"rating": 10**30, "games": "9", "id": "z" * 99}):
            p.send(t="queue", name=None, card=card, set=[[]]); await p.get("queued")
        self.assertEqual(next(iter(self.game.queue.values())).card, {"rating": 4000, "games": 0, "id": "z" * 32})

    def test_networks(self):
        n = server.network_of
        self.assertEqual({n("192.168.1.4"), n("::ffff:10.0.0.2"), n("127.0.0.1"), n("fe80::1%en0")}, {"lan"})
        self.assertEqual(n("2001:4860:1:2:aaaa::1"), n("2001:4860:1:2:bbbb::9")); self.assertNotEqual(n("1.1.1.1"), n("1.1.1.2"))


if __name__ == "__main__":
    unittest.main()
