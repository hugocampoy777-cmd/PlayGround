const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static('public'));
app.get('/health', (_, res) => res.json({ ok: true }));

const rooms = new Map();
const RANKS = ['K', 'Q', 'A'];
const rankName = { K: 'Rey', Q: 'Reina', A: 'As' };
const uid = () => crypto.randomBytes(3).toString('hex').toUpperCase();
const shuffle = a => { for (let i=a.length-1;i>0;i--) { const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const active = room => room.players.filter(p => !p.eliminated);
const nextIndex = (room, from) => {
  for (let step=1;step<=room.players.length;step++) { const i=(from+step)%room.players.length; if (!room.players[i].eliminated) return i; }
  return from;
};
function deal(room) {
  room.target = RANKS[Math.floor(Math.random()*RANKS.length)];
  const deck = shuffle(['K','K','K','K','K','Q','Q','Q','Q','Q','A','A','A','A','A','J','J','J','J','J']);
  active(room).forEach(p => { p.hand = deck.splice(0,5); });
  room.turn = room.players.findIndex(p => !p.eliminated);
  room.playedThisRound = new Set(); room.pile=[]; room.lastPlay=null; room.round++;
}
function publicRoom(room, recipient) {
  const self = room.players.find(p=>p.id===recipient);
  const lastPlay=room.lastPlay?{playerId:room.lastPlay.playerId,name:room.lastPlay.name,count:room.lastPlay.cards.length}:null;
  const lastResult=room.lastResult?{...room.lastResult,cards:undefined}:room.lastResult;
  return {
    code: room.code, phase: room.phase, host: room.host, target: room.target, targetName:rankName[room.target],
    turn: room.players[room.turn]?.id, round: room.round, pile:room.pile, lastPlay,
    players:room.players.map(p=>({id:p.id,name:p.name,handCount:p.hand.length,eliminated:p.eliminated,bot:p.bot,host:p.id===room.host})),
    hand:self?.hand||[], log:room.log.slice(-30), winner:room.winner, chamber:room.chamber,
    shotCount:room.shotCount, lastResult, reactions:room.reactions.slice(-6),
    isHost:self?.id===room.host, practice:room.practice
  };
}
function sendRoom(room) { for(const p of room.players) if(!p.bot) io.to(p.id).emit('state', publicRoom(room,p.id)); }
function log(room,text,type='') { room.log.push({text,type,at:Date.now()}); }
function draw(player,n) { const pool=['K','Q','A','J']; for(let i=0;i<n;i++) player.hand.push(pool[Math.floor(Math.random()*pool.length)]); }
function winCheck(room) { const survivors=active(room); if(survivors.length<=1) { room.phase='finished'; room.winner=survivors[0]?.id||null; log(room, room.winner?`${survivors[0].name} se queda con la mesa.`:'La mesa queda vacía.'); return true; } return false; }
function refill(room) {
  room.players.forEach(p=>{ if(!p.eliminated) { if(p.hand.length<5) draw(p,5-p.hand.length); } });
  room.round++; room.target=RANKS[Math.floor(Math.random()*RANKS.length)]; room.pile=[]; room.playedThisRound=new Set();
  log(room,`Nueva mano. La carta objetivo es ${rankName[room.target]}.`);
}
function scheduleBot(room) {
  if(!room) return;
  if(room.phase==='roulette') {
    const doomed=room.players.find(p=>p.id===room.rouletteLoser);
    if(doomed?.bot) setTimeout(()=>{ if(rooms.get(room.code)===room && room.phase==='roulette') pullTrigger(room); }, 1250);
    return;
  }
  if(room.phase!=='playing') return;
  const p=room.players[room.turn]; if(!p?.bot) return;
  setTimeout(()=>{
    if(rooms.get(room.code)!==room || room.phase!=='playing' || room.players[room.turn]!==p) return;
    if(room.lastPlay && Math.random()<0.24) resolveChallenge(room,p.id);
    else {
      const n=Math.min(p.hand.length,1+Math.floor(Math.random()*2));
      const cards=p.hand.splice(0,n); room.pile.push({by:p.id,count:n}); room.lastPlay={playerId:p.id,name:p.name,cards}; room.playedThisRound.add(p.id);
      log(room,`${p.name} baja ${n} ${n===1?'carta':'cartas'} boca abajo.`,'play');
      room.turn=nextIndex(room,room.turn);
      if(room.playedThisRound.size>=active(room).length) refill(room);
      sendRoom(room); scheduleBot(room); return;
    }
    sendRoom(room); scheduleBot(room);
  }, 1100+Math.random()*1000);
}
function startGame(room) {
  if(active(room).length<2) return false;
  room.phase='playing'; room.log=[]; room.round=0; room.shotCount=0; room.bullet=Math.floor(Math.random()*6); room.chamber=0; room.lastResult=null;
  room.players.forEach(p=>{p.eliminated=false;p.hand=[];});
  log(room,'La partida empieza. Buena suerte.'); deal(room); log(room,`Carta objetivo: ${rankName[room.target]}.`);
  sendRoom(room); scheduleBot(room); return true;
}
function resolveChallenge(room, challengerId) {
  const last=room.lastPlay; if(!last) return false;
  const challenged=room.players.find(p=>p.id===last.playerId); const challenger=room.players.find(p=>p.id===challengerId);
  if(!challenged || !challenger || challenged.eliminated || challenger.eliminated) return false;
  const truthful=last.cards.every(c=>c===room.target||c==='J');
  log(room,`${challenger.name} grita ¡MENTIROSO!`,'challenge');
  log(room,`${challenged.name} reveló ${last.cards.map(c=>c==='J'?'Comodín':rankName[c]).join(', ')}. ${truthful?'¡Decía la verdad!':'¡Era un farol!'}`,'reveal');
  room.lastResult={challenger:challenger.name,challenged:challenged.name,truthful,loser:truthful?challenger.id:challenged.id,cards:last.cards};
  room.rouletteLoser=truthful?challenger.id:challenged.id;
  room.phase='roulette';
  log(room,`${truthful?challenger.name:challenged.name} va a la ruleta rusa.`,'danger');
  sendRoom(room); return true;
}
function pullTrigger(room) {
  const loser=room.players.find(p=>p.id===room.rouletteLoser); if(!loser) return;
  room.shotCount++;
  const fired=room.chamber===room.bullet;
  room.lastResult={...room.lastResult,roulettePlayer:loser.name,fired,shot:room.chamber+1};
  if(fired) { loser.eliminated=true; log(room,`¡BANG! ${loser.name} queda fuera.`, 'danger'); }
  else { log(room,`Clic. ${loser.name} sobrevive a la recámara ${room.chamber+1}.`, 'safe'); }
  room.chamber=(room.chamber+1)%6;
  if(winCheck(room)) { room.phase='finished'; sendRoom(room); return; }
  room.phase='playing'; room.lastPlay=null; room.pile=[]; room.playedThisRound=new Set();
  if(fired) {
    const i=room.players.indexOf(loser); room.turn=nextIndex(room,i);
    loser.hand=[];
  } else room.turn=room.players.indexOf(loser);
  if(active(room).some(p=>p.hand.length===0)) refill(room);
  else { room.target=RANKS[Math.floor(Math.random()*RANKS.length)]; room.round++; log(room,`Nueva mano. La carta objetivo es ${rankName[room.target]}.`); }
  room.lastResult={...room.lastResult,done:true}; sendRoom(room); scheduleBot(room);
}
io.on('connection', socket => {
  socket.on('create', ({name,practice=false}={}) => {
    const code=uid(); const host={id:socket.id,name:(name||'Jugador').slice(0,18),hand:[],eliminated:false,bot:false};
    const room={code,host:socket.id,players:[host],phase:'lobby',target:null,turn:0,round:0,pile:[],lastPlay:null,log:[],winner:null,practice,bullet:0,chamber:0,shotCount:0,lastResult:null,playedThisRound:new Set(),reactions:[]};
    if(practice) for(let i=1;i<=3;i++) room.players.push({id:`bot-${i}-${code}`,name:['El Zorro','La Dama','Tragaperras'][i-1],hand:[],eliminated:false,bot:true});
    rooms.set(code,room); socket.join(code); socket.emit('joined',{code}); sendRoom(room);
  });
  socket.on('join', ({code,name}={}) => {
    const room=rooms.get((code||'').toUpperCase()); if(!room) return socket.emit('errorMsg','No encontramos esa sala. Revisa el código.');
    if(room.phase!=='lobby') return socket.emit('errorMsg','La partida ya ha empezado.');
    if(room.players.length>=4) return socket.emit('errorMsg','La mesa está completa (máximo 4).');
    if(room.players.some(p=>p.id===socket.id)) return;
    room.players.push({id:socket.id,name:(name||'Jugador').slice(0,18),hand:[],eliminated:false,bot:false}); socket.join(room.code); socket.emit('joined',{code:room.code}); sendRoom(room);
  });
  socket.on('start', code => { const room=rooms.get(code); if(room?.host===socket.id && room.phase==='lobby' && startGame(room)){} else if(room?.host===socket.id) socket.emit('errorMsg','Se necesitan al menos 2 jugadores.'); });
  socket.on('play', ({code,cards}={}) => {
    const room=rooms.get(code); const p=room?.players.find(x=>x.id===socket.id);
    if(!p || room.phase!=='playing' || room.players[room.turn]!==p || !Array.isArray(cards) || cards.length<1 || cards.length>3 || cards.length>p.hand.length) return;
    const copy=[...p.hand]; for(const c of cards) { const i=copy.indexOf(c); if(i<0) return; copy.splice(i,1); }
    p.hand=copy; room.pile.push({by:p.id,count:cards.length}); room.lastPlay={playerId:p.id,name:p.name,cards}; room.playedThisRound.add(p.id);
    log(room,`${p.name} baja ${cards.length} ${cards.length===1?'carta':'cartas'} boca abajo.`,'play');
    room.turn=nextIndex(room,room.turn);
    if(room.playedThisRound.size>=active(room).length) refill(room);
    sendRoom(room); scheduleBot(room);
  });
  socket.on('challenge', code => {
    const room=rooms.get(code); const p=room?.players.find(x=>x.id===socket.id);
    if(!p || room.phase!=='playing' || room.players[room.turn]!==p || !room.lastPlay || p.id===room.lastPlay.playerId) return;
    resolveChallenge(room,p.id); scheduleBot(room);
  });
  socket.on('trigger', code => { const room=rooms.get(code); if(room?.phase==='roulette' && room.rouletteLoser===socket.id) pullTrigger(room); });
  socket.on('reaction', ({code,emoji}={}) => { const room=rooms.get(code); const p=room?.players.find(x=>x.id===socket.id); if(!p||!['🃏','👀','😂'].includes(emoji)) return; room.reactions.push({name:p.name,emoji}); sendRoom(room); });
  socket.on('disconnect',()=>{
    for(const room of rooms.values()) { const p=room.players.find(x=>x.id===socket.id); if(!p) continue;
      if(room.phase==='lobby') { room.players=room.players.filter(x=>x.id!==socket.id); if(room.host===socket.id) room.host=room.players.find(x=>!x.bot)?.id||''; if(!room.players.length) rooms.delete(room.code); else sendRoom(room); }
      else if(room.phase==='playing') { p.eliminated=true; p.hand=[]; log(room,`${p.name} abandonó la mesa.`); if(!winCheck(room)) { if(room.players[room.turn]===p) room.turn=nextIndex(room,room.turn); sendRoom(room); scheduleBot(room); } else sendRoom(room); }
    }
  });
});
const PORT=Number(process.env.PORT)||3000;
server.on('error', error => {
  console.error(`No se pudo iniciar el servidor en el puerto ${PORT}:`, error.message);
  process.exit(1);
});
server.listen(PORT,'0.0.0.0',()=>console.log(`Ultimo farol listo en puerto ${PORT}`));
