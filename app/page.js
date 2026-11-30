'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowDownRight, ArrowLeft, ArrowRight, Check, Circle, Copy, Crown, Gamepad2, Globe2, Hash, MessageCircle, Plus, Send, Sparkles, Trophy, Users, X, Zap } from 'lucide-react'
import { createGame, playMove, nextRound, rematch, addMessage, departureNotice, taunts, SIZE, DEFAULT_CONNECT, getTotalScore, RECONNECT_MS } from '../lib/game.js'

const STORAGE = 'quadclash.session.v1'
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const initial = { mode: 'online', form: 'create', name: '', rival: '', code: '', rounds: 10, connect: DEFAULT_CONNECT }

function Mark({ mark, size = 24 }) {
  return mark === 'X' ? <X size={size} strokeWidth={3.3} /> : <Circle size={size} strokeWidth={3.1} />
}
function Logo() {
  return <div className="brand"><span className="brand-icon"><X size={17}/><Circle size={13}/></span><span>quad<span className="accent">clash.</span></span></div>
}
function Preview() {
  const marks = { 1: 'O', 8: 'X', 9: 'O', 13: 'X', 16: 'X', 17: 'O', 24: 'X', 30: 'O', 32: 'X', 36: 'O', 42: 'X', 46: 'O' }
  return <div className="preview-wrap"><div className="preview-label"><span className="dot"/> THE ARENA <span>01 / 07</span></div><div className="preview-grid">{Array.from({length:49},(_,i)=><div key={i} className={`preview-cell ${marks[i] || ''} ${[8,16,24,32].includes(i)?'preview-win':''}`}>{marks[i] && <Mark mark={marks[i]} />}</div>)}</div><div className="preview-foot"><span><Zap size={15}/> FOUR IS ALL IT TAKES.</span><ArrowDownRight size={20}/></div></div>
}
async function api(action, payload = {}) {
  const opts = action === 'get' ? { cache: 'no-store', headers: { 'x-room-token': payload.token } } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) }
  const result = await fetch(action === 'get' ? `/api/room?code=${encodeURIComponent(payload.code)}` : '/api/room', opts)
  const data = await result.json()
  if (!result.ok) throw Object.assign(new Error(data.error || 'Something went wrong.'), { status: result.status })
  return data
}
function save(session) { try { localStorage.setItem(STORAGE, JSON.stringify(session)) } catch {} }
function erase() { try { localStorage.removeItem(STORAGE) } catch {} }

export default function Home() {
  const [form, setForm] = useState(initial)
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [connection, setConnection] = useState('connecting')
  const [copied, setCopied] = useState(false)
  const [chat, setChat] = useState('')
  const [dismissed, setDismissed] = useState(null)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [clock, setClock] = useState(0)
  const sessionRef = useRef(null)
  const busyRef = useRef(false)
  const chatScroll = useRef(null)
  const updateForm = (key, value) => setForm(old => ({ ...old, [key]: value }))
  function install(next) { sessionRef.current = next; setSession(next); save(next) }
  function accept(data, expected) {
    const current = sessionRef.current
    if (!current || current.mode !== 'online' || current.token !== expected || data.code !== current.code) return
    if (data.version >= (current.version ?? -1)) install({ ...current, ...data, receivedAt: Date.now(), token: expected, mode: 'online' })
  }
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE) || 'null')
      if (stored?.mode === 'local' && stored.game?.board?.length === 49) { sessionRef.current = stored; setSession(stored) }
      if (stored?.mode === 'online' && stored.code && stored.token) { sessionRef.current = stored; setSession(stored) }
      const code = new URLSearchParams(window.location.search).get('room')
      if (code) setForm(f => ({ ...f, mode: 'online', form: 'join', code: code.toUpperCase().slice(0,6) }))
    } catch { erase() }
    setReady(true)
  }, [])
  const onlineCode = session?.mode === 'online' ? session.code : null
  const onlineToken = session?.mode === 'online' ? session.token : null
  useEffect(() => {
    if (!onlineCode || !onlineToken) return
    let active = true
    setConnection('connecting')
    async function poll() {
      while (active) {
        try {
          const data = await api('get', { code: onlineCode, token: onlineToken })
          if (!active) return
          accept(data, onlineToken); setConnection('live')
        } catch (err) {
          if (!active) return
          setConnection('offline')
          if ([401,404].includes(err.status)) { sessionRef.current = null; setSession(null); erase(); setError(err.message); return }
        }
        await wait(document.hidden ? 8000 : 2000)
      }
    }
    poll()
    return () => { active = false }
  }, [onlineCode, onlineToken])
  const disconnectDeadline = session?.mode === 'online' ? session.disconnect?.deadline : null
  useEffect(() => {
    if (!disconnectDeadline) return
    setClock(Date.now())
    const timer = setInterval(() => setClock(Date.now()), 500)
    return () => clearInterval(timer)
  }, [disconnectDeadline])
  const lastMessageId = session?.game?.messages?.at(-1)?.id
  useEffect(() => { if (chatScroll.current) chatScroll.current.scrollTop = chatScroll.current.scrollHeight }, [lastMessageId])
  async function start(event) {
    event.preventDefault()
    if (busyRef.current) return
    busyRef.current = true; setBusy(true); setError(''); setDismissed(null)
    try {
      if (form.mode === 'local') install({ mode: 'local', game: createGame(form.name, form.rounds, form.rival, form.connect), match: 0 })
      else {
        const data = await api(form.form, { name: form.name, rounds: form.rounds, code: form.code, ...(form.form === 'create' ? { connect: form.connect } : {}) })
        install({ ...data, receivedAt: Date.now(), mode: 'online' }); setConnection('live')
      }
    } catch (err) { setError(err.message) }
    finally { busyRef.current = false; setBusy(false) }
  }
  async function action(type, payload = {}) {
    const current = sessionRef.current
    if (!current || busyRef.current) return false
    busyRef.current = true; setBusy(true); setError('')
    try {
      if (current.mode === 'local') {
        const g = current.game
        let game
        if (type === 'move') game = playMove(g, g.turn, payload.index)
        if (type === 'next') game = nextRound(g)
        if (type === 'rematch') game = rematch(g)
        if (type === 'chat') game = addMessage(g, g.turn, payload.text, crypto.randomUUID?.() || String(Date.now()))
        install({ ...current, game, match: (current.match || 0) + (type === 'rematch' ? 1 : 0) })
      } else {
        const data = await api(type, { ...payload, code: current.code, token: current.token, round: current.game.round, ply: current.game.board.filter(Boolean).length, match: current.match || 0 })
        accept(data, current.token); setConnection('live')
      }
      if (type === 'rematch') setDismissed(null)
      return true
    } catch (err) { setError(err.message); return false }
    finally { busyRef.current = false; setBusy(false) }
  }
  async function copy(value) {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1800) }
    catch { setError(`Copy this room code manually: ${session?.code}`) }
  }
  async function leave() {
    if (busyRef.current) return
    const current = sessionRef.current
    if (current?.mode === 'online' && current.game?.phase !== 'abandoned') {
      if (!await action('leave')) return
    }
    sessionRef.current = null; setSession(null); erase(); setError(''); setConfirmLeave(false); setDismissed(null); setChat('')
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }
  async function send(event) { event.preventDefault(); if (!chat.trim()) return; const sent = chat; if (await action('chat', { text: sent })) setChat(old => old === sent ? '' : old) }
  const game = session?.game
  const totalScore = game ? getTotalScore(game) : null
  const connect = game?.connect ?? DEFAULT_CONNECT
  const online = session?.mode === 'online'
  const leader = !online || session?.mark === 'X'
  const mine = !online || game?.turn === session?.mark
  const isWinner = !online || game?.winner === session?.mark
  const resultKey = `${session?.code || 'local'}-${session?.match || 0}`
  const departed = game?.phase === 'abandoned' ? departureNotice(game, session.mark) : null
  const disconnected = online && !!session.disconnect && game?.phase !== 'abandoned'
  const hostDisconnected = disconnected && session.mark === 'O' && session.disconnect.mark === 'X'
  const remaining = disconnected ? Math.max(0, Math.min(RECONNECT_MS / 1000, Math.ceil((session.disconnect.deadline - (Math.max(clock, session.receivedAt || 0) + (session.serverNow - session.receivedAt)))/1000))) : 0
  const countdown = `${String(Math.floor(remaining / 60)).padStart(2,'0')}:${String(remaining % 60).padStart(2,'0')}`
  const showResult = game?.phase === 'finished' && dismissed !== resultKey && !disconnected
  const disabled = busy || disconnected || game?.phase !== 'playing' || !mine || (online && connection !== 'live')
  return <main className="shell">
    <header className="topbar"><Logo/><div className="header-right"><span className="edition"><span className="dot"/> THE FOUR-IN-A-ROW CLUB</span>{session && <button className="ghost small" onClick={()=>setConfirmLeave(true)}><ArrowLeft size={16}/> Lobby</button>}<span className="version">V.01</span></div></header>
    {!ready ? <div className="loading"><Sparkles/> Loading the arena…</div> : !session ? <>
      <section className="lobby">
        <div className="hero"><div className="eyebrow"><span className="tag">7 × 7</span><span>SMALL BOARD. BIG EGO.</span></div><h1>Four in a<br/>row. <span className="outline">One</span><br/><span className="accent">champion<span className="period">.</span></span></h1><p>Outsmart your rival in a bigger, bolder tic-tac-toe. Line up four or five, stack your wins, and earn the crown.</p><div className="hero-stats"><div><strong>49</strong><span>Squares</span></div><div><strong>4 / 5</strong><span>To win</span></div><div><strong>20</strong><span>Max rounds</span></div></div><Preview/></div>
        <div className="lobby-card panel"><div className="card-heading"><span className="section-icon"><Gamepad2 size={24}/></span><span className="micro">MATCH SETUP / 01</span></div><h2>Enter the arena.</h2><p>Pick your battle style and bring a rival.</p><div className="mode-switch"><button type="button" className={form.mode==='online'?'selected':''} onClick={()=>{updateForm('mode','online');setError('')}}><Globe2 size={17}/> Online room</button><button type="button" className={form.mode==='local'?'selected':''} onClick={()=>{updateForm('mode','local');setError('')}}><Users size={17}/> Same device</button></div>
        {form.mode==='online' && <div className="tabs"><button className={form.form==='create'?'active':''} onClick={()=>{updateForm('form','create');setError('')}}><Plus size={16}/> Create room</button><button className={form.form==='join'?'active':''} onClick={()=>{updateForm('form','join');setError('')}}><Hash size={16}/> Join room</button></div>}
        <form className="setup-form" onSubmit={start}><label>Your nickname<input required maxLength={22} placeholder="e.g. The Grid King" value={form.name} onChange={e=>updateForm('name',e.target.value)}/></label>
        {form.mode==='local' && <label>Rival nickname<input required maxLength={22} placeholder="e.g. The Challenger" value={form.rival} onChange={e=>updateForm('rival',e.target.value)}/></label>}
        {form.mode==='online' && form.form==='join' ? <label>Room code<input required minLength={6} maxLength={6} className="code-input" placeholder="ABC234" value={form.code} onChange={e=>updateForm('code',e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''))}/></label> : <div className="range-field"><div className="range-head"><label htmlFor="rounds">Number of rounds</label><strong>{form.rounds}<small> RDS</small></strong></div><input id="rounds" type="range" min="1" max="20" value={form.rounds} style={{'--progress':`${(form.rounds-1)/19*100}%`}} onChange={e=>updateForm('rounds',Number(e.target.value))}/><div className="range-label"><span>01 · Quick duel</span><span>20 · Marathon</span></div><div className="presets">{[3,5,10,15,20].map(n=><button type="button" key={n} className={form.rounds===n?'chosen':''} onClick={()=>updateForm('rounds',n)}>{n}</button>)}</div></div>}
        {(form.mode==='local' || form.form==='create') && <div className="range-field"><div className="range-head"><label id="connect-label">Winning condition</label><strong>{form.connect}<small> IN A ROW</small></strong></div><div className="mode-switch" role="group" aria-labelledby="connect-label">{[4,5].map(n=><button type="button" key={n} className={form.connect===n?'selected':''} aria-pressed={form.connect===n} onClick={()=>updateForm('connect',n)}><Zap size={17}/> Connect {n}</button>)}</div><div className="range-label" style={{marginTop:8}}><span>Classic · 4 in a row</span><span>Challenge · 5 in a row</span></div></div>}
        {error && <div role="alert" className="error">{error}</div>}<button className="primary" disabled={busy} type="submit">{busy?'Entering…':form.mode==='local'?'Start local match':form.form==='create'?'Create my room':'Join the battle'}<ArrowRight size={20}/></button></form><div className="setup-note"><span className="dot"/>{form.mode==='online'?'Private room · Two players · No account needed':'Two rivals · One screen · No database needed'}</div></div>
      </section><footer className="lobby-footer"><span>DESIGNED FOR FRIENDLY RIVALRY.</span><span><Sparkles size={14}/> MAY THE BEST GRID WIN.</span></footer>
    </> : game?.phase === 'abandoned' ? <div className="modal-backdrop"><section className="panel leave-modal" role="dialog" aria-modal="true" aria-label="Room ended"><div className="waiting-icon"><Users size={29}/></div><h2>{departed.title}</h2><p>{departed.message}</p><button className="primary" disabled={busy} onClick={leave}><ArrowLeft size={18}/> Back to lobby</button></section></div> : game ? <>
      <div className="match-top"><div><div className="eyebrow"><span className="tag">{online?'ONLINE DUEL':'LOCAL DUEL'}</span>{online && <span className={`connection ${connection}`}><span className="dot"/>{connection==='live'?'SYNCED':connection==='connecting'?'CONNECTING':'RECONNECTING'}</span>}</div><h1>Battle <span className="accent">arena.</span></h1></div>{online && <div className="room-badge"><div><span>PRIVATE ROOM</span><strong>{session.code}</strong></div><button className="icon-button" aria-label="Copy room code" title="Copy room code" onClick={()=>copy(session.code)}>{copied?<Check size={19}/>:<Copy size={19}/>}</button></div>}</div>
      {error && <div role="alert" className="error match-error">{error}<button className="icon-button" aria-label="Dismiss error" onClick={()=>setError('')}><X size={16}/></button></div>}
      <div className="arena-layout"><aside className="score-panel panel"><div className="panel-title"><Trophy size={19}/><h2>Scoreboard</h2><span className="micro">LIVE</span></div>{['X','O'].map(mark=><div className={`player-card ${mark} ${game.turn===mark && game.phase==='playing'?'current':''}`} key={mark}><div className="player-top"><span className="player-mark"><Mark mark={mark}/></span><div className="player-info"><strong>{game.names[mark] || 'Waiting…'}</strong><span>{online && session.mark===mark?'YOU · ':''}{mark==='X'?'PLAYER 01':'PLAYER 02'}</span></div>{game.score[mark] > game.score[mark==='X'?'O':'X'] && <Crown size={18} className="crown"/>}</div><div className="player-bottom"><strong>{String(game.score[mark]).padStart(2,'0')}</strong><span>ROUND WINS</span></div><div className="player-totals" aria-label="Total round wins and losses across rematches"><div><span>TOTAL WINS</span><strong>{totalScore[mark]}</strong></div><div><span>TOTAL LOSSES</span><strong>{totalScore[mark==='X'?'O':'X']}</strong></div></div></div>)}<div className="draws"><span>Drawn rounds</span><strong>{game.score.draws}</strong></div><div className="total-draws"><span>All matches · total drawn rounds</span><strong>{totalScore.draws}</strong></div><div className="progress-title"><span>Match progress</span><strong>{game.history.length}/{game.totalRounds}</strong></div><div className="match-progress">{Array.from({length:game.totalRounds},(_,i)=><span key={i} title={`Round ${i+1}: ${game.history[i] || 'pending'}`} className={game.history[i]||''}/>)}</div><div className="rule-note"><Zap size={17}/><span>Connect {connect} or more in a straight line. No gravity, no tricks.</span></div></aside>
      <section className="board-panel panel"><div className="board-header"><div><span className="micro">7×7 / CONNECT {connect}</span><h2>Round {String(game.round).padStart(2,'0')} <span>/ {String(game.totalRounds).padStart(2,'0')}</span></h2></div><div className={`turn-pill ${game.turn}`}><Mark mark={game.turn} size={17}/>{game.phase==='waiting'?'Waiting':game.phase==='finished'?'Match over':game.phase==='roundOver'?'Round over':online?(mine?'Your turn':'Rival’s turn'):`${game.turn} to play`}</div></div><div className="board-wrap"><div className="coordinates top-coords">{'ABCDEFG'.split('').map(c=><span key={c}>{c}</span>)}</div><div className="coordinates side-coords">{Array.from({length:7},(_,i)=><span key={i}>{i+1}</span>)}</div><div className="board" role="group" aria-label="7 by 7 game board">{game.board.map((mark,i)=><button key={i} className={`cell ${mark||'empty'} ${game.winningCells.includes(i)?'winning':''} ${game.lastMove===i?'last':''} ${!mark&&!disabled?`can-play ${game.turn==='X'?'hint-x':'hint-o'}`:''}`} aria-label={`${'ABCDEFG'[i%SIZE]}${Math.floor(i/SIZE)+1}, ${mark||'empty'}`} disabled={disabled||!!mark} onClick={()=>action('move',{index:i})}>{mark?<Mark mark={mark} size={38}/>:<span className="cell-dot"/>}</button>)}</div>
      {game.phase==='waiting' && <div className="waiting-overlay"><div className="waiting-card"><div className="waiting-icon"><Users size={29}/></div><h3>Where’s your rival?</h3><p>Connect {connect} to win. Share the room code or invite link with your friend.</p><strong className="big-code">{session.code}</strong><button className="primary" onClick={()=>copy(`${window.location.origin}/?room=${session.code}`)}>{copied?'Copied!':'Copy invite link'}{copied?<Check size={18}/>:<Copy size={18}/>}</button><span className="waiting-status"><span className="dot"/> Waiting for player 2</span></div></div>}
      </div><div className="board-footer"><span><span className={`dot ${game.turn==='O'?'purple':''}`}/>{game.phase==='playing' ? `${game.names[game.turn]}'s move` : game.phase==='waiting' ? 'Invite a friend to start' : game.roundWinner==='draw'?'Round ended in a draw':`${game.names[game.roundWinner]} wins this round!`}</span><span>{game.board.filter(Boolean).length}/49 moves</span></div>
      {game.phase==='roundOver' && <div className="round-banner"><div><Trophy size={22}/><div><strong>{game.roundWinner==='draw'?'Nobody takes this one.':`${game.names[game.roundWinner]} takes the round!`}</strong><span>{leader?'Ready for another battle?':'Waiting for the room leader.'}</span></div></div>{leader&&<button className="primary compact" disabled={busy} onClick={()=>action('next')}>Next round <ArrowRight size={17}/></button>}</div>}
      {game.phase==='finished' && <div className="round-banner"><div><Crown size={22}/><div><strong>{game.winner==='draw'?'Match tied!':`${game.names[game.winner]} is champion!`}</strong><span>All {game.totalRounds} rounds complete.</span></div></div><button className="ghost" onClick={()=>setDismissed(null)}>View result</button>{leader&&<button className="primary compact" disabled={busy} onClick={()=>action('rematch')}>Rematch</button>}</div>}</section>
      <aside className="chat-panel panel"><div className="panel-title"><MessageCircle size={19}/><h2>Trash talk</h2><span className="micro">CHAT</span></div><div className="chat-disclaimer"><span className="dot"/> Keep it playful. Chats are temporary.</div><div className="messages" ref={chatScroll} role="log" aria-live="polite">{!game.messages.length && <div className="empty-chat"><MessageCircle size={34}/><strong>It’s quiet in here.</strong><span>Break the ice with a friendly challenge.</span></div>}{game.messages.map(m=><div key={m.id} className={`message ${m.mark} ${online&&m.mark===session.mark?'own':''}`}><div><span>{game.names[m.mark]}{online&&m.mark===session.mark?' (you)':''}</span><time>{new Date(m.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time></div><p>{m.text}</p></div>)}</div><form className="chat-form" onSubmit={send}><input aria-label="Chat message" maxLength={240} placeholder="Say something…" value={chat} onChange={e=>setChat(e.target.value)}/><button className="send" type="submit" aria-label="Send message" disabled={busy||!chat.trim()||game.phase==='waiting'}><Send size={18}/></button></form><div className="chat-bottom">{chat.length}/240 · Last 60 messages</div></aside></div>
      <footer className="lobby-footer"><span>QUADCLASH / THE FRIENDLY RIVALRY CLUB</span><span>PLAY SMART. WIN LOUD.</span></footer>
      {showResult && <div className="modal-backdrop"><section className={`result-modal panel ${game.winner==='draw'?'tie':isWinner?'victory':'defeat'}`} role="dialog" aria-modal="true" aria-label="Match result"><button className="close-modal icon-button" aria-label="Close result" onClick={()=>setDismissed(resultKey)}><X size={22}/></button>{game.winner!=='draw'&&isWinner&&<div className="confetti" aria-hidden="true">{Array.from({length:30},(_,i)=><i key={i} style={{'--i':i,'--left':`${(i*37)%100}%`,'--delay':`${(i%9)*.12}s`,'--color':['#a9f36b','#b6a0ff','#f6c96e','#fff'][i%4]}}/>)}</div>}<div className="mascot" aria-hidden="true">{game.winner==='draw'?'🤝':isWinner?'🏆':'🥲'}<span>✦</span><span>✧</span></div><span className="micro">MATCH COMPLETE / {game.totalRounds} ROUNDS</span><h2>{game.winner==='draw'?'Perfectly matched.':isWinner?'Crown secured!':'Defeated. GG!'}</h2><p className="champion-name">{game.winner==='draw'?'It’s a draw!':`${game.names[game.winner]} wins!`}</p><p>{game.winner==='draw'?'Neither rival takes the crown. Time for a rematch.':online&&isWinner?'The arena is yours. Enjoy the crown, champion!':taunts[game.taunt].replaceAll('{winner}',game.names[game.winner])}</p><div className="final-score"><div className="X"><Mark mark="X"/><strong>{game.score.X}</strong><span>{game.names.X}</span></div><span>VS</span><div className="O"><Mark mark="O"/><strong>{game.score.O}</strong><span>{game.names.O}</span></div></div>{leader?<button className="primary" disabled={busy} onClick={()=>action('rematch')}>Run it back <ArrowRight size={20}/></button>:<div className="setup-note">Waiting for the room leader to start a rematch.</div>}<button className="ghost" onClick={()=>setDismissed(resultKey)}>Back to scoreboard</button>{error&&<div className="error" role="alert">{error}</div>}</section></div>}
    </> : <div className="loading">Restoring your room…</div>}
    {disconnected && !confirmLeave && <div className="modal-backdrop"><section className="panel leave-modal" role="dialog" aria-modal="true" aria-label="Opponent disconnected"><div className="waiting-icon"><Users size={29}/></div><h2>{session.disconnect.mark===session.mark?'Reconnecting…':hostDisconnected?'Host disconnected.':'Opponent disconnected.'}</h2><p>{session.disconnect.mark===session.mark?'Restoring your connection.':(game.names[session.disconnect.mark] || 'Your opponent')+' lost connection. The match is paused while we wait.'}</p><strong className="big-code" aria-live="off">{countdown}</strong><p>{remaining>0?(hostDisconnected&&game.phase==='roundOver'?'Waiting for the host before the next round.':hostDisconnected&&game.phase==='finished'?'Waiting for the host before a rematch.':'The match resumes automatically if they reconnect.'):'Checking connection…'}</p><div className="waiting-status"><span className="dot"/> Waiting for reconnection</div><p>You can keep waiting or return to the lobby at any time.</p>{error && <div className="error" role="alert">{error}</div>}<button className="ghost" disabled={busy} onClick={()=>setConfirmLeave(true)}>Leave and return to lobby</button></section></div>}
    {confirmLeave && game?.phase !== 'abandoned' && <div className="modal-backdrop"><section className="panel leave-modal" role="dialog" aria-modal="true" aria-label="Leave match"><h2>Leave this match?</h2><p>Your saved seat will be cleared on this device. {online?'Your opponent will be notified and this room will end.':'Your local match will be lost.'}</p>{error && <div className="error" role="alert">{error}</div>}<button className="primary" disabled={busy} onClick={()=>setConfirmLeave(false)}>Keep playing</button><button className="ghost" disabled={busy} onClick={leave}>{busy?'Leaving…':'Leave and return to lobby'}</button></section></div>}
  </main>
}
