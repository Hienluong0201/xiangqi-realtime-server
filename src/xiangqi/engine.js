
/* eslint-disable */
/**
 * Xiangqi (Chinese Chess) rule engine - CommonJS
 * - Board 10x9
 * - Piece letters: r,n,b,a,k,c,p (lowercase = black), uppercase = Red
 * - Starting FEN from common convention
 */

const INITIAL_FEN = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR r";

function cloneBoard(board) {
  return board.map(row => row.slice());
}

function parseFEN(fen) {
  const [boardStr, turnStr] = fen.trim().split(/\s+/);
  const rows = boardStr.split("/");
  if (rows.length !== 10) throw new Error("Invalid FEN (rows)");
  const board = [];
  for (let r = 0; r < 10; r++) {
    const row = [];
    for (const ch of rows[r]) {
      if (/\d/.test(ch)) {
        const n = parseInt(ch, 10);
        for (let i = 0; i < n; i++) row.push(".");
      } else {
        row.push(ch);
      }
    }
    if (row.length !== 9) throw new Error("Invalid FEN (cols)");
    board.push(row);
  }
  const turn = (turnStr || "r").toLowerCase().startsWith("b") ? "b" : "r";
  return { board, turn };
}

function toFEN(board, turn) {
  const rows = [];
  for (let r = 0; r < 10; r++) {
    let row = "";
    let cnt = 0;
    for (let c = 0; c < 9; c++) {
      const v = board[r][c];
      if (v === ".") {
        cnt++;
      } else {
        if (cnt > 0) { row += String(cnt); cnt = 0; }
        row += v;
      }
    }
    if (cnt > 0) row += String(cnt);
    rows.push(row);
  }
  return rows.join("/") + " " + (turn === "b" ? "b" : "r");
}

function inBounds(r, c) {
  return r >= 0 && r < 10 && c >= 0 && c < 9;
}
function isEmpty(board, r, c) { return inBounds(r,c) && board[r][c] === "."; }
function pieceAt(board, r, c) { return inBounds(r,c) ? board[r][c] : null; }
function pieceType(ch) { return ch ? ch.toLowerCase() : null; }
function pieceColor(ch) { return ch ? (ch === ch.toUpperCase() ? "r" : "b") : null; }
function isEnemy(ch, color) { return !!ch && pieceColor(ch) !== color; }
function isAlly(ch, color) { return !!ch && pieceColor(ch) === color; }

// Palace boundaries
function inPalace(color, r, c) {
  const inCols = (c >= 3 && c <= 5);
  if (!inCols) return false;
  if (color === "r") return (r >= 7 && r <= 9);
  return (r >= 0 && r <= 2);
}

function crossedRiver(color, r) {
  // Red at bottom goes up (decreasing r). Crossed river iff r <= 4
  // Black at top goes down (increasing r). Crossed river iff r >= 5
  return color === "r" ? (r <= 4) : (r >= 5);
}

function sameLine(r1,c1,r2,c2) { return r1 === r2 || c1 === c2; }

function countBetween(board, r1,c1,r2,c2) {
  if (r1 !== r2 && c1 !== c2) return -1;
  let cnt = 0;
  if (r1 === r2) {
    const step = c2 > c1 ? 1 : -1;
    for (let c = c1 + step; c !== c2; c += step) {
      if (board[r1][c] !== ".") cnt++;
    }
  } else {
    const step = r2 > r1 ? 1 : -1;
    for (let r = r1 + step; r !== r2; r += step) {
      if (board[r][c1] !== ".") cnt++;
    }
  }
  return cnt;
}

function clearPath(board, r1,c1,r2,c2) {
  return countBetween(board, r1,c1,r2,c2) === 0;
}

function findGeneral(board, color) {
  const target = (color === "r") ? "K" : "k";
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] === target) return { r, c };
    }
  }
  return null;
}

function generalsFace(board) {
  const red = findGeneral(board, "r");
  const black = findGeneral(board, "b");
  if (!red || !black) return false;
  if (red.c !== black.c) return false;
  return countBetween(board, red.r, red.c, black.r, black.c) === 0;
}

// Horse leg blocked?
function horseLegClear(board, r1,c1,r2,c2) {
  const dr = r2 - r1, dc = c2 - c1;
  if (Math.abs(dr) === 2 && Math.abs(dc) === 1) {
    const lr = r1 + (dr > 0 ? 1 : -1);
    return board[lr][c1] === ".";
  }
  if (Math.abs(dr) === 1 && Math.abs(dc) === 2) {
    const lc = c1 + (dc > 0 ? 1 : -1);
    return board[r1][lc] === ".";
  }
  return false;
}

function elephantEyeClear(board, r1,c1,r2,c2) {
  const dr = r2 - r1, dc = c2 - c1;
  if (Math.abs(dr) === 2 && Math.abs(dc) === 2) {
    const mr = r1 + (dr > 0 ? 1 : -1);
    const mc = c1 + (dc > 0 ? 1 : -1);
    return board[mr][mc] === ".";
  }
  return false;
}

// Validate piece movement (ignores self-check). Returns boolean.
function canPieceMove(board, from, to, color) {
  const { r: r1, c: c1 } = from;
  const { r: r2, c: c2 } = to;
  if (!inBounds(r1,c1) || !inBounds(r2,c2)) return false;
  const piece = board[r1][c1];
  if (!piece) return false;
  const type = pieceType(piece);
  const dest = board[r2][c2];
  if (isAlly(dest, color)) return false;

  const dr = r2 - r1;
  const dc = c2 - c1;

  switch (type) {
    case "r": { // rook/chariot
      if (!sameLine(r1,c1,r2,c2)) return false;
      return clearPath(board, r1,c1,r2,c2);
    }
    case "c": { // cannon
      if (!sameLine(r1,c1,r2,c2)) return false;
      const between = countBetween(board, r1,c1,r2,c2);
      if (dest === ".") {
        return between === 0; // non-capture needs clear path
      } else {
        return between === 1 && isEnemy(dest, color); // capture needs exactly one screen
      }
    }
    case "n": { // horse/knight
      const ok = (Math.abs(dr) === 2 && Math.abs(dc) === 1) || (Math.abs(dr) === 1 && Math.abs(dc) === 2);
      if (!ok) return false;
      if (!horseLegClear(board, r1,c1,r2,c2)) return false;
      return true;
    }
    case "b": { // elephant
      if (!(Math.abs(dr) === 2 && Math.abs(dc) === 2)) return false;
      // cannot cross river
      if (pieceColor(piece) === "r") {
        if (r2 <= 4) return false;
      } else {
        if (r2 >= 5) return false;
      }
      if (!elephantEyeClear(board, r1,c1,r2,c2)) return false;
      return true;
    }
    case "a": { // advisor
      if (!(Math.abs(dr) === 1 && Math.abs(dc) === 1)) return false;
      if (!inPalace(color, r2, c2)) return false;
      return true;
    }
    case "k": { // general
      if (!inPalace(color, r2, c2)) return false;
      if (!((Math.abs(dr) === 1 && dc === 0) || (dr === 0 && Math.abs(dc) === 1))) return false;
      return true;
    }
    case "p": { // soldier
      if (color === "r") {
        if (dr === -1 && dc === 0) return true; // forward
        if (crossedRiver("r", r1) && dr === 0 && Math.abs(dc) === 1) return true; // sideways after river
        return false;
      } else {
        if (dr === 1 && dc === 0) return true;
        if (crossedRiver("b", r1) && dr === 0 && Math.abs(dc) === 1) return true;
        return false;
      }
    }
    default:
      return false;
  }
}

// Apply a move on a cloned board
function applyMoveOnBoard(board, from, to) {
  const nb = cloneBoard(board);
  nb[to.r][to.c] = nb[from.r][from.c];
  nb[from.r][from.c] = ".";
  return nb;
}

function isInCheck(board, color) {
  const king = findGeneral(board, color);
  if (!king) return false;
  const { r: kr, c: kc } = king;
  const opp = (color === "r") ? "b" : "r";

  // 1) Orthogonal rays: rook, cannon, flying general
  // Up
  for (let r = kr - 1, seen = 0; r >= 0; r--) {
    const p = board[r][kc];
    if (p === ".") continue;
    const pc = pieceColor(p);
    const pt = pieceType(p);
    if (pc === opp) {
      if (seen === 0 && (pt === "r" || pt === "k")) return true;
      if (seen === 1 && pt === "c") return true;
    }
    seen++;
    break; // blocked beyond first piece (for rook) ; cannon handled by seen===1 above so break after first non-empty
  }
  // but for cannon we need to continue after first blocker until the next piece
  // Let's implement a helper to check cannon line properly
  const cannonLineAttack = (dr, dc) => {
    let r = kr + dr, c = kc + dc, screens = 0;
    while (inBounds(r,c)) {
      const p = board[r][c];
      if (p !== ".") {
        if (screens === 0) {
          // piece immediately adjacent blocks rook (handled above), but for cannon we set screens=1 and continue
          screens = 1;
        } else {
          // second piece found
          if (pieceColor(p) === opp && pieceType(p) === "c") return true;
          break;
        }
      }
      r += dr; c += dc;
    }
    return false;
  };
  // We already checked rook/flying general in one step upwards; do full cannon check all four dirs:
  if (cannonLineAttack(-1,0)) return true;
  if (cannonLineAttack(1,0)) return true;
  if (cannonLineAttack(0,-1)) return true;
  if (cannonLineAttack(0,1)) return true;

  // Also need rook/flying general horizontally and vertically from king with 0 screens
  const rookOrFlying = (dr, dc) => {
    let r = kr + dr, c = kc + dc;
    while (inBounds(r,c)) {
      const p = board[r][c];
      if (p !== ".") {
        if (pieceColor(p) === opp) {
          const pt = pieceType(p);
          if (pt === "r" || pt === "k") return true;
        }
        break;
      }
      r += dr; c += dc;
    }
    return false;
  };
  if (rookOrFlying(-1,0)) return true;
  if (rookOrFlying(1,0)) return true;
  if (rookOrFlying(0,-1)) return true;
  if (rookOrFlying(0,1)) return true;

  // 2) Horses
  const horseOffsets = [
    [-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]
  ];
  for (const [dr,dc] of horseOffsets) {
    const hr = kr + dr, hc = kc + dc;
    if (!inBounds(hr,hc)) continue;
    const p = board[hr][hc];
    if (p !== "." && pieceColor(p) === opp && pieceType(p) === "n") {
      // Check horse leg from horse to king
      const okLeg = horseLegClear(board, hr, hc, kr, kc);
      if (okLeg) return true;
    }
  }

  // 3) Soldiers (their "attack" squares equal possible move squares)
  if (opp === "b") {
    // black soldier can attack from above or sideways (if crossed river)
    const r1 = kr - 1;
    if (inBounds(r1,kc) && board[r1][kc] === "p") return true;
    // sideways
    const left = [kr, kc-1], right = [kr, kc+1];
    if (inBounds(left[0], left[1]) && board[left[0]][left[1]] === "p" && crossedRiver("b", left[0])) return true;
    if (inBounds(right[0], right[1]) && board[right[0]][right[1]] === "p" && crossedRiver("b", right[0])) return true;
  } else {
    // red soldier can attack from below or sideways
    const r1 = kr + 1;
    if (inBounds(r1,kc) && board[r1][kc] === "P") return true;
    const left = [kr, kc-1], right = [kr, kc+1];
    if (inBounds(left[0], left[1]) && board[left[0]][left[1]] === "P" && crossedRiver("r", left[0])) return true;
    if (inBounds(right[0], right[1]) && board[right[0]][right[1]] === "P" && crossedRiver("r", right[0])) return true;
  }
  return false;
}

function isMoveLegal(state, move, color) {
  const { board } = state;
  const { from, to } = move;
  const p = pieceAt(board, from.r, from.c);
  if (!p) return false;
  if (pieceColor(p) !== color) return false;
  if (!canPieceMove(board, from, to, color)) return false;
  const nb = applyMoveOnBoard(board, from, to);
  if (generalsFace(nb)) return false;
  if (isInCheck(nb, color)) return false;
  return true;
}

function makeMove(state, move) {
  const color = state.turn;
  if (!isMoveLegal(state, move, color)) return { ok: false, msg: "Illegal move" };
  const capture = state.board[move.to.r][move.to.c];
  const nb = applyMoveOnBoard(state.board, move.from, move.to);
  const nextTurn = (color === "r") ? "b" : "r";
  const record = { move, piece: state.board[move.from.r][move.from.c], capture: capture === "." ? null : capture };
  const nextState = {
    board: nb,
    turn: nextTurn,
    history: state.history.concat([record]),
  };
  nextState.fen = toFEN(nb, nextTurn);
  return { ok: true, state: nextState };
}

function generatePseudoMovesFor(board, r, c) {
  const piece = board[r][c];
  if (!piece || piece === ".") return [];
  const color = pieceColor(piece);
  const type = pieceType(piece);
  const res = [];

  function pushIfValid(rr, cc) {
    if (!inBounds(rr,cc)) return;
    const dest = board[rr][cc];
    if (!isAlly(dest, color)) res.push({ r: rr, c: cc });
  }

  if (type === "r") {
    // along rows/cols
    // up
    for (let rr=r-1; rr>=0; rr--) {
      if (board[rr][c] === ".") res.push({ r: rr, c });
      else { if (isEnemy(board[rr][c], color)) res.push({ r: rr, c }); break; }
    }
    // down
    for (let rr=r+1; rr<10; rr++) {
      if (board[rr][c] === ".") res.push({ r: rr, c });
      else { if (isEnemy(board[rr][c], color)) res.push({ r: rr, c }); break; }
    }
    // left
    for (let cc=c-1; cc>=0; cc--) {
      if (board[r][cc] === ".") res.push({ r, c: cc });
      else { if (isEnemy(board[r][cc], color)) res.push({ r, c: cc }); break; }
    }
    // right
    for (let cc=c+1; cc<9; cc++) {
      if (board[r][cc] === ".") res.push({ r, c: cc });
      else { if (isEnemy(board[r][cc], color)) res.push({ r, c: cc }); break; }
    }
  } else if (type === "c") {
    // non-capture until first block
    // up
    for (let rr=r-1; rr>=0; rr--) {
      if (board[rr][c] === ".") res.push({ r: rr, c });
      else {
        // search for capture
        for (let rr2=rr-1; rr2>=0; rr2--) {
          if (board[rr2][c] !== ".") {
            if (isEnemy(board[rr2][c], color)) res.push({ r: rr2, c });
            break;
          }
        }
        break;
      }
    }
    // down
    for (let rr=r+1; rr<10; rr++) {
      if (board[rr][c] === ".") res.push({ r: rr, c });
      else {
        for (let rr2=rr+1; rr2<10; rr2++) {
          if (board[rr2][c] !== ".") {
            if (isEnemy(board[rr2][c], color)) res.push({ r: rr2, c });
            break;
          }
        }
        break;
      }
    }
    // left
    for (let cc=c-1; cc>=0; cc--) {
      if (board[r][cc] === ".") res.push({ r, c: cc });
      else {
        for (let cc2=cc-1; cc2>=0; cc2--) {
          if (board[r][cc2] !== ".") {
            if (isEnemy(board[r][cc2], color)) res.push({ r, c: cc2 });
            break;
          }
        }
        break;
      }
    }
    // right
    for (let cc=c+1; cc<9; cc++) {
      if (board[r][cc] === ".") res.push({ r, c: cc });
      else {
        for (let cc2=cc+1; cc2<9; cc2++) {
          if (board[r][cc2] !== ".") {
            if (isEnemy(board[r][cc2], color)) res.push({ r, c: cc2 });
            break;
          }
        }
        break;
      }
    }
  } else if (type === "n") {
    const offs = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr,dc] of offs) {
      const rr = r+dr, cc = c+dc;
      if (!inBounds(rr,cc)) continue;
      if (!horseLegClear(board, r,c, rr,cc)) continue;
      const dest = board[rr][cc];
      if (!isAlly(dest, color)) res.push({ r: rr, c: cc });
    }
  } else if (type === "b") {
    const offs = [[-2,-2],[-2,2],[2,-2],[2,2]];
    for (const [dr,dc] of offs) {
      const rr = r+dr, cc = c+dc;
      if (!inBounds(rr,cc)) continue;
      if (!elephantEyeClear(board, r,c, rr,cc)) continue;
      if (pieceColor(board[r][c]) === "r" && rr <= 4) continue;
      if (pieceColor(board[r][c]) === "b" && rr >= 5) continue;
      pushIfValid(rr,cc);
    }
  } else if (type === "a") {
    const offs = [[-1,-1],[-1,1],[1,-1],[1,1]];
    for (const [dr,dc] of offs) {
      const rr = r+dr, cc = c+dc;
      if (!inBounds(rr,cc)) continue;
      if (inPalace(color, rr, cc)) pushIfValid(rr,cc);
    }
  } else if (type === "k") {
    const offs = [[-1,0],[1,0],[0,-1],[0,1]];
    for (const [dr,dc] of offs) {
      const rr = r+dr, cc = c+dc;
      if (!inBounds(rr,cc)) continue;
      if (inPalace(color, rr, cc)) pushIfValid(rr,cc);
    }
  } else if (type === "p") {
    if (color === "r") {
      if (inBounds(r-1,c)) pushIfValid(r-1,c);
      if (crossedRiver("r", r)) {
        if (inBounds(r,c-1)) pushIfValid(r,c-1);
        if (inBounds(r,c+1)) pushIfValid(r,c+1);
      }
    } else {
      if (inBounds(r+1,c)) pushIfValid(r+1,c);
      if (crossedRiver("b", r)) {
        if (inBounds(r,c-1)) pushIfValid(r,c-1);
        if (inBounds(r,c+1)) pushIfValid(r,c+1);
      }
    }
  }
  return res;
}

function allLegalMoves(state, color) {
  const moves = [];
  for (let r=0; r<10; r++) for (let c=0; c<9; c++) {
    const p = state.board[r][c];
    if (p !== "." && pieceColor(p) === color) {
      const dests = generatePseudoMovesFor(state.board, r, c);
      for (const d of dests) {
        const mv = { from: { r, c }, to: { r: d.r, c: d.c } };
        if (isMoveLegal(state, mv, color)) moves.push(mv);
      }
    }
  }
  return moves;
}

function initialState() {
  const { board, turn } = parseFEN(INITIAL_FEN);
  return { board, turn, history: [], fen: INITIAL_FEN };
}

module.exports = {
  INITIAL_FEN,
  parseFEN,
  toFEN,
  initialState,
  isMoveLegal,
  makeMove,
  allLegalMoves,
  isInCheck,
  findGeneral,
  generalsFace,
};
