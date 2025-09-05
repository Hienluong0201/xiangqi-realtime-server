
/* eslint-disable */
const wbRooms = new Map(); // roomId -> { strokes: Map<id, stroke> }

function attachWhiteboardNamespace(io) {
  const nsp = io.of("/whiteboard");
  nsp.on("connection", (socket) => {
    let joinedRoom = null;

    socket.on("join", ({ roomId }) => {
      if (!roomId) return;
      joinedRoom = roomId;
      socket.join(roomId);
      if (!wbRooms.has(roomId)) wbRooms.set(roomId, { strokes: new Map() });
      const strokes = Array.from(wbRooms.get(roomId).strokes.values());
      socket.emit("whiteboard:sync", strokes);
      socket.to(roomId).emit("peer:join", { id: socket.id });
    });

    socket.on("draw:stroke", ({ roomId, stroke }) => {
      if (!roomId || !stroke || !stroke.id) return;
      if (!wbRooms.has(roomId)) wbRooms.set(roomId, { strokes: new Map() });
      wbRooms.get(roomId).strokes.set(stroke.id, stroke);
      socket.to(roomId).emit("draw:stroke", stroke);
    });

    socket.on("clear:board", ({ roomId }) => {
      if (!roomId) return;
      if (wbRooms.has(roomId)) wbRooms.get(roomId).strokes.clear();
      socket.to(roomId).emit("clear:board");
    });

    socket.on("disconnect", () => {
      if (joinedRoom) nsp.to(joinedRoom).emit("peer:left", { id: socket.id });
    });
  });
}

module.exports = { attachWhiteboardNamespace };
