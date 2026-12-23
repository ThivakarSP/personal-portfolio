'use strict';
// The arcade shell owns the clock, score, input, particles and saved rankings.
// Each advanced game owns its rules and presentation.
const advancedGames = [];
function arcadeGame(id,title,genre,duration,path,how,init,update,draw,action,release,cancel){advancedGames.push({id,title,genre,duration,path,how,init,update,draw,action,release,cancel})}
const TAU=Math.PI*2, gold='#b48b42', violet='#8875b5', cyan='#508b95', danger='#b85f65', dark='#26322b';
const pos=(x,y)=>({x,y}), angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x), mag=(x,y)=>Math.hypot(x,y);
function move(p,target,dt,speed=9){p.x+=(target.x-p.x)*Math.min(1,dt*speed);p.y+=(target.y-p.y)*Math.min(1,dt*speed)}
function toward(p,target,dt,speed){const a=angle(p,target);p.x+=Math.cos(a)*speed*dt;p.y+=Math.sin(a)*speed*dt}
function bounded(p,pad=15){p.x=clamp(p.x,pad,W-pad);p.y=clamp(p.y,pad,H-pad)}
function status(name,value){const el=$('extra');if(el.dataset.label!==name||el.firstChild?.textContent!==name){el.dataset.label=name;el.replaceChildren(document.createTextNode(name),document.createElement('strong'))}else if(!el.querySelector('strong')){el.replaceChildren(document.createTextNode(name),document.createElement('strong'))}const output=el.querySelector('strong'),text=String(value);if(output.textContent!==text)output.textContent=text}
function note(message){if(phase!=='playing')return;if($('feedback').textContent!==message)$('feedback').textContent=message}
function ring(p,r,color=accent,width=2){ctx.beginPath();ctx.arc(p.x,p.y,r,0,TAU);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()}
function glow(p,r,color=accent){ctx.save();ctx.globalAlpha=.22;circle(p.x,p.y,r*1.7,color);ctx.globalAlpha=.48;circle(p.x,p.y,r*1.3,color);ctx.restore();circle(p.x,p.y,r,color)}
function bar(x,y,w,h,value,color=accent){ctx.fillStyle='#dce3d8';ctx.fillRect(x,y,w,h);ctx.fillStyle=color;ctx.fillRect(x,y,w*clamp(value,0,1),h)}
function poly(points,color,width=2){if(!points.length)return;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))ctx.lineTo(p.x,p.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke()}
function textAt(text,p,color=dark,size=13){label(text,p.x,p.y,color,size)}
function star(p,r=12,color=gold){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(elapsed*.9);ctx.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,l=i%2?r*.42:r;ctx.lineTo(Math.cos(a)*l,Math.sin(a)*l)}ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.restore()}
function player(p=state.player,r=12){glow(p,r,'#637d5a');ring(p,r+4,'#f7faf4');}
function damage(p=state.player,limit=.8){if(phase!=='playing'||elapsed-state.lastHit<limit)return false;state.lastHit=elapsed;state.lives--;playGameSound('damage');burst(p.x,p.y,danger,25);if(state.lives<=0)end('No lives remaining.');return true}
function pulseAt(p,r,color=accent){ring(p,r,color,3);ring(p,r*.63,color,1)}
function segDistance(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);return distance(p,{x:a.x+t*dx,y:a.y+t*dy})}
function inside(p,polygon){let yes=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes}return yes}
function shot(from,to,speed=240){const a=angle(from,to);return{x:from.x,y:from.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life:4}}
function fly(b,dt){b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;return b.life>0&&b.x>-25&&b.x<W+25&&b.y>-25&&b.y<H+25}
function shotDraw(b,color=gold){line(b.x,b.y,b.x-b.vx*.045,b.y-b.vy*.045,color,3);circle(b.x,b.y,5,color)}
// 1 — A shrinking arena, rivals that fight one another, and a timed dash.
arcadeGame('last-cursor','The Last Cursor','Battle royale',45,'M4 4h16v16H4zM8 8l8 4-4 2-2 4z','Move to avoid AI rivals. Click to dash through them, but stay inside the shrinking arena. Survive and eliminate as many rivals as possible.',
()=>{state.lives=3;state.dash=-10;state.player=pos(450,250);state.enemies=Array.from({length:7},(_,i)=>({x:450+310*Math.cos(i*TAU/7),y:250+170*Math.sin(i*TAU/7),speed:rand(70,112),id:i,stun:0,hp:3}));state.spawn=5},
dt=>{
    const s=state,p=s.player,margin=18+elapsed*2.8,dashing=elapsed-s.dash<.31;
    move(p,pointer,dt,dashing?28:8);
    if(dashing)toward(p,s.aim,dt,420);
    bounded(p);
    if(p.x<margin||p.x>W-margin||p.y<margin*.65||p.y>H-margin*.65)damage();
    if(phase!=='playing')return;
    const rivals=s.enemies.map(enemy=>({...enemy}));
    for(const enemy of s.enemies){
        const target=rivals.reduce((best,rival)=>rival.id!==enemy.id&&distance(rival,enemy)<distance(best,enemy)*.83?rival:best,p);
        toward(enemy,target,dt,enemy.speed+elapsed*1.8);
        bounded(enemy);
        if(distance(p,enemy)>=25)continue;
        if(dashing){
            enemy.dead=true;
            points(230,enemy.x,enemy.y);
        }else if(damage()){
            if(phase!=='playing')return;
            enemy.x=clamp(enemy.x+(enemy.x-p.x)*2,0,W);
            enemy.y=clamp(enemy.y+(enemy.y-p.y)*2,0,H);
        }
    }
    const survivors=s.enemies.filter(enemy=>!enemy.dead);
    const impacts=new Map();
    for(let i=0;i<survivors.length;i++){
        const first=survivors[i];
        for(const second of survivors.slice(i+1)){
            if(distance(first,second)>=21)continue;
            const pushX=(first.x-second.x)*dt*7,pushY=(first.y-second.y)*dt*7;
            for(const [enemy,sign] of [[first,1],[second,-1]]){
                const push=impacts.get(enemy)||{x:0,y:0};
                push.x+=pushX*sign;
                push.y+=pushY*sign;
                impacts.set(enemy,push);
            }
        }
    }
    for(const [enemy,push] of impacts){
        enemy.x+=push.x;
        enemy.y+=push.y;
        bounded(enemy);
        if(elapsed-enemy.stun<=.7)continue;
        enemy.stun=elapsed;
        enemy.hp--;
        if(enemy.hp<=0){enemy.dead=true;burst(enemy.x,enemy.y,danger,12)}
    }
    s.enemies=survivors.filter(enemy=>!enemy.dead);
    if(s.spawn<=0){s.spawn=4;s.enemies.push({...edge(),speed:100+elapsed,id:Math.random(),hp:3,stun:elapsed})}
    if(Math.floor(elapsed)>Math.floor(elapsed-dt))score+=15;
    status('LIVES',`${s.lives} · ${s.enemies.length} rivals`);
    note(elapsed-s.dash>1.6?'Dash ready':'Dash charging');
},
()=>{const s=state,m=18+elapsed*2.8;ctx.fillStyle='#f0d8d7';ctx.fillRect(0,0,W,m*.65);ctx.fillRect(0,H-m*.65,W,m*.65);ctx.fillRect(0,0,m,H);ctx.fillRect(W-m,0,m,H);ctx.setLineDash([9,6]);ctx.strokeStyle=danger;ctx.strokeRect(m,m*.65,W-m*2,H-m*1.3);ctx.setLineDash([]);for(const e of s.enemies){ctx.save();ctx.translate(e.x,e.y);ctx.rotate(angle(e,s.player)+Math.PI/2);ctx.fillStyle=danger;ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(10,12);ctx.lineTo(0,7);ctx.lineTo(-10,12);ctx.closePath();ctx.fill();ctx.restore()}player();if(elapsed-s.dash<.31)pulseAt(s.player,30+(elapsed-s.dash)*100,cyan);},
()=>{if(elapsed-state.dash>=1.6){state.dash=elapsed;state.aim={...pointer};burst(state.player.x,state.player.y,cyan,20)}});
// 2 — A physical elastic thread, with loop capture and spool tension.
arcadeGame('threadwalker','Threadwalker','Physics / dexterity',50,'M3 17c5-16 20 0 12 4S0 1 21 7','Drag the thread through golden eyelets in order. Circle wandering wisps to capture them inside a closed loop. Avoid red blades touching the thread.',
()=>{state.tail=Array.from({length:48},(_,i)=>({x:450-i*5,y:250,px:450-i*5,py:250}));state.rings=[crystal(),crystal(),crystal()];state.wisps=Array.from({length:4},()=>({...crystal(),a:rand(0,TAU)}));state.blades=[{x:240,y:115},{x:660,y:385}];state.lives=4;state.loopCooldown=-10},
dt=>{const s=state;move(s.player,pointer,dt,12);const chain=s.tail;chain[0].x=s.player.x;chain[0].y=s.player.y;for(let i=1;i<chain.length;i++){const p=chain[i],vx=(p.x-p.px)*.92,vy=(p.y-p.py)*.92;p.px=p.x;p.py=p.y;p.x+=vx;p.y+=vy}for(let pass=0;pass<4;pass++)for(let i=1;i<chain.length;i++){const a=chain[i-1],b=chain[i],d=distance(a,b)||1,f=(d-8)/d*.55,dx=(b.x-a.x)*f,dy=(b.y-a.y)*f;if(i>1){a.x+=dx;a.y+=dy}b.x-=dx;b.y-=dy}const target=s.rings[0];if(chain.some(p=>distance(p,target)<15)){points(100,target.x,target.y);s.rings.shift();s.rings.push(crystal());s.combo++}for(let i=0;i<s.wisps.length;i++){const w=s.wisps[i];w.x+=Math.cos(elapsed*1.1+w.a)*dt*30;w.y+=Math.sin(elapsed+w.a)*dt*30;bounded(w,35);if(elapsed-s.loopCooldown>.45){const closing=chain.findIndex((q,j)=>j>12&&distance(q,chain[0])<15);if(closing>12&&inside(w,chain.slice(0,closing+1))){points(400,w.x,w.y);s.wisps[i]={...crystal(),a:rand(0,TAU)};s.loopCooldown=elapsed}}}s.blades[0].x=230+Math.sin(elapsed*.7)*145;s.blades[1].y=290+Math.cos(elapsed*.9)*145;for(const b of s.blades)if(chain.some(p=>distance(p,b)<18)){if(damage(b,1.2)){s.combo=0;chain.forEach((p,i)=>{p.x=s.player.x-i*4;p.y=s.player.y;p.px=p.x;p.py=p.y})}}status('THREAD',`${s.lives} lives · ${s.combo} rings`)},
()=>{const s=state;for(const [i,r] of s.rings.entries()){ring(r,22,i===0?gold:'#c6cfc0',i===0?4:2);textAt(String(i+1),{x:r.x,y:r.y+5},i===0?gold:accent)}for(const w of s.wisps){glow(w,9,violet);ring(w,18+Math.sin(elapsed*5)*4,violet)}for(const b of s.blades){ctx.save();ctx.translate(b.x,b.y);ctx.rotate(elapsed*4);for(let i=0;i<6;i++){ctx.rotate(TAU/6);line(0,0,0,25,danger,5)}ctx.restore();circle(b.x,b.y,8,danger)}ctx.save();ctx.globalAlpha=.2;poly(s.tail,accent,10);ctx.restore();poly(s.tail,accent,3);player(s.player,9)},()=>{note('Close a loop around a violet wisp to capture it.')});
// 3 — Pull and release to launch; rebounds are deliberate and score bonuses.
arcadeGame('momentum','Momentum','Slingshot physics',55,'M2 18h7l5-13 7 4M9 18l11-9','Hold and drag anywhere to aim a slingshot, then release. Bounce Sage off walls and bumpers to collect stars. Consecutive hits during one launch earn bonus points.',
()=>{state.player={x:150,y:250,vx:0,vy:0};state.stars=Array.from({length:9},crystal);state.bumpers=[{x:350,y:130,r:40},{x:565,y:355,r:48},{x:690,y:130,r:32}];state.drag=null;state.shots=0;state.combo=0},
dt=>{const s=state,p=s.player;if(!s.drag){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.pow(.92,dt);p.vy*=Math.pow(.92,dt);for(const [axis,limit] of [['x',W],['y',H]])if(p[axis]<17||p[axis]>limit-17){p[axis]=clamp(p[axis],17,limit-17);p['v'+axis]*=-.92;burst(p.x,p.y,cyan,5)}for(const b of s.bumpers){const d=distance(p,b);if(d<b.r+17){const a=angle(b,p),nx=Math.cos(a),ny=Math.sin(a),dot=p.vx*nx+p.vy*ny;p.x=b.x+nx*(b.r+18);p.y=b.y+ny*(b.r+18);if(dot<0){p.vx-=2*dot*nx;p.vy-=2*dot*ny;points(30,p.x,p.y)}}}for(let i=0;i<s.stars.length;i++){const q=s.stars[i];if(distance(p,q)<27){s.combo++;points(100+s.combo*35,q.x,q.y);s.stars[i]=crystal()}}}status('CHAIN',`×${s.combo} · ${s.shots} launches`);},
()=>{const s=state,p=s.player;for(const b of s.bumpers){circle(b.x,b.y,b.r,'#dce7d7',accent);ring(b,b.r-7,accent);for(let i=0;i<8;i++)diamond(b.x+Math.cos(i*TAU/8+elapsed)*b.r*.72,b.y+Math.sin(i*TAU/8+elapsed)*b.r*.72,3,accent)}for(const q of s.stars)star(q);if(s.drag){const dx=s.drag.x-pointer.x,dy=s.drag.y-pointer.y,a=angle(pointer,s.drag),v=Math.min(280,mag(dx,dy));line(p.x,p.y,p.x-Math.cos(a)*v*.6,p.y-Math.sin(a)*v*.6,cyan,4);for(let i=1;i<=9;i++)circle(p.x+Math.cos(a)*v*i*.13,p.y+Math.sin(a)*v*i*.13,3,cyan)}sage(p.x,p.y);ring(p,17,accent)},
()=>{state.drag={...pointer};state.player.vx=state.player.vy=0;state.combo=0},()=>{const s=state;if(!s.drag)return;const a=angle(pointer,s.drag),v=clamp(distance(pointer,s.drag)*5,90,880);s.player.vx=Math.cos(a)*v;s.player.vy=Math.sin(a)*v;s.drag=null;s.shots++;burst(s.player.x,s.player.y,cyan,25)},()=>{state.drag=null});
// 4 — Every five seconds a recorded ghost repeats its path on a real plate.
function plate(p,on,color=accent){ctx.fillStyle=on?color:'#dce4d6';ctx.fillRect(p.x-30,p.y-26,60,52);ctx.strokeStyle=color;ctx.lineWidth=on?4:2;ctx.strokeRect(p.x-30,p.y-26,60,52);label(on?'ON':'OFF',p.x,p.y+5,on?'white':color,12)}
function ghost(p,color=violet){ctx.save();ctx.globalAlpha=.55;circle(p.x,p.y,15,color);ring(p,21,color);ctx.restore()}
function recordingAt(record,t){if(!record.length)return null;return record[Math.min(record.length-1,Math.floor(t*30))]}
arcadeGame('afterimage','Afterimage','Co-op with yourself',70,'M5 4h7v16H5zM12 8h7v12h-7z','Every five seconds a ghost repeats your previous movements. Stand on pressure plates with your ghosts to unlock the gate. More plates appear in each level.',
()=>{state.record=[];state.ghosts=[];state.cycle=0;state.sample=0;state.level=1;state.plates=[pos(220,250),pos(680,250)];state.open=0;state.exit=pos(450,78);state.player=pos(450,420)},
dt=>{const s=state,p=s.player;move(p,pointer,dt,10);s.cycle+=dt;s.sample+=dt;while(s.sample>=1/30){s.sample-=1/30;s.record.push({...p})}if(s.cycle>=5){s.cycle-=5;s.ghosts.push(s.record);if(s.ghosts.length>4)s.ghosts.shift();s.record=[];s.sample=0;burst(p.x,p.y,violet,24)}const ghosts=s.ghosts.map(r=>recordingAt(r,s.cycle)).filter(Boolean);s.active=s.plates.map(q=>[p,...ghosts].some(g=>distance(q,g)<35));if(s.active.every(Boolean))s.open=2.5;else s.open=Math.max(0,s.open-dt);if(s.open>0&&distance(p,s.exit)<40){points(500+s.level*150,s.exit.x,s.exit.y);s.level++;s.ghosts=[];s.record=[];s.cycle=0;s.sample=0;s.open=0;s.plates=Array.from({length:Math.min(4,s.level+1)},(_,i)=>pos(450+270*Math.cos(i*TAU/Math.min(4,s.level+1)),250+105*Math.sin(i*TAU/Math.min(4,s.level+1))));s.active=[];s.exit=pos(450,70);burst(450,70,gold,30)}status('ECHO IN',`${(5-s.cycle).toFixed(1)}s · L${s.level}`);note(`${s.ghosts.length} echo${s.ghosts.length!==1?'es':''} available · Hold plates together, then reach the gate.`)},
()=>{const s=state;for(let i=0;i<s.plates.length;i++){const p=s.plates[i];plate(p,s.active?.[i]);textAt('PLATE '+(i+1),{x:p.x,y:p.y+45},accent)}for(const record of s.ghosts){ctx.save();ctx.globalAlpha=.25;poly(record,violet,3);ctx.restore();const g=recordingAt(record,s.cycle);if(g)ghost(g)}ring(s.exit,42,s.open>0?gold:danger,5);ring(s.exit,30,s.open>0?gold:danger);textAt(s.open>0?'ENTER':'LOCKED',{x:s.exit.x,y:s.exit.y+5},s.open>0?gold:danger);player();bar(300,465,300,6,s.cycle/5,violet)},()=>{note('Your movements are recorded continuously. Use the five-second loop.')});
// 5 — Orbital mass, attraction, and dangerous larger objects.
function repositionAfterImpact(player, bodies){
    let best={x:450,y:250},clearance=-Infinity;
    for(const x of [130,290,450,610,770]){
        for(const y of [95,250,405]){
            const point={x,y};
            const gap=Math.min(...bodies.map(body=>distance(point,body)-body.r-player.r));
            if(gap>clearance){clearance=gap;best=point}
        }
    }
    Object.assign(player,best);
}
arcadeGame('event-horizon','Event Horizon','Gravity / growth',50,'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M3 12h18M12 5v14','Become a moving black hole. Absorb smaller bodies to grow. Hold to increase gravitational attraction, but avoid bodies bigger than you.',
()=>{state.player={x:450,y:250,r:20};state.bodies=Array.from({length:24},()=>({...crystal(),r:rand(7,44),vx:rand(-75,75),vy:rand(-75,75)}));state.lives=3;state.mass=0},
dt=>{const s=state,p=s.player;move(p,pointer,dt,pointer.down?3:7);for(const b of s.bodies){const d=distance(p,b),a=angle(b,p),force=(pointer.down?3100:650)/Math.max(24,d);b.vx+=Math.cos(a)*force*dt;b.vy+=Math.sin(a)*force*dt;b.vx*=Math.pow(.98,dt);b.vy*=Math.pow(.98,dt);b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.x<-50)b.x=W+45;if(b.x>W+50)b.x=-45;if(b.y<-50)b.y=H+45;if(b.y>H+50)b.y=-45;if(d<p.r+b.r*.55){if(b.r<p.r*.89){s.mass+=b.r;points(Math.round(b.r*8),b.x,b.y);p.r=Math.min(85,p.r+b.r*.09);Object.assign(b,edge(),{r:rand(7,Math.max(46,p.r*1.25)),vx:rand(-65,65),vy:rand(-65,65)})}else if(damage(p,1.4)){if(phase!=='playing')return;p.r=Math.max(16,p.r*.86);repositionAfterImpact(p,s.bodies);break}}}status('MASS',`${Math.round(p.r)} · ${s.lives} lives`)},
()=>{const p=state.player;for(const b of state.bodies){const c=b.r<p.r*.89?cyan:danger;ctx.save();ctx.globalAlpha=.25;line(b.x,b.y,b.x-b.vx*.2,b.y-b.vy*.2,c,b.r*.35);ctx.restore();circle(b.x,b.y,b.r,c);ring(b,b.r+4,c)}for(let i=0;i<5;i++){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(elapsed*(.7+i*.12));ctx.beginPath();ctx.ellipse(0,0,p.r+13+i*9,(p.r+13+i*9)*.67,0,0,TAU);ctx.strokeStyle=i%2?violet:cyan;ctx.globalAlpha=.65-i*.09;ctx.lineWidth=2;ctx.stroke();ctx.restore()}circle(p.x,p.y,p.r,'#1e2627');ring(p,p.r+2,'#6d7c8e',3);if(pointer.down)ring(p,p.r+68,cyan,2)},()=>{note('Gravity boost active while held.')});
// 6 — Draw finite barriers that redirect real projectiles into an enemy core.
arcadeGame('deadlock','Deadlock','Projectile strategy',45,'M3 5h18M8 2v6M4 15l16-6M5 21l14-9','Drag to draw reflective barriers. Reflect the enemy’s shots back into its core. Each wall has limited durability; protect your own core at the bottom.',
()=>{state.player=pos(450,420);state.core=pos(450,420);state.enemy=pos(450,58);state.walls=[];state.bullets=[];state.energy=100;state.drawStart=null;state.lives=5;state.hp=5},
dt=>{const s=state;s.energy=Math.min(100,s.energy+dt*18);s.enemy.x=450+Math.sin(elapsed*.82)*270;if(s.spawn<=0){s.spawn=Math.max(.28,.94-elapsed*.014);for(let i=0;i<(elapsed>20?2:1);i++){const b=shot(s.enemy,{x:s.core.x+rand(-120,120),y:s.core.y},rand(180,260));b.friendly=false;b.bounce=-10;s.bullets.push(b)}}s.bullets=s.bullets.filter(b=>{if(!fly(b,dt))return false;for(const w of s.walls){if(w.hp>0&&elapsed-b.bounce>.12&&segDistance(b,w.a,w.b)<12){const dx=w.b.x-w.a.x,dy=w.b.y-w.a.y,l=mag(dx,dy),nx=-dy/l,ny=dx/l,dot=b.vx*nx+b.vy*ny;b.vx-=2*dot*nx;b.vy-=2*dot*ny;b.friendly=true;b.bounce=elapsed;w.hp--;points(25,b.x,b.y);burst(b.x,b.y,cyan,8)}}if(b.friendly&&distance(b,s.enemy)<42){points(350,b.x,b.y);s.hp--;if(s.hp<=0){points(600,s.enemy.x,s.enemy.y);s.hp=5;burst(s.enemy.x,s.enemy.y,gold,45)}return false}if(!b.friendly&&distance(b,s.core)<40){damage(s.core,.25);return false}return true});s.walls=s.walls.filter(w=>w.hp>0&&elapsed-w.t<10);status('ENERGY',`${Math.floor(s.energy)}% · ${s.lives} lives`)},
()=>{const s=state;glow(s.enemy,25,danger);ring(s.enemy,36,danger,3);bar(s.enemy.x-32,s.enemy.y-53,64,5,s.hp/5,danger);glow(s.core,26,accent);ring(s.core,38,accent,4);for(const w of s.walls){line(w.a.x,w.a.y,w.b.x,w.b.y,cyan,6);line(w.a.x,w.a.y,w.b.x,w.b.y,'#f3fbf9',2);circle(w.a.x,w.a.y,5,cyan);circle(w.b.x,w.b.y,5,cyan)}for(const b of s.bullets)shotDraw(b,b.friendly?cyan:danger);if(s.drawStart)line(s.drawStart.x,s.drawStart.y,pointer.x,pointer.y,mag(pointer.x-s.drawStart.x,pointer.y-s.drawStart.y)*.22<=s.energy?accent:danger,4);textAt('DEFEND',{x:s.core.x,y:s.core.y+58},accent)},
()=>{state.drawStart={...pointer}},()=>{const s=state;if(!s.drawStart)return;const d=distance(pointer,s.drawStart),cost=d*.22;if(d>18&&cost<=s.energy){s.walls.push({a:s.drawStart,b:{...pointer},hp:4,t:elapsed});s.energy-=cost;burst(pointer.x,pointer.y,cyan,12)}else note('Wall must be long enough and within energy budget.');s.drawStart=null},()=>{state.drawStart=null});
// 7 — The only way to move is recoil from an aimed weapon.
arcadeGame('zero-gravity','Zero Gravity','Recoil / arcade',45,'M12 2v20M2 12h20M5 5l14 14M19 5 5 19','Aim and click or hold to fire. Each shot propels you in the opposite direction. Destroy drones and collect fuel stars without drifting into their shots.',
()=>{state.player={x:450,y:250,vx:0,vy:0};state.bullets=[];state.hostile=[];state.enemies=[];state.items=[crystal(),crystal()];state.lives=4;state.cooldown=-10},
dt=>{const s=state,p=s.player;if(pointer.down)game.action();p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.pow(.75,dt);p.vy*=Math.pow(.75,dt);if(p.x<16||p.x>W-16){p.vx*=-.8;p.x=clamp(p.x,16,W-16)}if(p.y<16||p.y>H-16){p.vy*=-.8;p.y=clamp(p.y,16,H-16)}if(s.spawn<=0){s.spawn=1.7;s.enemies.push({...edge(),fire:elapsed+rand(.6,2)})}for(const e of s.enemies){toward(e,p,dt,35+elapsed);if(elapsed>e.fire){e.fire=elapsed+rand(1.4,2.4);s.hostile.push(shot(e,p,155))}if(distance(p,e)<27)damage()}s.bullets=s.bullets.filter(b=>{if(!fly(b,dt))return false;const e=s.enemies.find(e=>!e.dead&&distance(e,b)<21);if(e){e.dead=true;points(150,e.x,e.y);return false}return true});s.enemies=s.enemies.filter(e=>!e.dead);s.hostile=s.hostile.filter(b=>{if(!fly(b,dt))return false;if(distance(b,p)<18){damage();return false}return true});for(let i=0;i<s.items.length;i++)if(distance(p,s.items[i])<25){points(200,p.x,p.y);s.items[i]=crystal()}status('HULL',`${s.lives} lives · ${Math.round(mag(p.vx,p.vy))} speed`)},
()=>{const s=state,p=s.player;for(const e of s.enemies){diamond(e.x,e.y,15,danger);ring(e,21,danger)}for(const b of s.bullets)shotDraw(b,cyan);for(const b of s.hostile)shotDraw(b,danger);for(const q of s.items)star(q);line(p.x,p.y,p.x-p.vx*.2,p.y-p.vy*.2,cyan,4);ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle(p,pointer)+Math.PI/2);ctx.fillStyle=dark;ctx.beginPath();ctx.moveTo(0,-18);ctx.lineTo(12,13);ctx.lineTo(0,7);ctx.lineTo(-12,13);ctx.closePath();ctx.fill();ctx.restore();ring(p,21,accent)},
()=>{const s=state,p=s.player;if(elapsed-s.cooldown<.24)return;s.cooldown=elapsed;const a=angle(p,pointer);s.bullets.push(shot(p,pointer,480));p.vx-=Math.cos(a)*76;p.vy-=Math.sin(a)*76;burst(p.x,p.y,cyan,6)});
// 8 — Gesture recognition casts three spells with real tradeoffs.
function glyph(points){if(points.length<2)return 'bolt';let length=0,turn=0,previous=null;for(let i=1;i<points.length;i++){const d=distance(points[i],points[i-1]);length+=d;if(d<3)continue;const a=angle(points[i-1],points[i]);if(previous!==null)turn+=Math.abs(Math.atan2(Math.sin(a-previous),Math.cos(a-previous)));previous=a}const direct=distance(points[0],points.at(-1));if(length>100&&direct<length*.26&&turn>2.5)return 'ward';if(turn>1.7&&length>100&&direct<length*.76)return 'storm';return 'bolt'}
arcadeGame('spellsmith','Spellsmith','Gesture combat',60,'M12 2l2 7 7 3-7 2-2 8-2-8-7-2 7-3z','Draw a straight line for Bolt, a loop for Ward, or a zigzag for Storm. Follow the boss’s affinity to land stronger attacks. Move away from its incoming magic.',
()=>{state.player=pos(450,390);state.boss={x:450,y:95,hp:100,max:100,level:1,type:0};state.gesture=null;state.magic=[];state.lives=4;state.cast=null;state.affinities=['bolt','ward','storm']},
dt=>{const s=state,b=s.boss;if(!s.gesture)move(s.player,pointer,dt,6);b.x=450+Math.sin(elapsed*.85)*195;b.type=Math.floor(elapsed/6)%3;if(s.gesture&&distance(s.gesture.at(-1),pointer)>5)s.gesture.push({...pointer});if(s.spawn<=0){s.spawn=Math.max(.35,1.2-b.level*.12);for(let i=0;i<b.level+1;i++)s.magic.push(shot(b,{x:s.player.x+rand(-130,130),y:s.player.y},145+b.level*20))}s.magic=s.magic.filter(m=>{if(!fly(m,dt))return false;if(distance(m,s.player)<24){if(s.cast?.type==='ward'&&elapsed-s.cast.t<1.3){points(35,m.x,m.y);return false}damage();return false}return true});status('BOSS',`${Math.ceil(b.hp)} HP · ${s.lives} lives`);note(`Affinity: ${s.affinities[b.type].toUpperCase()} · Draw its matching glyph.`)},
()=>{const s=state,b=s.boss,p=s.player,c=[gold,cyan,violet][b.type];glow(b,38,c);for(let i=0;i<6;i++){const a=i*TAU/6+elapsed;diamond(b.x+Math.cos(a)*54,b.y+Math.sin(a)*42,6,c)}bar(b.x-55,b.y-63,110,7,b.hp/b.max,c);textAt(s.affinities[b.type].toUpperCase(),{x:b.x,y:b.y+75},c,18);for(const m of s.magic)shotDraw(m,danger);if(s.gesture){poly(s.gesture,c,5);for(const q of s.gesture.filter((_,i)=>i%4===0))circle(q.x,q.y,4,c)}if(s.cast&&elapsed-s.cast.t<1.3){const v=(elapsed-s.cast.t)/1.3;ctx.save();ctx.globalAlpha=1-v;if(s.cast.type==='ward')pulseAt(p,40+v*115,cyan);else if(s.cast.type==='bolt')line(p.x,p.y,b.x,b.y,gold,14*(1-v)+2);else for(let i=0;i<7;i++)line(p.x,p.y,b.x+Math.sin(i*2+v*12)*55,b.y+Math.cos(i*3)*40,violet,5);ctx.restore()}sage(p.x,p.y);ring(p,15,accent)},
()=>{if(state.cast&&elapsed-state.cast.t<.4){note('Sage is recovering from the last spell.');return}state.gesture=[{...pointer}]},()=>{const s=state;if(!s.gesture)return;const type=glyph(s.gesture),b=s.boss,match=type===s.affinities[b.type];s.gesture=null;s.cast={type,t:elapsed};const amount=match?33:type==='ward'?8:14;b.hp-=amount;points(amount*5,b.x,b.y);if(type==='ward')s.magic=s.magic.filter(m=>distance(m,s.player)>145);if(b.hp<=0){points(500*b.level,b.x,b.y);b.level++;b.max=100+b.level*12;b.hp=b.max;burst(b.x,b.y,gold,50)}},()=>{state.gesture=null});
// 9 — Capacity planning and live failures, with distinct upgrade and repair decisions.
const serverLocations=[pos(210,170),pos(450,170),pos(690,170),pos(210,350),pos(450,350),pos(690,350)];
function failServer(node){
    node.online=false;
    node.health=0;
    state.lives--;
    playGameSound('damage');
    burst(node.x,node.y,danger,30);
    if(state.lives<=0)end('The system exceeded its outage budget.');
}
arcadeGame('architect','The Architect','Systems strategy',70,'M2 4h8v6H2zM14 4h8v6h-8zM8 15h8v7H8zM6 10v3h6v2M18 10v3h-6','Keep the distributed system online. Click a server to upgrade capacity or repair a failed node. Click the load balancer to redistribute traffic. Earn points for served requests; five overloads end the run.',
()=>{state.servers=serverLocations.map((p,i)=>({...p,cap:100,load:0,health:100,level:1,online:true,id:i}));state.cash=120;state.lives=5;state.route=0;state.requests=[];state.balancer=pos(450,42);state.traffic=0;state.throughput=0;state.failureAt=8;state.lastTick=0;state.player=pos(450,42)},
dt=>{
    const s=state;
    move(s.player,pointer,dt,13);
    s.traffic=160+elapsed*8+Math.max(0,Math.sin(elapsed*.7))*190;
    let live=s.servers.filter(node=>node.online);
    if(elapsed>s.failureAt&&live.length){
        s.failureAt=elapsed+rand(7,11);
        const node=live[Math.floor(rand(0,live.length))];
        failServer(node);
        live=live.filter(server=>server.online);
    }
    if(phase!=='playing')return;
    const totalCapacity=live.reduce((sum,node)=>sum+node.cap,0);
    let served=0;
    for(const node of s.servers){
        const share=s.route===1?node.cap/(totalCapacity||1):1/Math.max(1,live.length);
        const target=node.online?s.traffic*share*(s.route===0?(node.id%2?1.36:.64):1):0;
        node.load+=(target-node.load)*dt*2;
        if(!node.online)continue;
        if(node.load>node.cap*1.05)node.health-=dt*(node.load/node.cap-1)*34;
        else node.health=Math.min(100,node.health+dt*4);
        if(node.health<=0){failServer(node);if(phase!=='playing')return}
        else served+=Math.min(node.cap,node.load);
    }
    live=live.filter(server=>server.online);
    if(!live.length){end('All servers failed.');return}
    s.throughput=served;
    s.cash=Math.min(999,s.cash+served*dt*.025);
    if(Math.floor(elapsed*4)>Math.floor((elapsed-dt)*4)){
        score+=Math.floor(served*.07);
        s.requests.push({...s.balancer,target:live[Math.floor(rand(0,live.length))],t:elapsed});
    }
    s.requests=s.requests.filter(request=>elapsed-request.t<.8);
    status('BUDGET',`${Math.floor(s.cash)} · ${s.lives} SLO`);
    note(`${Math.round(served)} / ${Math.round(s.traffic)} req/s · ${s.route?'Capacity-weighted':'Round robin'} routing`);
},
()=>{const s=state;for(const n of s.servers){const c=n.online?n.load>n.cap?gold:accent:danger;line(s.balancer.x,s.balancer.y,n.x,n.y,n.online?'#b6c7ae':'#e1c0c0',2);ctx.fillStyle='#fff';ctx.fillRect(n.x-58,n.y-42,116,84);ctx.strokeStyle=c;ctx.lineWidth=3;ctx.strokeRect(n.x-58,n.y-42,116,84);textAt(n.online?`NODE ${n.id+1} / L${n.level}`:'OFFLINE',{x:n.x,y:n.y-19},c,12);bar(n.x-47,n.y-7,94,8,n.load/n.cap,c);bar(n.x-47,n.y+8,94,5,n.health/100,danger);textAt(n.online?`${Math.round(n.load)}/${n.cap} · $${45+n.level*15}`:'REPAIR $45',{x:n.x,y:n.y+29},c,11)}for(const q of s.requests){const t=(elapsed-q.t)/.8;circle(q.x+(q.target.x-q.x)*t,q.y+(q.target.y-q.y)*t,5,cyan)}circle(s.balancer.x,s.balancer.y,29,'#deead7',accent);textAt('LB',{x:s.balancer.x,y:s.balancer.y+5},accent,18);bar(190,460,520,8,s.throughput/Math.max(1,s.traffic),cyan)},
()=>{const s=state;if(distance(pointer,s.balancer)<45){s.route=1-s.route;burst(s.balancer.x,s.balancer.y,cyan,20);return}const n=s.servers.find(n=>Math.abs(n.x-pointer.x)<65&&Math.abs(n.y-pointer.y)<48);if(!n)return;const cost=n.online?45+n.level*15:45;if(s.cash<cost){note('Insufficient budget.');return}s.cash-=cost;if(n.online){n.cap+=65;n.level++;n.health=Math.min(100,n.health+40)}else{n.online=true;n.health=80;n.load=0}burst(n.x,n.y,accent,25);points(50,n.x,n.y)});
// 10 — A boss tracks repetitive shot directions and changes its attack pattern.
arcadeGame('sage-machine','Sage vs. The Machine','Adaptive boss',65,'M4 5h16v12H4zM8 2h8v3M8 10h2M14 10h2M9 17v4M15 17v4','Guide Sage around the arena and hold to fire toward the machine. It learns where you attack from and shields repeated angles. Change positions, avoid mines and defeat successive bosses.',
()=>{state.player=pos(450,420);state.boss={x:450,y:110,hp:100,max:100,level:1};state.shots=[];state.hostile=[];state.mines=[];state.pattern=[0,0,0,0];state.lives=4;state.cooldown=-10;state.shield=-1;state.adapt=4},
dt=>{const s=state,p=s.player,b=s.boss;move(p,pointer,dt,9);b.x=450+Math.sin(elapsed*.55)*185;if(pointer.down)game.action();if(elapsed>s.adapt){s.adapt=elapsed+4;s.shield=s.pattern.indexOf(Math.max(...s.pattern));s.pattern=s.pattern.map(v=>v*.4);burst(b.x,b.y,violet,18)}if(s.spawn<=0){s.spawn=Math.max(.32,1.05-b.level*.09);const mode=Math.floor(elapsed/6)%3;if(mode===0){for(let i=-1;i<=1;i++)s.hostile.push(shot(b,{x:p.x+i*90,y:p.y},190+b.level*15))}else if(mode===1){for(let i=0;i<10;i++){const a=i*TAU/10+elapsed;s.hostile.push({x:b.x,y:b.y,vx:Math.cos(a)*125,vy:Math.sin(a)*125,life:4})}}else{s.mines.push({x:p.x,y:p.y,t:elapsed});}}s.shots=s.shots.filter(q=>{if(!fly(q,dt))return false;if(distance(q,b)<40){if(q.sector===s.shield){burst(q.x,q.y,violet,7);return false}b.hp-=8;points(25,b.x,b.y);if(b.hp<=0){points(700*b.level,b.x,b.y);b.level++;b.max=100+b.level*15;b.hp=b.max;s.shield=-1;s.hostile=[];s.mines=[];burst(b.x,b.y,gold,50)}return false}return true});s.hostile=s.hostile.filter(q=>{if(!fly(q,dt))return false;if(distance(q,p)<20){damage();return false}return true});s.mines=s.mines.filter(m=>{const age=elapsed-m.t;if(age>1.1&&age<1.4&&distance(p,m)<70)damage();return age<1.55});status('MACHINE',`L${b.level} · ${s.lives} lives`);note(s.shield<0?'Machine analyzing your attacks.':'Purple shield blocks your favorite attack angle. Move around it.')},
()=>{const s=state,b=s.boss,p=s.player;circle(b.x,b.y,39,'#46534d');ring(b,47,accent,3);circle(b.x-13,b.y-5,6,danger);circle(b.x+13,b.y-5,6,danger);line(b.x-13,b.y+15,b.x+13,b.y+15,'#c7dfb8',4);if(s.shield>=0){ctx.beginPath();ctx.arc(b.x,b.y,54,s.shield*Math.PI/2-Math.PI/4,s.shield*Math.PI/2+Math.PI/4);ctx.lineWidth=11;ctx.strokeStyle=violet;ctx.stroke()}bar(b.x-55,b.y-64,110,8,b.hp/b.max,accent);for(const q of s.shots)shotDraw(q,cyan);for(const q of s.hostile)shotDraw(q,danger);for(const m of s.mines){const age=elapsed-m.t;ring(m,70,danger,age>1.1?9:2);circle(m.x,m.y,8+age*15,danger)}sage(p.x,p.y);ring(p,15,accent)},
()=>{const s=state;if(elapsed-s.cooldown<.19)return;s.cooldown=elapsed;const b=state.boss,p=state.player,a=(angle(b,p)+TAU+Math.PI/4)%TAU,sector=Math.floor(a/(Math.PI/2));s.pattern[sector]++;s.shots.push({...shot(p,b,510),sector});burst(p.x,p.y,cyan,3)});
// 11 — Explicit rewind lets the player build synchronized time loops against moving hazards.
arcadeGame('time-fracture','Time Fracture','Temporal puzzle',70,'M12 3a9 9 0 1 1-8 5M3 3v6h6M12 7v5l4 2','Record your movement, then click to rewind and spawn a replay of the previous four seconds. Use the replay to hold a switch while you cross the laser field and collect the time shard.',
()=>{state.player=pos(120,250);state.anchor=pos(120,250);state.record=[];state.echo=null;state.rewind=-10;state.sample=0;state.level=1;state.switch=pos(250,380);state.shard=pos(780,250);state.lives=4},
dt=>{const s=state,p=s.player;move(p,pointer,dt,8);s.sample+=dt;while(s.sample>=1/30){s.sample-=1/30;s.record.push({...p});if(s.record.length>120)s.record.shift()}const replay=s.echo?recordingAt(s.echo,elapsed-s.rewind):null;s.replay=replay&&elapsed-s.rewind<4?replay:null;s.open=[p,s.replay].filter(Boolean).some(q=>distance(q,s.switch)<46);const gate=450+Math.sin(elapsed*1.2)*50;if(!s.open&&Math.abs(p.x-gate)<14){if(damage(p,.9)){p.x=120;p.y=250}}if(s.open&&distance(p,s.shard)<36){points(600+s.level*120,s.shard.x,s.shard.y);s.level++;s.switch=pos(rand(130,300),rand(90,410));s.shard=pos(rand(710,820),rand(90,410));p.x=120;p.y=250;s.record=[];s.echo=null;burst(s.shard.x,s.shard.y,violet,35)}status('TIMELINE',`L${s.level} · ${s.lives} lives`);note(elapsed-s.rewind>4?'Rewind ready · Capture four seconds of movement.':'Echo is holding your past timeline.')},
()=>{const s=state,p=s.player,g=450+Math.sin(elapsed*1.2)*50;ctx.save();ctx.globalAlpha=.3;poly(s.record,cyan,3);ctx.restore();if(!s.open){line(g,0,g,H,danger,7);for(let i=0;i<10;i++)circle(g,(elapsed*120+i*60)%H,9,danger)}else{line(g,0,g,H,'#b7d4ae',3)}plate(s.switch,s.open,cyan);textAt('TIME SWITCH',{x:s.switch.x,y:s.switch.y+45},cyan,12);star(s.shard,25,violet);ring(s.shard,37,violet,3);if(s.replay)ghost(s.replay,cyan);player(p);if(elapsed-s.rewind<.45)pulseAt(p,30+(elapsed-s.rewind)*180,violet)},
()=>{const s=state;if(s.record.length<10||elapsed-s.rewind<4)return;s.echo=s.record.slice();const first=s.echo[0];s.player.x=first.x;s.player.y=first.y;Object.assign(pointer,first);s.record=[];s.rewind=elapsed;burst(first.x,first.y,violet,35)});
// 12 — A fresh randomized, connected maze with fog of war and roaming enemies.
function mazeBuild(){const cols=15,rows=9,cells=Array.from({length:cols*rows},(_,i)=>({i,x:i%cols,y:Math.floor(i/cols),walls:[true,true,true,true],seen:false}));const stack=[cells[0]];cells[0].seen=true;while(stack.length){const c=stack.at(-1),options=[[0,-1],[1,0],[0,1],[-1,0]].map(([dx,dy],d)=>({x:c.x+dx,y:c.y+dy,d})).filter(q=>q.x>=0&&q.x<cols&&q.y>=0&&q.y<rows&&!cells[q.y*cols+q.x].seen);if(!options.length){stack.pop();continue}const q=options[Math.floor(rand(0,options.length))],n=cells[q.y*cols+q.x];c.walls[q.d]=false;n.walls[(q.d+2)%4]=false;n.seen=true;stack.push(n)}return{cells,cols,rows,size:52,ox:60,oy:16}}
function mazeCenter(m,i){return{x:m.ox+(i%m.cols+.5)*m.size,y:m.oy+(Math.floor(i/m.cols)+.5)*m.size}}
function mazeNeighbors(m,i){const c=m.cells[i];return [-m.cols,1,m.cols,-1].map((d,idx)=>({i:i+d,wall:c.walls[idx]})).filter(q=>!q.wall).map(q=>q.i)}

function mazeInit(){state.maze=mazeBuild();state.cell=0;state.next=0;state.player=mazeCenter(state.maze,0);state.keys=[34,70,109];state.exit=state.maze.cells.length-1;state.walk=[];state.foes=[{cell:53,next:53,progress:0},{cell:99,next:99,progress:0}];state.lantern=-10;state.spawn=0;state.level=(state.level||0)+1}
arcadeGame('dungeon','Dungeon of One Dot','Maze / exploration',95,'M3 3h18v18H3zM3 8h12v5H9v8M15 3v5M15 13v8','Move the cursor to guide your dot through a dark maze. Collect three keys, avoid roaming spirits, and reach the exit. Click for a brief lantern pulse revealing more walls.',
()=>{state.lives=3;mazeInit()},
dt=>{const s=state,m=s.maze,p=s.player,at=mazeCenter(m,s.cell);if(distance(p,at)<3){const dx=pointer.x-at.x,dy=pointer.y-at.y,c=m.cells[s.cell],choices=[{d:dx>0?1:3,v:Math.abs(dx)},{d:dy>0?2:0,v:Math.abs(dy)}].sort((a,b)=>b.v-a.v);const choice=choices.find(q=>q.v>15&&!c.walls[q.d]);s.next=choice?s.cell+[-m.cols,1,m.cols,-1][choice.d]:s.cell}const next=mazeCenter(m,s.next??s.cell);if(distance(p,next)<5){s.cell=s.next??s.cell;p.x=next.x;p.y=next.y}else toward(p,next,dt,200);const key=s.keys.indexOf(s.cell);if(key>=0){s.keys.splice(key,1);points(250,p.x,p.y)}for(const e of s.foes){e.progress+=dt*(.78+s.level*.08);if(e.progress>=1){e.cell=e.next;const neighbors=mazeNeighbors(m,e.cell);e.next=neighbors[Math.floor(rand(0,neighbors.length))];e.progress=0}const a=mazeCenter(m,e.cell),b=mazeCenter(m,e.next);e.x=a.x+(b.x-a.x)*e.progress;e.y=a.y+(b.y-a.y)*e.progress;if(distance(e,p)<19&&damage(p,1.5)){s.cell=0;s.next=0;Object.assign(p,mazeCenter(m,0))}}if(s.cell===s.exit&&!s.keys.length){points(1000*s.level,p.x,p.y);mazeInit()}status('KEYS',`${3-s.keys.length}/3 · ${s.lives} lives`);note(elapsed-s.lantern>5?'Lantern pulse ready.':'Lantern recharging.')},
()=>{const s=state,m=s.maze,p=s.player;ctx.fillStyle='#242b29';ctx.fillRect(0,0,W,H);const radius=elapsed-s.lantern<1.3?275:126;ctx.save();ctx.beginPath();ctx.arc(p.x,p.y,radius,0,TAU);ctx.clip();ctx.fillStyle='#e6ebdf';ctx.fillRect(0,0,W,H);for(const c of m.cells){const x=m.ox+c.x*m.size,y=m.oy+c.y*m.size;const sides=[[x,y,x+m.size,y],[x+m.size,y,x+m.size,y+m.size],[x,y+m.size,x+m.size,y+m.size],[x,y,x,y+m.size]];c.walls.forEach((w,i)=>{if(w)line(...sides[i],dark,4)})}for(const k of s.keys)star(mazeCenter(m,k),14,gold);const exit=mazeCenter(m,s.exit);ring(exit,20,s.keys.length?danger:accent,4);textAt('EXIT',{x:exit.x,y:exit.y+5},s.keys.length?danger:accent,10);for(const e of s.foes)if(e.x!==undefined)glow(e,10,danger);ctx.restore();const grad=ctx.createRadialGradient(p.x,p.y,radius*.72,p.x,p.y,radius);grad.addColorStop(0,'rgba(36,43,41,0)');grad.addColorStop(1,'rgba(36,43,41,1)');ctx.fillStyle=grad;ctx.beginPath();ctx.arc(p.x,p.y,radius,0,TAU);ctx.fill();player(p,9)},
()=>{if(elapsed-state.lantern>5){state.lantern=elapsed;burst(state.player.x,state.player.y,gold,25)}});
// 13 — A packet puzzle with animated routes, congestion, and topology changes.
const packetNodes=[pos(100,250),pos(300,110),pos(300,390),pos(500,110),pos(500,390),pos(700,110),pos(700,390),pos(820,250)];
const packetEdges=[[0,1],[0,2],[1,2],[1,3],[2,4],[3,4],[3,5],[4,6],[5,6],[5,7],[6,7],[1,4],[2,3],[3,6],[4,5]];
arcadeGame('packet-rush','Packet Rush','Network routing',70,'M3 12h18M6 5v14M18 5v14M10 8l4 4-4 4','Click a connected node to route the highlighted packet toward its matching destination. Links have cooldowns and occasionally fail. Deliver before the packet expires; choose your path carefully.',
()=>{state.packet={node:0,goal:7,t:0,color:gold};state.links=packetEdges.map(([a,b])=>({a,b,ready:0,blocked:0}));state.lives=5;state.delivered=0;state.flight=null;state.nextFault=5;state.player=pos(100,250)},
dt=>{const s=state,p=s.packet;move(s.player,pointer,dt,10);if(elapsed>s.nextFault){s.nextFault=elapsed+rand(3,6);const link=s.links[Math.floor(rand(0,s.links.length))];link.blocked=elapsed+4}if(s.flight&&elapsed-s.flight.t>.38){p.node=s.flight.to;s.flight=null;burst(packetNodes[p.node].x,packetNodes[p.node].y,p.color,8);if(p.node===p.goal){const bonus=Math.max(100,Math.floor((10-(elapsed-p.t))*65));points(350+bonus,packetNodes[p.node].x,packetNodes[p.node].y);s.delivered++;const from=p.goal;const goal=from===7?0:7;s.packet={node:from,goal,t:elapsed,color:s.delivered%2?cyan:gold}}}if(elapsed-s.packet.t>10){damage(packetNodes[s.packet.node],.1);if(phase!=='playing')return;s.packet.t=elapsed;s.packet.node=s.packet.goal===7?0:7;s.flight=null}status('PACKETS',`${s.delivered} sent · ${s.lives} lives`);note(`TTL ${(10-(elapsed-s.packet.t)).toFixed(1)}s · Blue links are available; red links are down.`)},
()=>{const s=state,p=s.packet;for(const l of s.links){const a=packetNodes[l.a],b=packetNodes[l.b],color=l.blocked>elapsed?danger:l.ready>elapsed?gold:'#b0c7ad';line(a.x,a.y,b.x,b.y,color,l.blocked>elapsed?4:3);if(l.blocked>elapsed)textAt('×',{x:(a.x+b.x)/2,y:(a.y+b.y)/2},danger,20)}for(let i=0;i<packetNodes.length;i++){const q=packetNodes[i],active=i===p.node,goal=i===p.goal;circle(q.x,q.y,25,goal?'#e5d7b4':'#fff',goal?gold:active?cyan:accent);textAt(goal?'DEST':i===0?'A':i===7?'B':String(i),{x:q.x,y:q.y+5},goal?gold:dark,11);if(active)ring(q,32,cyan,4)}let q=packetNodes[p.node];if(s.flight){const a=packetNodes[s.flight.from],b=packetNodes[s.flight.to],t=clamp((elapsed-s.flight.t)/.38,0,1);q=pos(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t)}diamond(q.x,q.y,11,p.color);bar(270,455,360,8,1-(elapsed-p.t)/10,p.color)},
()=>{const s=state,p=s.packet;if(s.flight)return;const index=packetNodes.findIndex(q=>distance(q,pointer)<38);if(index<0)return;const l=s.links.find(l=>(l.a===p.node&&l.b===index)||(l.b===p.node&&l.a===index));if(!l||l.ready>elapsed||l.blocked>elapsed){burst(pointer.x,pointer.y,danger,8);return}l.ready=elapsed+1.6;s.flight={from:p.node,to:index,t:elapsed};burst(pointer.x,pointer.y,cyan,6)});
// 14 — Ingredient recipes produce different attacks against elemental creatures.
const ingredients=[{name:'EMBER',color:danger,x:250,y:445},{name:'FROST',color:cyan,x:450,y:445},{name:'THORN',color:'#708d65',x:650,y:445}];
const recipes={'00':{name:'Fireball',color:danger,kind:'fire'},'01':{name:'Steam',color:violet,kind:'area'},'02':{name:'Bramble',color:gold,kind:'trap'},'11':{name:'Ice Lance',color:cyan,kind:'ice'},'12':{name:'Healing Bloom',color:'#708d65',kind:'heal'},'22':{name:'Familiar',color:'#708d65',kind:'pet'}};
arcadeGame('witchcraft','Witchcraft','Alchemy combat',65,'M8 3h8M10 3v6L4 19h16L14 9V3M8 15h8','Click two ingredients at the bottom to brew a potion, then click the arena to cast it. Fire, frost and thorn combinations produce six unique effects. Defend the cauldron from magical creatures.',
()=>{state.core=pos(450,295);state.player=pos(450,295);state.enemies=[];state.mixture=[];state.potion=null;state.effects=[];state.lives=5;state.cooldown=-10;state.spawn=0},
dt=>{const s=state;move(s.player,pointer,dt,9);if(s.spawn<=0){s.spawn=Math.max(.45,1.3-elapsed*.013);const e=edge();e.y=Math.min(e.y,390);e.type=Math.floor(rand(0,3));e.hp=e.type===2?2:1;e.speed=rand(42,80)+elapsed*.8;s.enemies.push(e)}for(const e of s.enemies){toward(e,s.core,dt,e.slow>elapsed?18:e.speed);if(distance(e,s.core)<35){e.dead=true;damage(s.core,.2)}}for(const f of s.effects){if(f.kind==='pet'){const nearest=s.enemies.filter(e=>!e.dead).sort((a,b)=>distance(a,f)-distance(b,f))[0];if(nearest){toward(f,nearest,dt,210);if(distance(f,nearest)<25&&elapsed-f.hit>.3){nearest.hp--;f.hit=elapsed;if(nearest.hp<=0){nearest.dead=true;points(120,nearest.x,nearest.y)}}}}else if(f.kind==='trap'){for(const e of s.enemies)if(!e.dead&&distance(e,f)<42&&elapsed-(e.trapped??-5)>.5){e.trapped=elapsed;e.hp--;e.slow=elapsed+1;if(e.hp<=0){e.dead=true;points(120,e.x,e.y)}}}}s.effects=s.effects.filter(f=>elapsed-f.t<(f.kind==='pet'?5:f.kind==='trap'?4:.65));s.enemies=s.enemies.filter(e=>!e.dead);status('CAULDRON',`${s.lives} lives · ${s.potion?.name??'Brew'}`);note(s.potion?`${s.potion.name} ready. Click an enemy or a target position.`:'Choose two ingredients: identical or mixed. Each recipe behaves differently.')},
()=>{const s=state;circle(s.core.x,s.core.y,32,'#46564a');ctx.fillStyle='#91a77c';ctx.beginPath();ctx.ellipse(s.core.x,s.core.y-15,29,10,0,0,TAU);ctx.fill();for(let i=0;i<5;i++)circle(s.core.x+Math.sin(elapsed*3+i)*22,s.core.y-25-(elapsed*35+i*15)%47,4+(i%2),accent);for(const e of s.enemies){const c=[danger,cyan,violet][e.type];if(e.type===0)diamond(e.x,e.y,14,c);else if(e.type===1)circle(e.x,e.y,14,c);else{circle(e.x,e.y,19,c);ring(e,13,'#fff')}if(e.slow>elapsed)ring(e,23,cyan)}for(const f of s.effects){const age=elapsed-f.t;if(f.kind==='pet'){glow(f,13,accent);textAt('✦',{x:f.x,y:f.y+5},'white',18)}else if(f.kind==='trap'){ring(f,42,gold,4);for(let i=0;i<8;i++)diamond(f.x+Math.cos(i*TAU/8)*30,f.y+Math.sin(i*TAU/8)*30,5,gold)}else{ctx.save();ctx.globalAlpha=Math.max(0,1-age/.65);pulseAt(f,35+age*155,f.color);ctx.restore()}}ctx.fillStyle='#e9eee5';ctx.fillRect(0,405,W,95);for(let i=0;i<ingredients.length;i++){const q=ingredients[i],selected=s.mixture.includes(i);circle(q.x,q.y,28,selected?q.color:'white',q.color);diamond(q.x,q.y,10,selected?'white':q.color);textAt(q.name,{x:q.x,y:q.y+45},q.color,12)}if(s.potion)textAt(s.potion.name.toUpperCase(),{x:450,y:390},s.potion.color,16)},
()=>{const s=state,i=ingredients.findIndex(q=>distance(q,pointer)<42);if(i>=0){if(s.potion){s.potion=null;s.mixture=[]}s.mixture.push(i);burst(pointer.x,pointer.y,ingredients[i].color,12);if(s.mixture.length===2){s.potion=recipes[s.mixture.slice().sort().join('')];s.mixture=[];burst(s.core.x,s.core.y,s.potion.color,25)}return}if(!s.potion||pointer.y>405)return;const f={...pointer,...s.potion,t:elapsed,hit:-10};s.effects.push(f);if(f.kind==='heal'){s.lives=Math.min(5,s.lives+1);burst(s.core.x,s.core.y,accent,35)}else if(['fire','ice','area'].includes(f.kind)){const range=f.kind==='area'?145:f.kind==='ice'?95:72;for(const e of s.enemies)if(distance(e,f)<range){const amount=f.kind==='fire'?2:1;e.hp-=amount;if(f.kind==='ice')e.slow=elapsed+4;if(e.hp<=0){e.dead=true;points(150,e.x,e.y)}}}burst(pointer.x,pointer.y,f.color,35);s.potion=null;});
