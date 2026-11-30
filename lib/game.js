export const SIZE = 7
export const MAX_ROUNDS = 20
export const DEFAULT_ROUNDS = 10
export const DEFAULT_CONNECT = 4
export const MARKS = ['X', 'O']
export const opposite = mark => mark === 'X' ? 'O' : 'X'
export const blankBoard = () => Array(SIZE * SIZE).fill(null)
export const taunts = [
  '{winner} just sent you back to the tutorial. GG!',
  'Haha, {winner} wins! Your comeback is still loading…',
  '{winner} is the boss today. Better luck next time, rookie!',
  'Plot twist: {winner} was the final boss all along.',
  '{winner}: 1 crown. You: valuable life experience.',
  'Your villain origin story starts here. GG, {winner}!',
  'The board belongs to {winner}. Rematch or retirement?'
]
export function gameError(message, status = 400) {
  return Object.assign(new Error(message), { status })
}
export function cleanName(value) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  if (!name || name.length > 22) throw gameError('Enter a name between 1 and 22 characters.')
  return name
}
export function cleanRounds(value) {
  if (!Number.isInteger(value) || value < 1 || value > MAX_ROUNDS) throw gameError('Choose 1–20 rounds.')
  return value
}
export function cleanConnect(value = DEFAULT_CONNECT) {
  if (value !== 4 && value !== 5) throw gameError('Choose Connect 4 or Connect 5.')
  return value
}
export function createGame(name, rounds = DEFAULT_ROUNDS, guest = null, connect = DEFAULT_CONNECT) {
  return {
    names: { X: cleanName(name), O: guest === null ? null : cleanName(guest) },
    totalRounds: cleanRounds(rounds), connect: cleanConnect(connect), round: 1, board: blankBoard(), turn: 'X',
    score: { X: 0, O: 0, draws: 0 }, totalScore: { X: 0, O: 0, draws: 0 }, phase: guest === null ? 'waiting' : 'playing',
    roundWinner: null, winner: null, winningCells: [], lastMove: null, history: [], messages: [], taunt: 0
  }
}
export function findWinningCells(board, index, connect = DEFAULT_CONNECT) {
  const mark = board[index]
  if (!mark) return []
  const row = Math.floor(index / SIZE), col = index % SIZE
  for (const [dr, dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
    const line = [index]
    for (const sign of [-1, 1]) {
      for (let step = 1; step < SIZE; step++) {
        const r = row + dr * step * sign, c = col + dc * step * sign
        if (r < 0 || r >= SIZE || c < 0 || c >= SIZE || board[r * SIZE + c] !== mark) break
        if (sign === -1) line.unshift(r * SIZE + c)
        else line.push(r * SIZE + c)
      }
    }
    if (line.length >= connect) return line
  }
  return []
}
export function getTotalScore(game) {
  return game.totalScore ?? game.score
}
export function playMove(game, mark, index) {
  if (game.phase !== 'playing') throw gameError('This round is not active.')
  if (game.turn !== mark) throw gameError('It is not your turn.')
  if (!Number.isInteger(index) || index < 0 || index >= SIZE * SIZE || game.board[index]) throw gameError('Choose an empty square.')
  const board = [...game.board]
  board[index] = mark
  const winningCells = findWinningCells(board, index, game.connect ?? DEFAULT_CONNECT)
  const result = winningCells.length ? mark : board.every(Boolean) ? 'draw' : null
  const next = { ...game, board, lastMove: index, winningCells }
  if (!result) return { ...next, turn: opposite(mark) }
  const score = { ...game.score }
  const totalScore = { ...getTotalScore(game) }
  const scoreKey = result === 'draw' ? 'draws' : result
  score[scoreKey]++
  totalScore[scoreKey]++
  const final = game.round === game.totalRounds
  const winner = final ? score.X === score.O ? 'draw' : score.X > score.O ? 'X' : 'O' : null
  return { ...next, score, totalScore, roundWinner: result, winner, phase: final ? 'finished' : 'roundOver',
    history: [...game.history, result], taunt: final ? Math.floor(Math.random() * taunts.length) : game.taunt }
}
export function nextRound(game) {
  if (game.phase !== 'roundOver') throw gameError('Finish this round first.')
  const round = game.round + 1
  return { ...game, round, board: blankBoard(), turn: round % 2 === 1 ? 'X' : 'O', phase: 'playing', roundWinner: null, winningCells: [], lastMove: null }
}
export function rematch(game) {
  if (game.phase !== 'finished') throw gameError('Finish the match first.')
  return { ...createGame(game.names.X, game.totalRounds, game.names.O, game.connect ?? DEFAULT_CONNECT), totalScore: { ...getTotalScore(game) }, messages: game.messages }
}
export function leaveGame(game, mark) {
  if (!MARKS.includes(mark) || !game.names[mark]) throw gameError('Invalid player.')
  if (game.phase === 'abandoned') return game
  return { ...game, phase: 'abandoned', leftBy: mark, leftFrom: game.phase }
}
export function addMessage(game, mark, value, id, now = Date.now()) {
  if (game.phase === 'abandoned') throw gameError('This room has ended because a player left.', 409)
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text || text.length > 240) throw gameError('Messages must be 1–240 characters.')
  const last = [...game.messages].reverse().find(m => m.mark === mark)
  if (last && now - last.at < 750) throw gameError('Give it a moment before sending again.', 429)
  return { ...game, messages: [...game.messages, { id, mark, text, at: now }].slice(-60) }
}

export const OFFLINE_MS = 20000
export const RECONNECT_MS = 5 * 60 * 1000
export function updatePresence(room, mark, now = Date.now()) {
  const lastSeen = { X: room.lastSeen?.X ?? now, O: room.lastSeen?.O ?? now }
  const game = room.game
  if (game.phase === 'abandoned') return { game, lastSeen, disconnect: null }
  const rival = opposite(mark)
  if (!game.names.O) {
    lastSeen[mark] = now
    return { game, lastSeen, disconnect: null }
  }
  const stale = player => now - lastSeen[player] >= OFFLINE_MS
  const pending = stale(mark) && stale(rival) ? null : room.disconnect
  if (pending && now >= pending.deadline && stale(pending.mark)) {
    return { game: { ...leaveGame(game, pending.mark), leaveReason: 'disconnect' }, lastSeen, disconnect: null }
  }
  lastSeen[mark] = now
  const disconnect = stale(rival)
    ? pending?.mark === rival ? pending : { mark: rival, deadline: now + RECONNECT_MS }
    : null
  return { game, lastSeen, disconnect }
}

export function departureNotice(game, mark) {
  if (game.leftBy === mark) return {
    title: game.leaveReason === 'disconnect' ? 'Reconnection window expired.' : 'You left the room.',
    message: 'This room has ended.'
  }
  const hostLeft = mark === 'O' && game.leftBy === 'X'
  const name = game.names[game.leftBy] || (hostLeft ? 'The host' : 'Your opponent')
  const departure = game.leaveReason === 'disconnect' ? ' did not reconnect in time.' : ' has left the room.'
  const ending = hostLeft && game.leftFrom === 'roundOver' ? ' The next round will not start.'
    : hostLeft && game.leftFrom === 'finished' ? ' No rematch will start.'
    : ' This match has ended.'
  return { title: hostLeft ? 'Host left.' : 'Opponent left.', message: name + departure + ending }
}

export const ROOM_TTL_MS = 2 * 60 * 60 * 1000
export const ABANDONED_TTL_MS = 2 * 60 * 1000
export function roomExpiry(game, now = Date.now()) {
  return new Date(now + (game.phase === 'abandoned' ? ABANDONED_TTL_MS : ROOM_TTL_MS))
}
export function presenceExpiry(room, presence, now = Date.now()) {
  const previous = new Date(room.expiresAt).getTime()
  if (room.game.phase === 'abandoned') return new Date(previous)
  if (presence.game.phase === 'abandoned') return roomExpiry(presence.game, now)
  const capped = Math.min(previous, now + ROOM_TTL_MS)
  // Keep the room accessible until an observed reconnection window can be resolved.
  return new Date(presence.disconnect ? Math.max(capped, presence.disconnect.deadline + OFFLINE_MS) : capped)
}
