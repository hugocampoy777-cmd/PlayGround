const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const $ = id => document.getElementById(id);
let W, H, dpr, running = false, last = 0, time = 0;
let score = 0, wave = 1, waveTimer = 0;
const keys = {};
const mouse = { x: 0, y: 0, down: false };
const player = { x: 0, y: 0, r: 16, speed: 210, hp: 100, angle: 0, cooldown: 0 };
let enemies = [], bullets = [], particles = [], casings = [];

function resize(){
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = W*dpr; canvas.height = H*dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  if(!running && !player.x){ player.x=W/2; player.y=H/2; }
}
addEventListener('resize', resize); resize();
addEventListener('keydown', e => { keys[e.key.toLower] = true; });
addEventListener('keyup', e => { keys[e.key.toLower] = false; });
canvas.addEventListener('mousemove', e => { mouse.x=e.clientX; mouse.y=e.clientY; });
canvas.addEventListener('mousedown', () => mouse.down=true);
addEventListener('mouseup', () => mouse.down=false);

const walls = [
  {x:.12,y:.18,w:.18,h:.055}, {x:.68,y:.16,w:.19,h:.055},
  {x:.43,y:.31,w:.14,h:.055}, {x:.20,y:.48,w:.14,h:.055},
  {x:.66,y:.48,w:.15,h:.055}, {x:.38,y:.66,w:.24,h:.055},
  {x:.12,y:.78,w:.16,h:.055}, {x:.75,y:.78,w:.13,h:.055},
  {x:.30,y:.24,w:.055,h:.13}, {x:.62,y:.30,w:.055,h:.15},
  {x:.82,y:.58,w:.055,h:.15}, {x:.17,y:.56,w:.055,h:.12}
].map(b=>({x:b.x*innerWidth,y:b.y*innerHeight,w:b.w*innerWidth,h:b.h*innerHeight}));

function rectsOverlap(x,y,r,rect){ return x+r>rect.x && x-r<rect.x+rect.w && y+r>rect.y && y-r<rect.y+rect.h; }
function blocked(x,y,r){ if(x-r<0||x+r>W||y-r<0||y+r>H)return true; return walls.some(w=>rectsOverlap(x,y,r,w)); }
function dist(a,b){ return Math.hypot(a.x-b.x,a.y-b.y); }

function spawnWave(){
  const count = 3 + wave*2;
  for(let i=0;i<count;i++){
    let x,y,tries=0;
    do{ x=40+Math.random()*(W-80); y=40+Math.random()*(H-80); tries++; } while((dist({x,y},player)<280||blocked(x,y,20))&&tries<100);
    const colors=['#aab7b5','#9fa99a','#c39c75','#87919a'];
    enemies.push({x,y,r:15,hp:45+wave*7,maxHp:45+wave*7, speed:55+Math.random()*20+wave*3, cooldown:Math.random()*1.2, angle:0, color:colors[i%colors.length], flash:0});
  }
  waveTimer=0;
}

function shoot(from,to,enemy=false){
  const a=Math.atan2(to.y-from.y,to.x-from.x);
  bullets.push({x:from.x+Math.cos(a)*25,y:from.y+Math.sin(a)*25,vx:Math.cos(a)*(enemy?300:680),vy:Math.sin(a)*(enemy?300:680),r:enemy?3:3.5,life:enemy?1.8:1.1,enemy,trail:[]});
  if(!enemy){ casings.push({x:player.x,y:player.y,vx:-Math.sin(a)*60+Math.cos(a)*20,vy:Math.cos(a)*60+Math.sin(a)*20,life:1}); }
}

function hitBurst(x,y,color,count=8){ for(let i=0;i<count;i++){ const a=Math.random()*Math.PI*2,s=40+Math.random()*180; particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.25+Math.random()*.35,color,r:1+Math.random()*3}); } }

function start(){
  score=0; wave=1; player.x=W/2; player.y=H/2; player.hp=100;
  enemies=[]; bullets=[]; particles=[]; casings=[]; spawnWave(); running=true; overlay.classList.add('hidden'); last=performance.now(); requestAnimationFrame(loop);
}
$('start').onclick=start;

function update(dt){
  time+=dt; player.cooldown-=dt;
  let dx=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);
  let dy=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0);
  if(dx||dy){ const l=Math.hypot(dx,dy); dx/=l; dy/=l; const nx=player.x+dx*player.speed*dt, ny=player.y+dy*player.speed*dt; if(!blocked(nx,player.y,player.r))player.x=nx; if(!blocked(player.x,ny,player.r))player.y=ny; }
  player.angle=Math.atan2(mouse.y-player.y,mouse.x-player.x);
  if(mouse.down&&player.cooldown<=0){ shoot(player,{x:mouse.x,y:mouse.y}); player.cooldown=.12; }

  for(let i=enemies.length-1;i>=0;i--){
    const e=enemies[i]; e.flash-=dt; e.cooldown-=dt; e.angle=Math.atan2(player.y-e.y,player.x-e.x);
    const d=dist(e,player);
    if(d>230){
      const nx=e.x+Math.cos(e.angle)*e.speed*dt, ny=e.y+Math.sin(e.angle)*e.speed*dt;
      if(!blocked(nx,e.y,e.r))e.x=nx; else e.angle+=1.8;
      if(!blocked(e.x,ny,e.r))e.y=ny;
    } else if(d<150){
      e.x-=Math.cos(e.angle)*e.speed*.55*dt; e.y-=Math.sin(e.angle)*e.speed*.55*dt;
    }
    if(d<520&&e.cooldown<=0){ shoot(e,player,true); e.cooldown=1.1+Math.random()*1.2-wave*.04; }
  }

  for(let i=bullets.length-1;i>=0;i--){
    const b=bullets[i]; b.life-=dt; b.trail.push({x:b.x,y:b.y}); if(b.trail.length>5)b.trail.shift(); b.x+=b.vx*dt; b.y+=b.vy*dt;
    if(blocked(b.x,b.y,2)||b.life<=0){ bullets.splice(i,1); continue; }
    if(b.enemy){ if(dist(b,player)<player.r){ player.hp-=7; hitBurst(b.x,b.y,'#ef9c55',5); bullets.splice(i,1); if(player.hp<=0)endGame(false); } }
    else{ for(let j=enemies.length-1;j>=0;j--){ const e=enemies[j]; if(dist(b,e)<e.r){ e.hp-=25; e.flash=.08; hitBurst(b.x,b.y,'#d9c18b',7); bullets.splice(i,1); if(e.hp<=0){ hitBurst(e.x,e.y,'#b86143',16); score+=100; enemies.splice(j,1); } break; } } }
  }
  for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.96;p.vy*=.96;if(p.life<=0)particles.splice(i,1);}
  for(let i=casings.length-1;i>=0;i--){const c=casings[i];c.life-=dt;c.x+=c.vx*dt;c.y+=c.vy*dt;if(c.life<=0)casings.splice(i,1);}

  if(enemies.length===0){ waveTimer+=dt; if(waveTimer>2){ wave++; spawnWave(); } }
  $('wave').textContent=String(wave).padStart(2,'0'); $('count').textContent=String(enemies.length).padStart(2,'0'); $('score').textContent=String(score).padStart(4,'0'); $('healthFill').style.width=Math.max(0,player.hp)+'%';
}

function drawFloor(){
  ctx.fillStyle='#10191f'; ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='rgba(105,125,132,.08)'; ctx.lineWidth=1;
  const grid=64; for(let x=(time*3)%grid;x<W;x+=grid){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();} for(let y=(time*1.2)%grid;y<H;y+=grid){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
  ctx.fillStyle='rgba(227,236,230,.025)'; ctx.fillRect(W*.08,H*.1,W*.84,H*.8);
}
function drawWall(w){
  ctx.fillStyle='#38464a'; ctx.fillRect(w.x,w.y,w.w,w.h);
  ctx.fillStyle='#566568'; ctx.fillRect(w.x,w.y,w.w,4);
  ctx.strokeStyle='rgba(9,13,16,.45)'; ctx.strokeRect(w.x+.5,w.y+.5,w.w-1,w.h-1);
  ctx.fillStyle='rgba(4,8,10,.18)'; for(let x=w.x+10;x<w.x+w.w;x+=24)ctx.fillRect(x,w.y+9,12,3);
}
function drawPerson(p,enemy=false){
  ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.angle||0);
  ctx.fillStyle='rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(-2,8,18,12,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle=enemy?(p.flash>0?'#f0c29b':p.color):'#d3c1a2'; ctx.beginPath(); ctx.arc(0,0,p.r,0,Math.PI*2); ctx.fill();
  ctx.fillStyle=enemy?'#263136':'#263d45'; ctx.beginPath(); ctx.arc(4,0,p.r*.72,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#171d20'; ctx.fillRect(8,-5,24,10);
  ctx.fillStyle='#aeb7b5'; ctx.fillRect(20,-3,17,6);
  ctx.restore();
  if(enemy&&p.hp<p.maxHp){ctx.fillStyle='#20292d';ctx.fillRect(p.x-18,p.y-25,36,4);ctx.fillStyle='#d77a55';ctx.fillRect(p.x-18,p.y-25,36*(p.hp/p.maxHp),4);}
}
function draw(){
  drawFloor(); walls.forEach(drawWall);
  casings.forEach(c=>{ctx.fillStyle='#c7ad70';ctx.fillRect(c.x,c.y,4,2);});
  enemies.forEach(e=>drawPerson(e,true)); drawPerson(player);
  bullets.forEach(b=>{ctx.strokeStyle=b.enemy?'rgba(239,123,75,.25)':'rgba(255,218,148,.35)';ctx.lineWidth=2;ctx.beginPath();for(let i=0;i<b.trail.length;i++){const t=b.trail[i];i?ctx.lineTo(t.x,t.y):ctx.moveTo(t.x,t.y);}ctx.stroke();ctx.fillStyle=b.enemy?'#ef7b4b':'#ffd994';ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,Math.PI*2);ctx.fill();});
  particles.forEach(p=>{ctx.globalAlpha=Math.min(1,p.life*3);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;});
  ctx.strokeStyle='rgba(238,170,69,.7)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(mouse.x,mouse.y,8,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(mouse.x-13,mouse.y);ctx.lineTo(mouse.x-4,mouse.y);ctx.moveTo(mouse.x+4,mouse.y);ctx.lineTo(mouse.x+13,mouse.y);ctx.moveTo(mouse.x,mouse.y-13);ctx.lineTo(mouse.x,mouse.y-4);ctx.moveTo(mouse.x,mouse.y+4);ctx.lineTo(mouse.x,mouse.y+13);ctx.stroke();
}
function loop(now){ if(!running)return; const dt=Math.min((now-last)/1000,.033); last=now; update(dt); draw(); if(running)requestAnimationFrame(loop); }
function endGame(win){ running=false; overlay.classList.remove('hidden'); overlay.queryHTML=overlay.innerHTML; overlay.querySelector('.panel').innerHTML=win?'<h1>ES <em>OFICIAL</em></h1><p>Zona asegurada.</p>':'<h1>HAS <em>CAÍDO</em></h1><p>Oleada '+wave+' · '+score+' puntos</p>'; overlay.querySelector('.panel').insertAdjacentHTML('beforeend','<button id="restart">REINTENTAR</button>'); $('restart').onclick=start; draw(); }
draw();
