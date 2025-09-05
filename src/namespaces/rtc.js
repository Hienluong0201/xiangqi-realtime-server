
/* eslint-disable */
function attachRtcNamespace(io) {
  const nsp = io.of("/rtc");
  nsp.on("connection", (socket) => {
    let joinedRoom = null;

    socket.on("join", ({ roomId }) => {
      if (!roomId) return;
      joinedRoom = roomId;
      socket.join(roomId);
      socket.to(roomId).emit("peer:join", { id: socket.id });
    });

    socket.on("webrtc:signal", ({ roomId, data }) => {
      if (!roomId || !data) return;
      socket.to(roomId).emit("webrtc:signal", { from: socket.id, data });
    });

    socket.on("disconnect", () => {
      if (joinedRoom) nsp.to(joinedRoom).emit("peer:left", { id: socket.id });
    });
  });
}

module.exports = { attachRtcNamespace };
