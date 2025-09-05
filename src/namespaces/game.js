
/* eslint-disable */
const { initialState, isMoveLegal, makeMove, allLegalMoves, isInCheck } = require("../xiangqi/engine");

const rooms = new Map();
// roomId -> {
//   players: { red: socketId|null, black: socketId|null },
//   boardState: { board, turn, history, fen },
//   spectators: Set<sid>,
//   result: null | { winner: 'r'|'b'|'draw', reason: string },
//   clocks: { baseMs, incMs, redMs, blackMs, lastTs, running: boolean }
// }

function now() { return Date.now(); }

function createRoom(roomId, base=600, increment=0) {
  const st = initialState();
  const baseMs = Math.max(0, base) * 1000;
  const incMs = Math.max(0, increment) * 1000;
  return {
    players: { red: null, black: null },
    boardState: st,
    spectators: new Set(),
    result: null,
    clocks: { baseMs, incMs, redMs: baseMs, blackMs: baseMs, lastTs: now(), running: false },
  };
}

function roleOf(room, sid) {
  if (room.players.red === sid) return "red";
  if (room.players.black === sid) return "black";
  return "spectator";
}

function attachGameNamespace(io) {
  const nsp = io.of("/game");

  // clock tick
  setInterval(() => {
    for (const [roomId, room] of rooms) {
      if (!room.clocks.running || room.result) continue;
      const elapsed = now() - room.clocks.lastTs;
      const turn = room.boardState.turn; // 'r' or 'b'
      if (turn === "r") {
        room.clocks.redMs = Math.max(0, room.clocks.redMs - elapsed);
      } else {
        room.clocks.blackMs = Math.max(0, room.clocks.blackMs - elapsed);
      }
      room.clocks.lastTs = now();
      // timeout check
      if (room.clocks.redMs <= 0 || room.clocks.blackMs <= 0) {
        const loser = (room.clocks.redMs <= 0) ? "r" : "b";
        room.result = { winner: loser === "r" ? "b" : "r", reason: "timeout" };
        nsp.to(roomId).emit("game:over", room.result);
        continue;
      }
      nsp.to(roomId).emit("game:clock", {
        redMs: room.clocks.redMs,
        blackMs: room.clocks.blackMs,
      });
    }
  }, 1000);

  nsp.on("connection", (socket) => {
    socket.on("game:create", ({ roomId, base, increment }) => {
      if (!roomId) return socket.emit("game:invalid", "roomId required");
      if (rooms.has(roomId)) return socket.emit("game:invalid", "Room already exists");
      const room = createRoom(roomId, base ?? 600, increment ?? 0);
      rooms.set(roomId, room);
      room.players.red = socket.id;
      socket.join(roomId);
      socket.emit("game:state", serializeRoom(room));
    });

    socket.on("game:join", ({ roomId }) => {
      const room = rooms.get(roomId);
      if (!room) return socket.emit("game:invalid", "Room not found");
      socket.join(roomId);
      if (!room.players.red) {
        room.players.red = socket.id;
      } else if (!room.players.black) {
        room.players.black = socket.id;
      } else {
        room.spectators.add(socket.id);
      }
      // auto start clock when 2 players present
      room.clocks.running = !!(room.players.red && room.players.black);
      room.clocks.lastTs = now();
      nsp.to(roomId).emit("game:state", serializeRoom(room));
    });

    socket.on("game:requestState", ({ roomId }) => {
      const room = rooms.get(roomId);
      if (!room) return socket.emit("game:invalid", "Room not found");
      socket.emit("game:state", serializeRoom(room));
    });

    socket.on("game:move", ({ roomId, move }) => {
      const room = rooms.get(roomId);
      if (!room) return socket.emit("game:invalid", "Room not found");
      if (room.result) return socket.emit("game:invalid", "Game already finished");

      const role = roleOf(room, socket.id);
      if (role === "spectator") return socket.emit("game:invalid", "Only players can move");

      const side = (role === "red") ? "r" : "b";
      if (room.boardState.turn !== side) return socket.emit("game:invalid", "Not your turn");

      // Validate & apply
      if (!isMoveLegal(room.boardState, move, side)) {
        return socket.emit("game:invalid", "Illegal move");
      }
      const prevTurn = side;
      const res = makeMove(room.boardState, move);
      if (!res.ok) return socket.emit("game:invalid", res.msg);
      room.boardState = res.state;

      // Clocks: apply elapsed & increment to the mover
      const elapsed = now() - room.clocks.lastTs;
      if (prevTurn === "r") {
        room.clocks.redMs = Math.max(0, room.clocks.redMs - elapsed + room.clocks.incMs);
      } else {
        room.clocks.blackMs = Math.max(0, room.clocks.blackMs - elapsed + room.clocks.incMs);
      }
      room.clocks.lastTs = now();

      nsp.to(roomId).emit("game:state", serializeRoom(room));

      // Checkmate/Stalemate
      const toMove = room.boardState.turn;
      const inCheck = isInCheck(room.boardState.board, toMove);
      const legals = allLegalMoves(room.boardState, toMove);
      if (legals.length === 0) {
        if (inCheck) {
          room.result = { winner: (toMove === "r" ? "b" : "r"), reason: "checkmate" };
        } else {
          room.result = { winner: "draw", reason: "stalemate" };
        }
        nsp.to(roomId).emit("game:over", room.result);
      }
    });

    socket.on("game:resign", ({ roomId }) => {
      const room = rooms.get(roomId);
      if (!room) return socket.emit("game:invalid", "Room not found");
      if (room.result) return;
      const role = roleOf(room, socket.id);
      if (role === "spectator") return;
      const side = (role === "red") ? "r" : "b";
      room.result = { winner: side === "r" ? "b" : "r", reason: "resign" };
      nsp.to(roomId).emit("game:over", room.result);
    });

    socket.on("disconnecting", () => {
      // On disconnect, keep room & clocks running; clients can reconnect.
      // Optional: mark offline state or set a grace timeout.
    });
  });
}

function serializeRoom(room) {
  return {
    players: {
      red: !!room.players.red,
      black: !!room.players.black,
    },
    roleHint: "server-authoritative",
    fen: room.boardState.fen,
    board: room.boardState.board,
    turn: room.boardState.turn,
    history: room.boardState.history,
    result: room.result,
    clocks: {
      redMs: room.clocks.redMs,
      blackMs: room.clocks.blackMs,
      incMs: room.clocks.incMs,
      baseMs: room.clocks.baseMs,
      running: room.clocks.running,
    }
  };
}

module.exports = { attachGameNamespace };
