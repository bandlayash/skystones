#!/usr/bin/env python3
"""Skystones (Unofficial) server: serves the game and runs multiplayer rooms. Standard library only (Python 3.9+).

    python3 server.py                 play on this machine and on your Wi-Fi
    python3 server.py --port 9000     use another port

Environment: PORT, HOST, and TRUST_PROXY=<number of proxies> when hosted behind a reverse proxy.
"""
import argparse
import asyncio
import base64
import contextlib
import hashlib
import ipaddress
import itertools
import json
import os
import random
import secrets
import socket
import struct
import time
import unicodedata
from collections import defaultdict, deque
from pathlib import Path
from urllib.parse import unquote, urlsplit

import rules

PUBLIC = (Path(__file__).parent / "public").resolve()
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
         ".png": "image/png", ".ttf": "font/ttf"}
SECURITY = (
    "Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
    "connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'\r\n"
    "X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\n")

CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ"  # no vowels, so codes never spell anything
CODE_LENGTH = 5
MAX_MESSAGE = 4096
MAX_ROOMS = 2000
MAX_CLIENTS = 4000
MAX_PER_ADDRESS = 200
LOBBY_GRACE = 600    # a host may leave the tab to send the invite
PLAY_GRACE = 120     # time to reconnect mid-game
OVER_GRACE = 300
RANKED_TURN = 45     # seconds to move in a ranked match (public/js/ranked.js shows the same)
RANKED_GRACE = 60    # time to reconnect to one
RANKED_MEMORY = 3600 # how long the result of a forfeited match is kept for a player who was offline
MAX_QUEUE = 500


class Closed(Exception):
    pass


# ---------------------------------------------------------------- websocket

class Socket:
    """The part of RFC 6455 this game needs."""

    def __init__(self, reader, writer):
        self.reader, self.writer = reader, writer
        self.alive = time.monotonic()
        self.open = True

    def _frame(self, op, data=b""):
        n = len(data)
        head = bytes([0x80 | op])
        head += bytes([n]) if n < 126 else b"\x7e" + struct.pack(">H", n) if n < 65536 else b"\x7f" + struct.pack(">Q", n)
        self.writer.write(head + data)

    def send(self, message):
        if not self.open:
            return
        if self.writer.transport.get_write_buffer_size() > 262144:  # peer stopped reading
            return self.close()
        self._frame(1, json.dumps(message, separators=(",", ":")).encode())

    def ping(self):
        if self.open:
            self._frame(9)

    def close(self, code=1000):
        if self.open:
            self.open = False
            with contextlib.suppress(Exception):
                self._frame(8, struct.pack(">H", code))
                self.writer.close()

    async def receive(self):
        """Next text message, answering control frames along the way."""
        parts, size = [], 0
        while True:
            a, b = await self.reader.readexactly(2)
            fin, op, n = a & 0x80, a & 0x0F, b & 0x7F
            if a & 0x70 or not b & 0x80:
                self.close(1002)
                raise Closed
            if op >= 8 and (n > 125 or not fin):
                self.close(1002)
                raise Closed
            if n == 126:
                n = struct.unpack(">H", await self.reader.readexactly(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", await self.reader.readexactly(8))[0]
            size += n if op < 8 else 0
            if size > MAX_MESSAGE:
                self.close(1009)
                raise Closed
            mask = await self.reader.readexactly(4)
            raw = await self.reader.readexactly(n)
            data = bytes(c ^ mask[i & 3] for i, c in enumerate(raw))
            self.alive = time.monotonic()
            if op == 8:
                self.close()
                raise Closed
            if op == 9:
                self._frame(10, data)
            elif op in (0, 1):
                if (op == 0) != bool(parts):
                    self.close(1002)
                    raise Closed
                parts.append(data)
                if fin:
                    return b"".join(parts)
            elif op != 10:
                self.close(1003)
                raise Closed


# ------------------------------------------------------------------- rooms

class Seat:
    def __init__(self, name, blocks):
        self.name, self.blocks = name, blocks
        self.token = secrets.token_urlsafe(18)
        self.client = None
        self.away_since = None


class Room:
    def __init__(self, code, network, sheet, own_sets, nearby):
        self.code, self.network, self.sheet, self.own_sets, self.nearby = code, network, sheet, own_sets, nearby
        self.seats = [None, None]
        self.state = None
        self.status = "waiting"
        self.score = [0, 0]
        self.votes = set()
        self.first = random.randrange(2)
        self.ranked = None   # both players' ratings, in a ranked match
        self.turn_at = 0.0

    def start(self):
        hands = [list(s.blocks) for s in self.seats] if self.own_sets else rules.deal()
        self.state = rules.new_game(self.sheet, hands, self.first)
        self.first = 1 - self.first
        self.status = "playing"
        self.votes.clear()
        self.turn_at = time.monotonic()

    def clock(self):
        """Milliseconds left for this turn of a ranked match."""
        if not self.ranked or self.status != "playing":
            return None
        return max(0, int((RANKED_TURN - (time.monotonic() - self.turn_at)) * 1000))

    def view(self, you):
        return {"t": "room", "code": self.code, "you": you, "status": self.status, "sheet": self.sheet,
                "ownSets": self.own_sets, "nearby": self.nearby, "score": self.score, "votes": sorted(self.votes),
                "state": self.state, "ranked": self.ranked, "clock": self.clock(),
                "players": [s and {"name": s.name, "here": s.client is not None} for s in self.seats]}

    def tell(self, message, but=None):
        for seat in self.seats:
            if seat and seat.client and seat.client is not but:
                seat.client.sock.send(message)

    def show(self):
        for i, seat in enumerate(self.seats):
            if seat and seat.client:
                seat.client.sock.send(self.view(i))


class Client:
    def __init__(self, sock, address, network):
        self.sock, self.address, self.network = sock, address, network
        self.room, self.seat, self.browsing = None, None, False
        self.recent = deque(maxlen=40)


class Refused(Exception):
    pass


def clean_name(value):
    text = unicodedata.normalize("NFC", value) if isinstance(value, str) else ""
    text = "".join(c for c in text if unicodedata.category(c)[0] != "C")
    return " ".join(text.split())[:14] or "Printer"


def clean_card(value):
    """The rating a player's browser reports, limited to sensible values."""
    value = value if isinstance(value, dict) else {}
    rating, games, who = value.get("rating"), value.get("games"), value.get("id")
    return {"rating": min(4000, max(100, rating)) if type(rating) is int else 1200,
            "games": min(10**6, max(0, games)) if type(games) is int else 0,
            "id": who[:32] if isinstance(who, str) else ""}


def reach(seconds):
    """Rating points apart two players may be after the longer wait. public/js/ranked.js has the same sum."""
    return 150 + 20 * int(max(0, seconds))


class Waiting:
    def __init__(self, name, blocks, card, since):
        self.name, self.blocks, self.card, self.since = name, blocks, card, since


class Game:
    def __init__(self, origins=()):
        self.origins = list(origins)
        self.queue = {}  # client -> Waiting, for ranked matches
        self.ended = {}  # code -> (when, tokens, message), for ranked matches that were forfeited
        self.rooms, self.clients = {}, set()
        self.misses = defaultdict(deque)

    # helpers
    def nearby_list(self, network):
        return [{"code": r.code, "host": r.seats[0].name, "sheet": r.sheet, "ownSets": r.own_sets}
                for r in self.rooms.values()
                if r.nearby and r.network == network and r.status == "waiting" and r.seats[0].client][:30]

    def refresh(self, network):
        message = {"t": "nearby", "rooms": self.nearby_list(network)}
        for c in self.clients:
            if c.browsing and c.network == network:
                c.sock.send(message)

    def sit(self, client, room, i):
        self.queue.pop(client, None)
        client.room, client.seat, client.browsing = room, i, False
        seat = room.seats[i]
        old, seat.client, seat.away_since = seat.client, client, None
        if old and old is not client:
            old.room = None
            old.sock.send({"t": "replaced"})
        client.sock.send({"t": "seat", "code": room.code, "token": seat.token, "ranked": bool(room.ranked)})

    def vacate(self, client, for_good=False):
        self.queue.pop(client, None)
        room, client.room = client.room, None
        if not room or room.code not in self.rooms:
            return
        seat = room.seats[client.seat]
        if seat.client is client:
            seat.client, seat.away_since = None, time.monotonic()
        if for_good:
            self.close_room(room, client.seat)
        else:
            room.tell({"t": "presence", "seat": client.seat, "here": False})
        self.refresh(room.network)

    def close_room(self, room, lost, why="left"):
        """Ends a room because of one seat. In an unfinished ranked match, that seat loses."""
        self.rooms.pop(room.code, None)
        message = {"t": "closed", "code": room.code, "who": room.seats[lost].name, "lost": lost, "why": why}
        if room.ranked and room.status == "playing":
            self.ended[room.code] = (time.monotonic(), [s.token for s in room.seats], message)
        room.tell(message)
        for s in room.seats:
            if s and s.client:
                s.client.room = None
        self.refresh(room.network)

    def sweep(self):
        now = time.monotonic()
        for room in list(self.rooms.values()):
            grace = {"waiting": LOBBY_GRACE, "playing": RANKED_GRACE if room.ranked else PLAY_GRACE, "over": OVER_GRACE}[room.status]
            gone = [i for i, s in enumerate(room.seats) if s and not s.client and now - s.away_since > grace]
            if gone:
                self.close_room(room, min(gone, key=lambda i: room.seats[i].away_since), "away")
        for code in [c for c, (when, _, _) in self.ended.items() if now - when > RANKED_MEMORY]:
            del self.ended[code]
        for address in [a for a, q in self.misses.items() if not q or now - q[-1] > 60]:
            del self.misses[address]

    def pulse(self):
        """Every second: ranked turn clocks, and pairing as the search widens."""
        now = time.monotonic()
        for room in list(self.rooms.values()):
            if room.ranked and room.status == "playing" and now - room.turn_at > RANKED_TURN + 2:  # allow for a slow line
                self.close_room(room, room.state["turn"], "time")
        self.pair()

    def pair(self):
        """Matches people waiting for a ranked game with the nearest rating in reach, longest wait first."""
        now = time.monotonic()
        waiting = sorted(self.queue.items(), key=lambda x: x[1].since)
        for a, mine in waiting:
            if a not in self.queue or len(self.rooms) >= MAX_ROOMS:
                continue
            near = [(abs(w.card["rating"] - mine.card["rating"]), w.since, i) for i, (b, w) in enumerate(waiting)
                    if b is not a and b in self.queue and (not w.card["id"] or w.card["id"] != mine.card["id"])
                    and abs(w.card["rating"] - mine.card["rating"]) <= reach(now - min(w.since, mine.since))]
            if near:
                self.match(a, waiting[min(near)[2]][0])

    def match(self, *clients):
        room = Room(self.new_code(), clients[0].network, random.choice(list(rules.SHEETS)), True, False)
        entries = [self.queue.pop(c) for c in clients]
        room.ranked = [{k: w.card[k] for k in ("rating", "games")} for w in entries]
        room.seats = [Seat(w.name, w.blocks) for w in entries]
        self.rooms[room.code] = room
        for i, c in enumerate(clients):
            self.sit(c, room, i)
        room.start()
        room.show()

    def new_code(self):
        while True:
            code = "".join(secrets.choice(CODE_LETTERS) for _ in range(CODE_LENGTH))
            if code not in self.rooms and code not in self.ended:
                return code

    # messages
    def handle(self, client, message):
        now = time.monotonic()
        if len(client.recent) == client.recent.maxlen and now - client.recent[0] < 10:
            client.sock.close(1008)
            raise Closed
        client.recent.append(now)
        kind = message.get("t")
        action = getattr(self, "on_" + kind, None) if isinstance(kind, str) else None
        if not action:
            return
        try:
            action(client, message)
        except Refused as e:
            client.sock.send({"t": "refused", "why": str(e), "to": kind})

    def on_nearby(self, client, m):
        client.browsing = bool(m.get("on"))
        if client.browsing:
            client.sock.send({"t": "nearby", "rooms": self.nearby_list(client.network)})

    def on_create(self, client, m):
        if client.room:
            self.vacate(client, for_good=True)
        if len(self.rooms) >= MAX_ROOMS:
            raise Refused("full")
        sheet = m.get("sheet")
        if not isinstance(sheet, str) or sheet not in rules.SHEETS:
            raise Refused("sheet")
        code = self.new_code()
        room = Room(code, client.network, sheet, bool(m.get("ownSets")), bool(m.get("nearby")))
        room.seats[0] = Seat(clean_name(m.get("name")), self.blocks(m))
        self.rooms[code] = room
        self.sit(client, room, 0)
        room.show()
        self.refresh(room.network)

    def on_queue(self, client, m):
        if client.room:
            return  # already matched: a browser that reconnects while searching may ask twice
        already = self.queue.get(client)
        if not already and len(self.queue) >= MAX_QUEUE:
            raise Refused("full")
        since = already.since if already else time.monotonic()
        self.queue[client] = Waiting(clean_name(m.get("name")), self.blocks(m), clean_card(m.get("card")), since)
        client.sock.send({"t": "queued"})
        self.pair()

    def on_unqueue(self, client, m):
        self.queue.pop(client, None)

    @staticmethod
    def blocks(m):
        return m["set"] if rules.valid_set(m.get("set")) else rules.random_set()

    def find(self, client, code):
        """Look a room up by code, slowing down anyone who is guessing."""
        q, now = self.misses[client.address], time.monotonic()
        while q and now - q[0] > 60:
            q.popleft()
        if len(q) >= 15:
            raise Refused("slow")
        room = self.rooms.get(code.strip().upper()) if isinstance(code, str) else None
        if not room:
            q.append(now)
            raise Refused("missing")
        return room

    def on_join(self, client, m):
        room = self.find(client, m.get("code"))
        if client.room is room:
            return room.show()
        if room.seats[1]:
            raise Refused("taken")
        if client.room:
            self.vacate(client, for_good=True)
        room.seats[1] = Seat(clean_name(m.get("name")), self.blocks(m))
        self.sit(client, room, 1)
        room.start()
        room.show()
        self.refresh(room.network)

    def on_resume(self, client, m):
        code, token = m.get("code"), m.get("token")
        _, tokens, message = self.ended.get(code, (0, (), None)) if isinstance(code, str) else (0, (), None)
        if isinstance(token, str) and any(secrets.compare_digest(t.encode(), token.encode()) for t in tokens):
            return client.sock.send(message)  # the match was forfeited while they were offline
        room = self.find(client, code)
        for i, s in enumerate(room.seats):
            if s and isinstance(token, str) and secrets.compare_digest(s.token.encode(), token.encode()):
                self.sit(client, room, i)
                client.sock.send(room.view(i))
                room.tell({"t": "presence", "seat": i, "here": True}, but=client)
                return self.refresh(room.network)
        raise Refused("missing")

    def on_move(self, client, m):
        room = client.room
        if not room or room.status != "playing" or room.state["turn"] != client.seat:
            return
        move = [m.get(k) for k in ("slot", "rot", "cell")]
        if m.get("seq") != room.state["seq"] or not rules.legal(room.state, *move):
            return client.sock.send(room.view(client.seat))
        rules.play(room.state, *move)
        room.turn_at = time.monotonic()
        if room.state["over"]:
            room.status = "over"
            w = rules.winner(room.state)
            if w >= 0:
                room.score[w] += 1
        room.tell({"t": "move", "move": dict(zip(("slot", "rot", "cell"), move)), "status": room.status,
                   "state": room.state, "score": room.score, "clock": room.clock()})

    def on_rematch(self, client, m):
        room = client.room
        if not room or room.status != "over" or room.ranked:
            return
        room.votes.add(client.seat)
        if len(room.votes) == 2:
            room.start()
            room.show()
        else:
            room.tell({"t": "votes", "votes": sorted(room.votes)})

    def on_react(self, client, m):
        if client.room and type(m.get("i")) is int and 0 <= m["i"] < 6:
            client.room.tell({"t": "react", "seat": client.seat, "i": m["i"]})

    def on_leave(self, client, m):
        if client.room:
            self.vacate(client, for_good=True)


# -------------------------------------------------------------------- http

def network_of(address):
    """Devices with the same key are treated as being on the same Wi-Fi."""
    try:
        ip = ipaddress.ip_address(address.split("%")[0])
    except ValueError:
        return "?" + address
    ip = getattr(ip, "ipv4_mapped", None) or ip
    if ip.is_private or ip.is_loopback or ip.is_link_local:
        return "lan"
    return str(ip) if ip.version == 4 else str(ipaddress.ip_network((ip, 64), strict=False))


class Server:
    def __init__(self, game, trust_proxy=0):
        self.game, self.trust = game, trust_proxy
        self.per_address = defaultdict(int)

    def address(self, writer, headers):
        if self.trust:
            hops = [h.strip() for h in headers.get("x-forwarded-for", "").split(",") if h.strip()]
            if hops:
                return hops[-min(self.trust, len(hops))]
        return (writer.get_extra_info("peername") or ("?",))[0]

    async def connection(self, reader, writer):
        try:
            while True:
                head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 20)
                lines = head.decode("latin-1").split("\r\n")
                method, target, _ = lines[0].split(" ", 2)
                headers = {k.strip().lower(): v.strip() for k, _, v in (x.partition(":") for x in lines[1:] if x)}
                path = unquote(urlsplit(target).path)
                if path == "/ws" and headers.get("upgrade", "").lower() == "websocket":
                    return await self.websocket(reader, writer, headers)
                if method not in ("GET", "HEAD"):
                    self.reply(writer, 405, b"", "text/plain", close=True)
                    break
                self.static(writer, path, headers, method == "HEAD")
                await writer.drain()
                if headers.get("connection", "").lower() == "close":
                    break
        except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError, ConnectionError, ValueError, OSError):
            pass
        finally:
            with contextlib.suppress(Exception):
                writer.close()

    @staticmethod
    def reply(writer, status, body, kind, extra="", head=False, close=False):
        text = {200: "OK", 304: "Not Modified", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed", 503: "Busy"}[status]
        top = (f"HTTP/1.1 {status} {text}\r\nContent-Type: {kind}\r\nContent-Length: {len(body)}\r\n{SECURITY}{extra}"
               f"{'Connection: close' + chr(13) + chr(10) if close else ''}\r\n")
        writer.write(top.encode() + (b"" if head else body))

    def static(self, writer, path, headers, head):
        if path == "/healthz":
            return self.reply(writer, 200, b"ok", "text/plain", head=head)
        try:
            file = (PUBLIC / (path.lstrip("/") or "index.html")).resolve()
            if PUBLIC not in file.parents or file.suffix not in TYPES or not file.is_file():
                raise ValueError
            body = file.read_bytes()
        except (ValueError, OSError):
            return self.reply(writer, 404, b"Not found", "text/plain", head=head)
        tag = '"' + hashlib.sha1(body).hexdigest()[:16] + '"'
        extra = f"ETag: {tag}\r\nCache-Control: no-cache\r\n"
        if headers.get("if-none-match") == tag:
            return self.reply(writer, 304, b"", TYPES[file.suffix], extra, head)
        self.reply(writer, 200, body, TYPES[file.suffix], extra, head)

    async def websocket(self, reader, writer, headers):
        origin, key = headers.get("origin"), headers.get("sec-websocket-key", "")
        if origin and urlsplit(origin).netloc.lower() != headers.get("host", "").lower():
            return self.reply(writer, 403, b"", "text/plain", close=True)  # another site's page, not ours
        address = self.address(writer, headers)
        if len(self.game.clients) >= MAX_CLIENTS or self.per_address[address] >= MAX_PER_ADDRESS:
            return self.reply(writer, 503, b"", "text/plain", close=True)
        accept = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
        writer.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                      f"Sec-WebSocket-Accept: {accept}\r\n\r\n").encode())
        sock = Socket(reader, writer)
        client = Client(sock, address, network_of(address))
        self.game.clients.add(client)
        self.per_address[address] += 1
        sock.send({"t": "hello", "origins": self.game.origins if client.network == "lan" else []})
        try:
            while True:
                raw = await sock.receive()
                try:
                    message = json.loads(raw)
                except (ValueError, RecursionError):
                    continue
                if isinstance(message, dict):
                    self.game.handle(client, message)
        except (Closed, asyncio.IncompleteReadError, ConnectionError, OSError):
            pass
        finally:
            sock.close()
            self.game.clients.discard(client)
            self.per_address[address] -= 1
            if not self.per_address[address]:
                del self.per_address[address]
            self.game.vacate(client)

    async def housekeeping(self):
        for beat in itertools.count(1):
            await asyncio.sleep(1)
            self.game.pulse()
            if beat % 10:
                continue
            now = time.monotonic()
            for c in list(self.game.clients):
                if now - c.sock.alive > 35:
                    c.sock.close()
                else:
                    c.sock.ping()
            self.game.sweep()


def lan_address():
    """This machine's address on the local network. Connecting a UDP socket sends nothing."""
    with contextlib.suppress(OSError), socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        if not ip.startswith("127."):
            return ip
    return None


async def main():
    ap = argparse.ArgumentParser(description="Skystones (Unofficial) game server")
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", 8000)))
    ap.add_argument("--host", default=os.environ.get("HOST", "0.0.0.0"))
    args = ap.parse_args()
    trust = int(os.environ.get("TRUST_PROXY", 0))
    ip = None if trust or args.host in ("127.0.0.1", "localhost") else lan_address()
    game = Game([f"http://{ip}:{args.port}"] if ip else [])
    server = Server(game, trust)
    try:
        listener = await asyncio.start_server(server.connection, args.host, args.port, limit=16384)
    except OSError as e:
        raise SystemExit(f"Could not use port {args.port} ({e.strerror}). Try: python3 server.py --port {args.port + 1}")
    print(f"\n  Skystones (Unofficial) is running\n\n  This computer   http://localhost:{args.port}", flush=True)
    if ip:
        print(f"  Same Wi-Fi      http://{ip}:{args.port}", flush=True)
    print("\n  Ctrl+C to stop\n", flush=True)
    keeper = asyncio.ensure_future(server.housekeeping())
    async with listener:
        await listener.serve_forever()
    keeper.cancel()


if __name__ == "__main__":
    with contextlib.suppress(KeyboardInterrupt):
        asyncio.run(main())
