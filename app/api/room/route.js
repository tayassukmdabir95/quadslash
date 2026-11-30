import { randomBytes, randomInt, createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { roomsCollection } from '../../../lib/db.js'
import { createGame, cleanName, playMove, nextRound, rematch, addMessage, leaveGame, gameError, updatePresence, roomExpiry, presenceExpiry } from '../../../lib/game.js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const hash = token => createHash('sha256').update(token).digest('hex')
const token = () => randomBytes(32).toString('hex')
const response = (data, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const publicRoom = room => ({ code: room._id, version: room.version, match: room.match || 0, game: room.game, disconnect: room.disconnect || null, serverNow: Date.now() })
function roomCode(value) {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : ''
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) throw gameError('Enter a valid six-character room code.')
  return code
}
function identify(room, secret) {
  if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret)) throw gameError('Your room session is invalid.', 401)
  const key = hash(secret)
  if (room.tokens.X === key) return 'X'
  if (room.tokens.O === key) return 'O'
  throw gameError('Your room session is invalid.', 401)
}
async function load(rooms, code) {
  const room = await rooms.findOne({ _id: code, expiresAt: { $gt: new Date() } })
  if (!room) throw gameError('Room not found or expired.', 404)
  return room
}
function fail(error) {
  if (!error.status) console.error('QuadClash room API:', error)
  return response({ error: error.status ? error.message : 'Could not reach the game server. Check your database or try again.' }, error.status || 500)
}
export async function GET(request) {
  try {
    const code = roomCode(new URL(request.url).searchParams.get('code'))
    const rooms = await roomsCollection()
    for (let attempt = 0; attempt < 8; attempt++) {
      const room = await load(rooms, code)
      const mark = identify(room, request.headers.get('x-room-token'))
      if (room.game.phase === 'abandoned') return response({ ...publicRoom(room), mark })
      const presence = updatePresence(room, mark)
      const result = await rooms.updateOne({ _id: code, version: room.version, expiresAt: { $gt: new Date() } }, { $set: { ...presence, expiresAt: presenceExpiry(room, presence) }, $inc: { version: 1 } })
      if (result.modifiedCount) return response({ ...publicRoom({ ...room, ...presence, version: room.version + 1 }), mark })
    }
    throw gameError('Room is busy. Try again.', 409)
  } catch (error) { return fail(error) }
}
export async function POST(request) {
  try {
    let body
    try { body = await request.json() } catch { throw gameError('Invalid request.') }
    if (!body || typeof body !== 'object') throw gameError('Invalid request.')
    const rooms = await roomsCollection()
    if (body.action === 'create') {
      const game = createGame(body.name, body.rounds, null, body.connect)
      const secret = token()
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
        const room = { _id: code, game, tokens: { X: hash(secret), O: null }, version: 0, lastSeen: { X: Date.now(), O: null }, disconnect: null, expiresAt: roomExpiry(game) }
        try {
          await rooms.insertOne(room)
          return response({ ...publicRoom(room), mark: 'X', token: secret }, 201)
        } catch (error) { if (error.code !== 11000) throw error }
      }
      throw gameError('Could not create a room. Try again.', 503)
    }
    const code = roomCode(body.code)
    if (body.action === 'join') {
      const name = cleanName(body.name)
      const secret = token()
      const room = await load(rooms, code)
      if (room.game.phase !== 'waiting') throw gameError('This room is already full.', 409)
      const game = { ...room.game, names: { ...room.game.names, O: name }, phase: 'playing' }
      const now = Date.now()
      const presence = updatePresence({ ...room, game, lastSeen: { X: room.lastSeen?.X ?? now, O: now } }, 'O', now)
      const result = await rooms.updateOne({ _id: code, version: room.version, expiresAt: { $gt: new Date() } }, { $set: { ...presence, 'tokens.O': hash(secret), expiresAt: roomExpiry(presence.game) }, $inc: { version: 1 } })
      if (!result.modifiedCount) throw gameError('Room changed. Try joining again.', 409)
      return response({ ...publicRoom({ ...room, ...presence, version: room.version + 1 }), mark: 'O', token: secret })
    }
    if (!['move', 'next', 'rematch', 'chat', 'leave'].includes(body.action)) throw gameError('Unknown action.')
    for (let attempt = 0; attempt < 6; attempt++) {
      const room = await load(rooms, code)
      const mark = identify(room, body.token)
      if (room.game.phase === 'abandoned') {
        if (body.action === 'leave') return response({ ...publicRoom(room), mark })
        throw gameError('This room has ended because a player left.', 409)
      }
      const presence = updatePresence(room, mark)
      if (presence.game.phase === 'abandoned' || (presence.disconnect && body.action !== 'leave' && body.action !== 'chat')) {
        const result = await rooms.updateOne({ _id: code, version: room.version, expiresAt: { $gt: new Date() } }, { $set: { ...presence, expiresAt: presenceExpiry(room, presence) }, $inc: { version: 1 } })
        if (!result.modifiedCount) continue
        if (body.action === 'leave') return response({ ...publicRoom({ ...room, ...presence, version: room.version + 1 }), mark })
        throw gameError(presence.game.phase === 'abandoned' ? 'This room has ended because a player disconnected.' : 'Opponent disconnected. Waiting for reconnection.', 409)
      }
      let game
      if (body.action === 'leave') {
        game = leaveGame(room.game, mark)
      } else if (body.action === 'move') {
        if (body.round !== room.game.round || body.ply !== room.game.board.filter(Boolean).length || body.match !== (room.match || 0)) throw gameError('The board changed. Try again.', 409)
        game = playMove(room.game, mark, body.index)
      } else if (body.action === 'chat') {
        game = addMessage(room.game, mark, body.text, randomBytes(10).toString('hex'))
      } else {
        if (mark !== 'X') throw gameError('Only the room leader can do that.', 403)
        if (body.round !== room.game.round || body.match !== (room.match || 0)) throw gameError('The match changed. Try again.', 409)
        game = body.action === 'next' ? nextRound(room.game) : rematch(room.game)
      }
      const match = (room.match || 0) + (body.action === 'rematch' ? 1 : 0)
      const result = await rooms.updateOne({ _id: code, version: room.version, expiresAt: { $gt: new Date() } }, { $set: { ...presence, game, disconnect: game.phase === 'abandoned' ? null : presence.disconnect, match, expiresAt: roomExpiry(game) }, $inc: { version: 1 } })
      if (result.modifiedCount) return response({ ...publicRoom({ ...room, ...presence, game, disconnect: game.phase === 'abandoned' ? null : presence.disconnect, match, version: room.version + 1 }), mark })
    }
    throw gameError('Room is busy. Try again.', 409)
  } catch (error) { return fail(error) }
}
