import test from 'node:test'
import assert from 'node:assert/strict'
import { blankBoard, findWinningCells, createGame, playMove, nextRound, rematch, addMessage, leaveGame, updatePresence, departureNotice, getTotalScore, roomExpiry, presenceExpiry, ROOM_TTL_MS, ABANDONED_TTL_MS, RECONNECT_MS } from '../lib/game.js'
for (const cells of [[0,1,2,3],[0,7,14,21],[0,8,16,24],[6,12,18,24],[45,46,47,48],[0,1,2,3,4]]) {
  test(`detect line ${cells}`,()=>{const board=blankBoard();cells.forEach(i=>board[i]='X');assert.deepEqual(findWinningCells(board,cells[2]),cells)})
}
test('cannot wrap across rows',()=>{const b=blankBoard();[5,6,7,8].forEach(i=>b[i]='O');assert.deepEqual(findWinningCells(b,6),[])})
test('turn validation, scores, round progression and rematch',()=>{
 let g=createGame('A',2,'B');assert.throws(()=>playMove(g,'O',0));g=playMove(g,'X',0);assert.throws(()=>playMove(g,'O',0));assert.throws(()=>playMove(g,'O',49));
 for (const [m,i] of [['O',7],['X',1],['O',8],['X',2],['O',9],['X',3]]) g=playMove(g,m,i)
 assert.equal(g.phase,'roundOver');assert.equal(g.score.X,1);assert.throws(()=>playMove(g,'O',10));g=nextRound(g);assert.equal(g.turn,'O');assert.equal(g.board.every(x=>x===null),true)
 for (const [m,i] of [['O',0],['X',7],['O',1],['X',8],['O',2],['X',9],['O',3]]) g=playMove(g,m,i)
 assert.equal(g.phase,'finished');assert.equal(g.winner,'draw');assert.deepEqual(g.score,{X:1,O:1,draws:0});g=rematch(g);assert.equal(g.round,1);assert.equal(g.score.X,0)
})
test('draw on full board without a line',()=>{
 let g=createGame('A',1,'B');const b=Array.from({length:49},(_,i)=> (Math.floor(i/7)+Math.floor((i%7)/2))%2?'X':'O');b[48]=null;g={...g,board:b,turn:'X'};g=playMove(g,'X',48);assert.equal(g.roundWinner,'draw');assert.equal(g.winner,'draw');assert.equal(g.score.draws,1)
})
test('round validation and chat limits',()=>{assert.throws(()=>createGame('A',21,'B'));assert.throws(()=>createGame(' ',10,'B'));let g=createGame('A',1,'B');g=addMessage(g,'X','hi','1',1000);assert.throws(()=>addMessage(g,'X','spam','2',1100));assert.throws(()=>addMessage(g,'O','a'.repeat(241),'3',2000));for(let i=0;i<70;i++)g=addMessage(g,'O','hi',String(i),3000+i*1000);assert.equal(g.messages.length,60)})
test('one-round match selects winner',()=>{let g=createGame('A',1,'B');for(const [m,i] of [['X',0],['O',7],['X',1],['O',8],['X',2],['O',9],['X',3]])g=playMove(g,m,i);assert.equal(g.winner,'X');assert.equal(g.phase,'finished')})

test('either player can end a room without changing scores or board',()=>{
  for (const mark of ['X','O']) {
    const original=playMove(createGame('A',10,'B'),'X',0)
    const g=leaveGame(original,mark)
    assert.equal(g.phase,'abandoned');assert.equal(g.leftBy,mark)
    assert.deepEqual(g.board,original.board);assert.deepEqual(g.score,original.score)
    assert.equal(leaveGame(g,mark==='X'?'O':'X'),g)
    assert.throws(()=>playMove(g,'O',1));assert.throws(()=>nextRound(g));assert.throws(()=>rematch(g));assert.throws(()=>addMessage(g,'O','hi','1'))
  }
  assert.equal(leaveGame(createGame('A',10),'X').phase,'abandoned')
  assert.throws(()=>leaveGame(createGame('A',10),'O'))
})

test('presence detects disconnect, resumes, and expires after grace',()=>{
 const room={game:createGame('A',10,'B'),lastSeen:{X:0,O:0}}
 let state=updatePresence(room,'X',19999);assert.equal(state.disconnect,null)
 state=updatePresence({...room,...state},'X',20000);assert.deepEqual(state.disconnect,{mark:'O',deadline:320000})
 const resumed=updatePresence({...room,...state},'O',30000);assert.equal(resumed.disconnect,null);assert.deepEqual(resumed.game,room.game)
 for(let now=22000;now<320000;now+=2000)state=updatePresence({...room,...state},'X',now)
 const expired=updatePresence({...room,...state},'X',320000);assert.equal(expired.game.phase,'abandoned');assert.equal(expired.game.leftBy,'O');assert.equal(expired.game.leaveReason,'disconnect');assert.deepEqual(expired.game.score,room.game.score)
 const late=updatePresence({...room,...state},'O',320000);assert.equal(late.game.phase,'abandoned')
})
test('presence grants fresh grace after both players were offline and ignores waiting rooms',()=>{
 const game=createGame('A',10,'B');const room={game,lastSeen:{X:0,O:0},disconnect:{mark:'O',deadline:320000}}
 const state=updatePresence(room,'X',90000);assert.deepEqual(state.disconnect,{mark:'O',deadline:390000});assert.equal(state.game.phase,'playing')
 const waiting=updatePresence({game:createGame('A',10),lastSeen:{X:0,O:null}},'X',90000);assert.equal(waiting.disconnect,null)
 const legacy=updatePresence({game},'X',90000);assert.equal(legacy.disconnect,null)
})

test('guest receives host-left notice while waiting for the next round or rematch',()=>{
  for (const phase of ['roundOver','finished']) {
    const game={...createGame('Host A',10,'Guest B'),phase}
    const left=leaveGame(game,'X')
    assert.equal(left.leftFrom,phase)
    assert.equal(departureNotice(left,'O').title,'Host left.')
    assert.match(departureNotice(left,'O').message,phase==='roundOver'?/next round/:/rematch/)
    let state={game,lastSeen:{X:0,O:0}}
    for(let now=20000;now<=320000;now+=2000)state=updatePresence(state,'O',now)
    assert.equal(state.game.phase,'abandoned')
    assert.equal(state.game.leftFrom,phase)
    assert.equal(departureNotice(state.game,'O').title,'Host left.')
    assert.match(departureNotice(state.game,'O').message,/did not reconnect/)
    assert.equal(departureNotice(leaveGame(game,'O'),'X').title,'Opponent left.')
  }
})

test('Connect 5 requires five consecutive marks in every direction',()=>{
 for(const cells of [[0,1,2,3,4],[0,7,14,21,28],[0,8,16,24,32],[6,12,18,24,30]]){
  for(const mark of ['X','O']){
   const board=blankBoard();cells.slice(0,4).forEach(i=>board[i]=mark)
   assert.deepEqual(findWinningCells(board,cells[2],5),[])
   assert.deepEqual(findWinningCells(board,cells[2],4),cells.slice(0,4))
   board[cells[4]]=mark;assert.deepEqual(findWinningCells(board,cells[2],5),cells)
  }
 }
 const board=blankBoard();[0,1,2,3,4,5].forEach(i=>board[i]='X');assert.deepEqual(findWinningCells(board,3,5),[0,1,2,3,4,5])
 const gap=blankBoard();[0,1,2,4,5].forEach(i=>gap[i]='O');assert.deepEqual(findWinningCells(gap,2,5),[])
})
test('Connect 5 persists across rounds and rematches; old games default to Connect 4',()=>{
 let g=createGame('A',2,'B',5)
 assert.equal(g.connect,5)
 for(const [m,i] of [['X',0],['O',7],['X',1],['O',8],['X',2],['O',9],['X',3]])g=playMove(g,m,i)
 assert.equal(g.phase,'playing');assert.equal(g.score.X,0)
 g=playMove(g,'O',10);g=playMove(g,'X',4)
 assert.equal(g.phase,'roundOver');assert.equal(g.score.X,1)
 g=nextRound(g);assert.equal(g.connect,5)
 for(const [m,i] of [['O',0],['X',7],['O',1],['X',8],['O',2],['X',9],['O',3],['X',10],['O',4]])g=playMove(g,m,i)
 assert.equal(g.phase,'finished');assert.equal(g.winner,'draw');assert.equal(rematch(g).connect,5)
 const old=createGame('A',1,'B');delete old.connect;let legacy=old
 for(const [m,i] of [['X',0],['O',7],['X',1],['O',8],['X',2],['O',9],['X',3]])legacy=playMove(legacy,m,i)
 assert.equal(legacy.winner,'X');assert.equal(rematch(legacy).connect,4)
 for(const invalid of [3,6,'5',null])assert.throws(()=>createGame('A',1,'B',invalid))
})
test('Connect 5 can end in a draw on a full board',()=>{
 let g=createGame('A',1,'B',5);const b=Array.from({length:49},(_,i)=>(Math.floor(i/7)+Math.floor((i%7)/2))%2?'X':'O');b[48]=null;g={...g,board:b,turn:'X'};g=playMove(g,'X',48);assert.equal(g.winner,'draw');assert.equal(g.score.draws,1)
})

test('total round wins and losses accumulate across rematches without changing current scores',()=>{
 let g=createGame('A',2,'B');assert.deepEqual(getTotalScore(g),{X:0,O:0,draws:0})
 for(const [m,i] of [['X',0],['O',7],['X',1],['O',8],['X',2],['O',9],['X',3]])g=playMove(g,m,i)
 assert.deepEqual(g.score,{X:1,O:0,draws:0});assert.deepEqual(getTotalScore(g),g.score)
 g=nextRound(g);assert.equal(getTotalScore(g).X,1)
 for(const [m,i] of [['O',0],['X',7],['O',1],['X',8],['O',2],['X',9],['O',3]])g=playMove(g,m,i)
 assert.equal(g.winner,'draw');assert.deepEqual(getTotalScore(g),{X:1,O:1,draws:0})
 const previous=g;g=rematch(g);assert.deepEqual(g.score,{X:0,O:0,draws:0});assert.deepEqual(g.history,[]);assert.deepEqual(getTotalScore(g),{X:1,O:1,draws:0})
 for(const [m,i] of [['X',0],['O',7],['X',1],['O',8],['X',2],['O',9],['X',3]])g=playMove(g,m,i)
 assert.deepEqual(g.score,{X:1,O:0,draws:0});assert.deepEqual(getTotalScore(g),{X:2,O:1,draws:0});assert.deepEqual(getTotalScore(previous),{X:1,O:1,draws:0})
 assert.deepEqual(getTotalScore(JSON.parse(JSON.stringify(g))),getTotalScore(g));assert.deepEqual(getTotalScore(leaveGame(g,'O')),getTotalScore(g))
})
test('cumulative draws persist and legacy games retain their available current score',()=>{
 let g=createGame('A',1,'B',5);delete g.totalScore
 const board=Array.from({length:49},(_,i)=>(Math.floor(i/7)+Math.floor((i%7)/2))%2?'X':'O');board[48]=null
 g=playMove({...g,board,turn:'X'},'X',48);assert.deepEqual(getTotalScore(g),{X:0,O:0,draws:1})
 g=rematch(g);assert.deepEqual(getTotalScore(g),{X:0,O:0,draws:1});assert.deepEqual(g.score,{X:0,O:0,draws:0});assert.equal(g.connect,5)
 const legacy={...createGame('A',1,'B'),phase:'finished',winner:'X',score:{X:1,O:0,draws:0}};delete legacy.totalScore
 assert.deepEqual(getTotalScore(rematch(legacy)),{X:1,O:0,draws:0})
})

test('room expiration is two hours for waiting, playing, round-over and finished rooms',()=>{
 const now=100000
 for(const phase of ['waiting','playing','roundOver','finished'])assert.equal(roomExpiry({phase},now).getTime(),now+2*60*60*1000)
 assert.equal(ROOM_TTL_MS,7200000);assert.equal(ABANDONED_TTL_MS,120000)
 assert.equal(roomExpiry({phase:'abandoned'},now).getTime(),now+120000)
})
test('presence expiration shortens abandoned rooms and never renews them',()=>{
 const now=100000;const game=createGame('A',10,'B');const room={game,expiresAt:new Date(now+ROOM_TTL_MS)}
 const abandoned=leaveGame(game,'X');const expiry=presenceExpiry(room,{game:abandoned,disconnect:null},now)
 assert.equal(expiry.getTime(),now+ABANDONED_TTL_MS)
 assert.equal(presenceExpiry({...room,game:abandoned,expiresAt:expiry},{game:abandoned},now+60000).getTime(),expiry.getTime())
 assert.equal(presenceExpiry(room,{game,disconnect:null},now+2000).getTime(),room.expiresAt.getTime())
 const legacy={...room,expiresAt:new Date(now+24*60*60*1000)}
 assert.equal(presenceExpiry(legacy,{game,disconnect:null},now).getTime(),now+ROOM_TTL_MS)
})
test('disconnect grace is not cut short by expiration and timeout switches to abandoned TTL',()=>{
 const now=100000;const game=createGame('A',10,'B');const room={game,expiresAt:new Date(now+5000),lastSeen:{X:now,O:now-20000}}
 const presence=updatePresence(room,'X',now);assert.equal(presence.disconnect.deadline,now+RECONNECT_MS)
 const expiresAt=presenceExpiry(room,presence,now);assert.equal(expiresAt.getTime(),now+RECONNECT_MS+20000)
 let state={...room,...presence,expiresAt}
 for(let t=now+2000;t<=now+RECONNECT_MS;t+=2000){const next=updatePresence(state,'X',t);state={...state,...next,expiresAt:presenceExpiry(state,next,t)}}
 assert.equal(state.game.phase,'abandoned');assert.equal(state.game.leftBy,'O');assert.equal(state.expiresAt.getTime(),now+RECONNECT_MS+ABANDONED_TTL_MS)
})

test('five-minute reconnection allows a late return or voluntary departure',()=>{
 assert.equal(RECONNECT_MS,300000)
 const game=createGame('A',10,'B');let room={game,lastSeen:{X:0,O:0}}
 for(let now=20000;now<320000;now+=2000)room={...room,...updatePresence(room,'X',now)}
 assert.equal(room.disconnect.deadline,320000)
 const restored=updatePresence(room,'O',319999);assert.equal(restored.disconnect,null);assert.deepEqual(restored.game,game)
 const left=leaveGame(room.game,'X');assert.equal(left.phase,'abandoned')
 assert.equal(updatePresence(room,'O',320000).game.phase,'abandoned')
})
