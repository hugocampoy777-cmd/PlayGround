(() => {
  const socket=io();
  const $=s=>document.querySelector(s);
  const els={landing:$('#landing'),lobby:$('#lobby'),game:$('#game'),entryError:$('#entryError'),name:$('#playerName'),code:$('#roomCode'),inviteCode:$('#inviteCode'),seatList:$('#seatList'),seatCount:$('#seatCount'),start:$('#startBtn'),playerList:$('#playerList'),targetRank:$('#targetRank'),targetName:$('#targetName'),targetIcon:$('#targetIcon'),pile:$('#pile'),turnText:$('#turnText'),announcement:$('#announcement'),tableActions:$('#tableActions'),hand:$('#hand'),handCount:$('#handCount'),playBtn:$('#playBtn'),selectionHint:$('#selectionHint'),history:$('#history'),round:$('#roundNum'),counter:$('#playersCounter'),overlay:$('#overlay'),modal:$('#modalContent'),toast:$('#toast'),reactionFeed:$('#reactionFeed')};
  let state=null, roomCode='', selected=[], toastTimer, seenPhase='', soundOn=false, connectingToastShown=false;
  const suit={K:'♔',Q:'♕',A:'♙',J:'✦'}, names={K:'REY',Q:'REINA',A:'AS',J:'COMODÍN'};
  function show(view){[els.landing,els.lobby,els.game].forEach(x=>x.classList.add('hidden'));view.classList.remove('hidden');}
  function toast(text){els.toast.textContent=text;els.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>els.toast.classList.remove('show'),2400);}
  function err(text){els.entryError.textContent=text||'';}
  function name(){const n=els.name.value.trim()||'Jugador';localStorage.setItem('ultimoFarolName',n);return n;}
  els.name.value=localStorage.getItem('ultimoFarolName')||'';
  function createRoom(practice=false){
    if(!socket.connected){toast('El servidor aún se está conectando…');return;}
    const btn=practice?$('#practiceBtn'):$('#createBtn');
    if(btn.disabled)return;
    err(''); btn.disabled=true;
    socket.emit('create',{name:name(),practice});
  }
  $('#createBtn').onclick=()=>createRoom(false);
  $('#practiceBtn').onclick=()=>createRoom(true);
  $('#joinBtn').onclick=join;els.code.addEventListener('keydown',e=>{if(e.key==='Enter')join();});
  function join(){err('');const code=els.code.value.trim().toUpperCase();if(code.length<4){err('Escribe un código de sala válido.');return;}socket.emit('join',{code,name:name()});}
  socket.on('joined',({code})=>{roomCode=code;$('#inviteCode').textContent=code;$('#createBtn').disabled=false;$('#practiceBtn').disabled=false;show(els.lobby);});
  socket.on('errorMsg',text=>{err(text);$('#createBtn').disabled=false;$('#practiceBtn').disabled=false;});
  socket.on('state',s=>{state=s;roomCode=s.code;if(s.phase==='lobby'){renderLobby(s);show(els.lobby);}else{show(els.game);renderGame(s);if(s.phase==='roulette'&&seenPhase!=='roulette')roulette(s);if(s.phase!=='roulette'&&seenPhase==='roulette')els.overlay.classList.add('hidden');seenPhase=s.phase;}});
  socket.on('disconnect',()=>{connectingToastShown=true;toast('Se perdió la conexión. Intentando volver…');});
  socket.on('connect',()=>{if(state)toast('Conexión recuperada.');});
  function renderLobby(s){$('#inviteCode').textContent=s.code;els.seatCount.textContent=`${s.players.length} / 4 JUGADORES`;els.seatList.innerHTML='';for(let i=0;i<4;i++){const p=s.players[i];const d=document.createElement('div');d.className='seat'+(p?'':' empty');d.innerHTML=p?`<span class="avatar">${escapeHtml(p.name.slice(0,1).toUpperCase())}</span><span>${escapeHtml(p.name)}</span>${p.host?'<span class="seat-tag">ANFITRIÓN</span>':p.bot?'<span class="seat-tag">LA CASA</span>':''}`:'<span class="avatar">＋</span><span>Esperando jugador…</span>';els.seatList.append(d);}const isHost=s.isHost;els.start.disabled=!isHost||s.players.length<2;els.start.style.opacity=els.start.disabled?'.42':'1';els.start.querySelector('span').textContent=isHost?(s.players.length<2?'Esperando jugadores':'Repartir y empezar'):'Esperando al anfitrión';}
  els.start.onclick=()=>socket.emit('start',roomCode);
  $('#copyBtn').onclick=copyCode;$('#copyGameCode').onclick=copyCode;
  async function copyCode(){try{await navigator.clipboard.writeText(roomCode);toast('Código copiado: '+roomCode);}catch{toast('Código de mesa: '+roomCode);}}
  $('#leaveBtn').onclick=()=>{location.reload();};
  function renderGame(s){$('#gameRoomCode').textContent=s.code;els.round.textContent=String(s.round).padStart(2,'0');els.counter.textContent=`${s.players.filter(p=>!p.eliminated).length} / ${s.players.length}`;els.targetRank.textContent=s.target||'—';els.targetName.textContent=s.targetName?.toUpperCase()||'—';els.targetIcon.textContent=suit[s.target]||'♔';
    els.playerList.innerHTML='';s.players.forEach(p=>{const d=document.createElement('div');const isTurn=s.turn===p.id;d.className='player-row'+(p.eliminated?' eliminated':'')+(isTurn?' current':'');d.innerHTML=`<span class="avatar">${p.eliminated?'×':escapeHtml(p.name.slice(0,1).toUpperCase())}</span><span class="player-meta"><strong>${escapeHtml(p.name)}${p.id===socket.id?' (tú)':''}</strong><small>${p.eliminated?'ELIMINADO':isTurn?'SU TURNO':p.bot?'LA CASA':'EN LA MESA'}</small></span><span class="count">${p.eliminated?'':`▰ ${p.handCount}`}</span>`;els.playerList.append(d);});
    const count=s.pile.reduce((sum,x)=>sum+x.count,0);els.pile.innerHTML='';for(let i=0;i<Math.min(count,8);i++){const c=document.createElement('div');c.className='back-card';c.style.setProperty('--rot',`${(i-(Math.min(count,8)-1)/2)*5}deg`);c.innerHTML='<span>♠</span>';els.pile.append(c);}const last=s.lastPlay;const isMyTurn=s.turn===socket.id;const canChallenge=isMyTurn&&last&&last.playerId!==socket.id&&s.phase==='playing';
    if(s.phase==='finished'){const winner=s.players.find(p=>p.id===s.winner);els.turnText.textContent=winner?`${winner.name} gana la partida`:'La partida terminó';els.announcement.textContent='La casa recuerda quién tuvo el último farol.';els.tableActions.innerHTML='<button class="action-btn" onclick="location.reload()">VOLVER AL BAR</button>';}
    else if(s.phase==='roulette'){els.turnText.textContent='La ruleta decide…';els.announcement.textContent='Una recámara. Un último aliento.';els.tableActions.innerHTML='';}
    else {const player=s.players.find(p=>p.id===s.turn);els.turnText.textContent=isMyTurn?'Tu turno. Mantén la cara de póquer.':`Turno de ${player?.name||'…'}`;els.announcement.textContent=last?`${last.name} ha bajado ${last.count} ${last.count===1?'carta':'cartas'} boca abajo.`:'La mesa está limpia. ¿Quién rompe el silencio?';els.tableActions.innerHTML='';if(canChallenge){const b=document.createElement('button');b.className='action-btn danger';b.textContent='¡MENTIROSO!';b.onclick=()=>socket.emit('challenge',roomCode);els.tableActions.append(b);const hint=document.createElement('span');hint.style.cssText='font-size:8px;color:#e2d6c0';hint.textContent=' o juega tu mano';els.tableActions.append(hint);} }
    const oldSel=selected.slice();selected=[];els.hand.innerHTML='';s.hand.forEach((c,i)=>{const b=document.createElement('button');b.className='playing-card'+(c==='J'?' joker':'');b.setAttribute('aria-label',names[c]);b.title=names[c];b.innerHTML=`<span class="card-rank">${c==='J'?'★':c}</span><span class="card-suit">${suit[c]}</span><span class="card-name">${names[c]}</span>`;if(oldSel.includes(i)&&oldSel.length<4){b.classList.add('selected');selected.push(i);}b.onclick=()=>{if(!isMyTurn||s.phase!=='playing')return;if(b.classList.contains('selected')){b.classList.remove('selected');selected=selected.filter(x=>x!==i);}else if(selected.length<3){b.classList.add('selected');selected.push(i);}else toast('Puedes jugar un máximo de 3 cartas.');updatePlay(s);};els.hand.append(b);});els.handCount.textContent=s.hand.length;
    els.playBtn.disabled=!isMyTurn||s.phase!=='playing'||!selected.length;els.playBtn.onclick=()=>{if(!state||!selected.length)return;const cards=selected.map(i=>state.hand[i]);socket.emit('play',{code:roomCode,cards});selected=[];};els.selectionHint.textContent=isMyTurn?'Selecciona 1–3 cartas. Los comodines valen como objetivo.':'Las cartas de tu mano solo las ves tú.';
    els.history.innerHTML='';s.log.slice().reverse().forEach(item=>{const d=document.createElement('div');d.className='history-entry '+(item.type||'');const time=new Date(item.at).toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'});d.innerHTML=`<span class="time">${time}</span>${escapeHtml(item.text)}`;els.history.append(d);});els.history.scrollTop=0;
    els.reactionFeed.innerHTML=s.reactions.slice(-3).map(r=>`${escapeHtml(r.name)} ${r.emoji}`).join(' · ');
    if(s.lastResult?.done&&s.lastResult.roulettePlayer)els.announcement.textContent=s.lastResult.fired?`¡BANG! ${s.lastResult.roulettePlayer} queda fuera.`:`Clic… ${s.lastResult.roulettePlayer} sobrevive.`;
    updatePlay(s);
  }
  function updatePlay(s){els.playBtn.disabled=!s||s.turn!==socket.id||s.phase!=='playing'||!selected.length;}
  function roulette(s){const r=s.lastResult||{};const me=r.loser===socket.id;const survivor=s.players.find(p=>p.id===r.loser);els.overlay.classList.remove('hidden');els.modal.innerHTML=`<div class="eyebrow"><span></span> EL VEREDICTO ESTÁ DADO <span></span></div><h2>${r.truthful?'La verdad duele.':'Farol descubierto.'}</h2><p>${escapeHtml(r.challenger||'Alguien')} acusó a ${escapeHtml(r.challenged||'un jugador')}. ${r.truthful?'La acusación era falsa.':'Las cartas no coincidían con el objetivo.'}<br><strong>${escapeHtml(survivor?.name||'Un jugador')}</strong> va al tambor.</p><div class="roulette-wheel" id="wheel"><div class="wheel-core">♠</div></div><p>${me?'Es tu turno. Pulsa el gatillo.':'La mesa aguanta la respiración…'}</p>${me?'<button id="triggerBtn" class="btn btn-primary"><span>Girar el tambor</span><span>↻</span></button>':'<div class="wait-label">ESPERANDO A QUE GIRE LA RULETA</div>'}`;
    const trigger=$('#triggerBtn');if(trigger)trigger.onclick=()=>{trigger.disabled=true;$('#wheel').classList.add('spin');setTimeout(()=>socket.emit('trigger',roomCode),780);};
  }
  document.querySelectorAll('.reaction-row button').forEach(b=>b.onclick=()=>{if(state)socket.emit('reaction',{code:roomCode,emoji:b.dataset.emoji});});
  $('#soundBtn').onclick=()=>{soundOn=!soundOn;$('#soundBtn').style.color=soundOn?'#d7aa68':'';toast(soundOn?'Sonido activado':'Sonido desactivado');};
  function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
})();
