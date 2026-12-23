'use strict';
const $ = id => document.getElementById(id);
const canvas = $('canvas'), ctx = canvas.getContext('2d');
const W = 900, H = 500, rand = (a,b) => a+Math.random()*(b-a), clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const playGameSound=(kind,detail)=>window.SageAudio?.play(kind,detail);
const game=spellboundChase;
let  phase='ready', score=0, elapsed=0, state={}, last=performance.now(), particles=[], trail=[];
let activePointerId=null, keyboardPress=false, renderDirty=true, startVersion=0, chaseAccumulator=0;
let survivalAnimation=null;
let pointer={x:450,y:250,down:false}, accent='#708d65', red='#b65f5b', ink='#26362a';
const sprite=new Image();sprite.addEventListener('load',()=>{renderDirty=true});sprite.src='sage-flight.png';
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
const gameScoreKey=()=>game.rankKey||game.id;
const playerName=()=>$('handle').value.trim()||(game.id==='chase'?chaseGlobalLeaderboard.guestName():'Guest');
const normalizedName=name=>name.trim().toLowerCase();
function validRows(value){return Array.isArray(value)?value.filter(row=>row&&typeof row.name==='string'&&Number.isFinite(row.score)&&row.score>=0):[]}
function topScores(rows){
    const seen=new Set();
    return rows.sort((a,b)=>b.score-a.score).filter(row=>{
        const key=normalizedName(row.name);
        if(seen.has(key)||row.score<=0)return false;
        seen.add(key);return true;
    }).slice(0,5);
}
function ranks(){return topScores(validRows(read('sage-arcade-ranks-'+gameScoreKey(),[])))}
function personalRecords(){return validRows(read('sage-arcade-personal-'+gameScoreKey(),[]))}
function personalBest(name=playerName()){
    const key=normalizedName(name);
    const names=game.id==='chase'&&key===normalizedName(chaseGlobalLeaderboard.guestName())?[key,'guest']:[key];
    return Math.max(0,...[...personalRecords(),...ranks()].filter(row=>names.includes(normalizedName(row.name))).map(row=>row.score));
}
function savePersonalBest(name,value){
    const records=personalRecords(),key=normalizedName(name),best=Math.max(value,personalBest(name));
    save('sage-arcade-personal-'+gameScoreKey(),[...records.filter(row=>normalizedName(row.name)!==key),{name,score:best}]);
}
function restorePlayerName(){const saved=read('sage-arcade-player','');$('handle').value=typeof saved==='string'?saved:'';}
restorePlayerName();
$('handle').addEventListener('input',()=>{
    if(chaseGlobalLeaderboard.validHandle(playerName()))save('sage-arcade-player',$('handle').value);
    renderRanks();
    if(game.id==='chase')chaseGlobalLeaderboard.scheduleRefresh();
});
function renderRanks(){
    const localRows=ranks(),global=game.id==='chase'?chaseGlobalLeaderboard.presentation(localRows):null;
    const rows=global?.rows??localRows;
    $('leaderboard-scope').textContent=global?.scope??'LOCAL COMPETITION';
    $('leaderboard-description').textContent=global?.description??'Top five scores for this game on this browser.';
    $('leaderboard-hint').textContent=global?'Your personal best is saved for this browser and player name.':'Every round counts. Challenge a friend on this device.';
    const handleIssue=$('handle-issue');
    const nameError=global?chaseGlobalLeaderboard.handleError(playerName()):'';
    if(handleIssue.textContent!==nameError)handleIssue.textContent=nameError;
    handleIssue.hidden=!nameError;
    if(handleIssue.hidden)$('handle').removeAttribute('aria-invalid');
    else $('handle').setAttribute('aria-invalid','true');
    $('ranks').replaceChildren();
    for(let i=0;i<5;i++){
        const row=rows[i],li=document.createElement('li'),name=document.createElement('span'),value=document.createElement('b');
        name.textContent=`${String(i+1).padStart(2,'0')}   ${row?chaseGlobalLeaderboard.displayHandle(row.name):'—'}`;value.textContent=row?.score??'—';li.append(name,value);$('ranks').append(li);
    }
    const best=game.id==='chase'?Math.max(chaseGlobalLeaderboard.best(),personalBest()):personalBest();$('best').textContent=best;$('record').textContent=best;
}
function setPhase(next,result=null){
    phase=next;
    canvas.classList.toggle('is-playing',next==='playing');
    canvas.closest('.arena').classList.toggle('is-playing',next==='playing');
    $('restart').hidden=next==='ready'||next==='starting'||next==='ended';
    refreshArenaCursor();
    if (window.parent !== window && document.documentElement.classList.contains('embedded-chase')) {
        window.parent.postMessage({type:'sage-arcade-phase',phase:next,point:chaseScreenPoint(state.player,true),result},location.origin);
    }
}

// Keep the portfolio cursor throughout the arcade. Sage replaces it inside the arena during play.
const arena = canvas.closest('.arena');
const arenaDot = document.createElement('span');
arenaDot.className = 'arcade-arena-cursor';
arenaDot.setAttribute('aria-hidden','true');
document.body.appendChild(arenaDot);
const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine) and (forced-colors: none)');
let arenaPointer = null;

function refreshArenaCursor(){
    const target=arenaPointer&&document.elementFromPoint(arenaPointer.x,arenaPointer.y);
    const native=target&&(target.isContentEditable||target.closest('input,textarea,select,[data-native-cursor]'));
    const active=Boolean(finePointer.matches&&target&&!native);
    document.documentElement.classList.toggle('has-arcade-cursor',active);
    const sageCursor=phase==='playing'&&target?.closest('.arena');
    arenaDot.classList.toggle('is-visible',active&&!sageCursor);
    arenaDot.classList.toggle('on-background',active&&document.documentElement.classList.contains('embedded-chase')&&!target.closest('.game-panel, aside'));
    if(!active)return;
    arenaDot.style.transform = `translate3d(${arenaPointer.x}px,${arenaPointer.y}px,0) translate(-50%,-50%)`;
    arenaDot.classList.toggle('is-hovering',Boolean(target.closest('button:not(:disabled),a')));
}

function trackArenaCursor(event){
    if(event.pointerType==='touch')return;
    arenaPointer={x:event.clientX,y:event.clientY};
    arenaDot.classList.toggle('is-clicking',Boolean(event.buttons & 1));
    refreshArenaCursor();
}

function clearArenaCursor(){
    arenaPointer=null;
    arenaDot.classList.remove('is-clicking');
    refreshArenaCursor();
}
document.documentElement.addEventListener('pointerenter',trackArenaCursor,{passive:true});
document.addEventListener('pointermove',trackArenaCursor,{passive:true});
document.addEventListener('pointerdown',trackArenaCursor,{passive:true});
window.addEventListener('pointerup',()=>arenaDot.classList.remove('is-clicking'),{passive:true});
document.documentElement.addEventListener('pointerleave',clearArenaCursor,{passive:true});
document.addEventListener('pointercancel',clearArenaCursor);
window.addEventListener('scroll',refreshArenaCursor,{passive:true});
window.addEventListener('resize',refreshArenaCursor);
window.addEventListener('blur',clearArenaCursor);
finePointer.addEventListener('change',clearArenaCursor);
function chaseScreenPoint(player, useVisual=false){
    const rect=canvas.getBoundingClientRect();
    const scale=Math.min(rect.width/W,rect.height/H);
    const visual=player&&useVisual&&game.id==='chase'?chaseVisualPose(player,state,elapsed):null;
    return {x:rect.left+(rect.width-W*scale)/2+((player?.x??450)+(visual?.drift??0))*scale,
        y:rect.top+(rect.height-H*scale)/2+((player?.y??250)+(visual?.bob??0))*scale,
        scale, yaw:visual?.yaw??Math.PI/2, lean:player?.flight??0,
        rotation:visual?.rotation??0, scaleX:visual?.scaleX??1, scaleY:visual?.scaleY??1};
}
window.drawSageHandoff=(target,pose)=>sageSpriteTurntable.draw(target,pose.yaw,pose.lean,false);
let handoffSequence=0;
let chaseCompanionJoined=false;
function enterChase(player,useVisual=Boolean(player)){
    chaseCompanionJoined=false;
    if(window.parent===window||!document.documentElement.classList.contains('embedded-chase')||
        matchMedia('(prefers-reduced-motion: reduce)').matches)return Promise.resolve();
    const id=++handoffSequence;
    return new Promise(resolve=>{
        const timeout=setTimeout(finish,950);
        function receive(event){
            if(event.source===window.parent&&event.origin===location.origin&&
                event.data?.type==='sage-arcade-arrived'&&event.data.id===id){
                chaseCompanionJoined=event.data.entered===true;
                finish();
            }
        }
        function finish(){
            clearTimeout(timeout);
            window.removeEventListener('message',receive);
            resolve();
        }
        window.addEventListener('message',receive);
        window.parent.postMessage({type:'sage-arcade-enter',id,point:chaseScreenPoint(player,useVisual)},location.origin);
    });
}
function prepareRound(){
    cancelInput();
    renderDirty=true;
    setPhase('ready');
    state={};
    score=0;
    elapsed=0;
    $('score').textContent=0;
    $('timer').textContent=game.duration;
    status('LIVES','♥♥♥');
    $('pause').disabled=true;
    $('feedback').textContent='';
    overlay('HOW TO PLAY',game.title,'','Start round →');
}
function overlay(tag,title,message,button){
    resetSurvivalAnimation();
    $('round-setup').hidden=phase!=='ready'&&phase!=='ended';
    $('round-rules').hidden=phase!=='ready';
    $('overlay-message').hidden=!message;
    $('overlay-tag').textContent=tag;$('overlay-title').textContent=title;$('overlay-message').textContent=message;$('start').textContent=button;$('overlay').hidden=false;}

function resetSurvivalAnimation(){
    if(survivalAnimation){
        cancelAnimationFrame(survivalAnimation.frame);
        survivalAnimation.effects.forEach(effect=>effect.cancel());
        survivalAnimation=null;
        $('score').textContent=score;
    }
    $('survival-bonus').hidden=true;
    $('survival-hearts').replaceChildren();
}

function animateSurvivalBonus(crystalScore,lives){
    if(!lives)return;
    const panel=$('survival-bonus'),heartRow=$('survival-hearts');
    const title=$('overlay-title');
    const slots=Array.from({length:lives},()=>{
        const slot=document.createElement('span');
        slot.className='survival-heart-slot';
        slot.innerHTML=`<span class="survival-heart"></span><span class="survival-earned">+${chaseLifeBonus}</span>`;
        heartRow.append(slot);
        return slot;
    });
    const targetScore=crystalScore+lives*chaseLifeBonus;
    const renderTotal=value=>{
        setText('overlay-title',`${value.toLocaleString()} points`);
        setText('score',value);
        setText('survival-bonus-total',`+${(value-crystalScore).toLocaleString()}`);
    };
    panel.hidden=false;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches||typeof title.animate!=='function'){
        slots.forEach(slot=>slot.classList.add('is-converted'));
        renderTotal(targetScore);
        return;
    }

    renderTotal(crystalScore);
    const timing={intro:140,interval:470,flight:390,count:190};
    const animation={frame:0,effects:[],verified:false};
    survivalAnimation=animation;
    const target=title.getBoundingClientRect();
    const animate=(element,keyframes,options)=>{
        animation.effects.push(element.animate(keyframes,options));
    };
    const arrivals=slots.map((slot,index)=>{
        const delay=timing.intro+index*timing.interval;
        const origin=slot.getBoundingClientRect();
        const dx=target.left+target.width/2-origin.left-origin.width/2;
        const dy=target.top+target.height*.65-origin.top-origin.height/2;
        const heart=slot.querySelector('.survival-heart');
        const earned=slot.querySelector('.survival-earned');
        animate(heart,[{opacity:1,transform:'scale(1)'},{opacity:1,transform:'scale(1.3)',offset:.27},{opacity:0,transform:'scale(.25)'}],
            {delay,duration:220,easing:'ease-in-out',fill:'forwards'});
        const token=document.createElement('span');
        token.className='survival-flight';
        token.textContent=`+${chaseLifeBonus}`;
        slot.append(token);
        animate(token,[
            {opacity:0,transform:'translate(0,0) scale(.7)'},
            {opacity:1,transform:'translate(0,0) scale(1.1)',offset:.22},
            {opacity:1,transform:`translate(${dx*.55}px,${dy*.55-12}px) scale(1)`,offset:.65},
            {opacity:0,transform:`translate(${dx}px,${dy}px) scale(.55)`}
        ],{delay,duration:timing.flight,easing:'ease-out',fill:'forwards'});
        for(let pixelIndex=0;pixelIndex<6;pixelIndex++){
            const pixel=document.createElement('span');
            pixel.className='survival-pixel';
            slot.append(pixel);
            const angle=(pixelIndex+.25)*Math.PI/3;
            const x=Math.cos(angle)*24,y=Math.sin(angle)*16;
            animate(pixel,[
                {opacity:0,transform:'translate(0,0) scale(.5)'},
                {opacity:1,transform:`translate(${x*.4}px,${y*.4}px) scale(1)`,offset:.25},
                {opacity:0,transform:`translate(${x+dx*.25}px,${y+dy*.4}px) scale(.35)`}
            ],{delay:delay+80,duration:300,easing:'ease-out',fill:'forwards'});
        }
        const arrival=delay+timing.flight;
        animate(earned,[{opacity:0,transform:'translateY(4px) scale(.8)'},{opacity:1,transform:'translateY(0) scale(1)'}],
            {delay:arrival,duration:160,easing:'ease-out',fill:'forwards'});
        animate(title,[{transform:'scale(1)'},{transform:'scale(1.055)',offset:.35},{transform:'scale(1)'}],
            {delay:arrival,duration:220,easing:'ease-out'});
        return arrival;
    });

    const started=performance.now();
    let chimes=0;
    function countBonus(){
        if(survivalAnimation!==animation)return;
        const time=performance.now()-started;
        const awarded=arrivals.reduce((total,arrival)=>{
            const progress=clamp((time-arrival)/timing.count,0,1);
            return total+Math.round(chaseLifeBonus*(1-Math.pow(1-progress,3)));
        },0);
        renderTotal(crystalScore+awarded);
        while(chimes<lives&&time>=arrivals[chimes]){
            playGameSound('collect',{combo:2+chimes*3});
            chimes++;
        }
        if(time<arrivals.at(-1)+timing.count){
            animation.frame=requestAnimationFrame(countBonus);
        }else{
            animation.frame=0;
            slots.forEach(slot=>slot.classList.add('is-converted'));
            animation.effects.forEach(effect=>effect.cancel());
            renderTotal(targetScore);
            if(animation.verified)playGameSound('verified');
        }
    }
    animation.frame=requestAnimationFrame(countBonus);
}
function crystal(){return{x:rand(70,830),y:rand(60,440),r:13}}
function edge(){const side=Math.floor(rand(0,4));return {x:side===0?0:side===1?W:rand(0,W),y:side===2?0:side===3?H:rand(0,H),r:rand(13,20),speed:rand(65,105)}}
const runePositions=Array.from({length:6},(_,i)=>({x:450+170*Math.cos(i*Math.PI/3-Math.PI/2),y:250+170*Math.sin(i*Math.PI/3-Math.PI/2),r:36}));
function newRunes(length){state.sequence=Array.from({length},()=>Math.floor(rand(0,6)));state.index=0;state.show=elapsed;state.mode='watch';}
function chasePointerPosition(x,y){
    return {x:clamp(x,56,W-56),y:clamp(y,chaseHudHeight+42,H-42)};
}
function chaseStartPoint(event){
    const rect=canvas.getBoundingClientRect();
    const scale=Math.min(rect.width/W,rect.height/H);
    const position=event?.detail>0?{x:event.clientX,y:event.clientY}:arenaPointer;
    if(!position||scale<=0||position.x<rect.left||position.x>rect.right||position.y<rect.top||position.y>rect.bottom)return {x:450,y:250};
    const point=chasePointerPosition((position.x-rect.left-(rect.width-W*scale)/2)/scale,
        (position.y-rect.top-(rect.height-H*scale)/2)/scale);
    return {x:Math.round(point.x),y:Math.round(point.y)};
}
async function start(event){
    const version=++startVersion;
    cancelInput();renderDirty=true;
    let challenge=null;
    const chase=game.id==='chase';
    const spawn=chase?chaseStartPoint(event):{x:450,y:250};
    const requestedName=playerName();
    const eligible=chase&&chaseGlobalLeaderboard.validHandle(requestedName);
    if(eligible){
        setPhase('starting');$('pause').disabled=true;$('start').disabled=true;
        overlay('CONNECTING',game.title,'Preparing a verified ranked round.','Connecting…');
        challenge=await chaseGlobalLeaderboard.begin(spawn);
        if(version!==startVersion)return;
        $('start').disabled=false;
    }
    if(chase){
        setPhase('starting');
        $('start').disabled=true;$('pause').disabled=true;
        overlay('TAKEOFF',game.title,'Sage is joining the arena.','Starting…');
        await enterChase(spawn,false);
        if(version!==startVersion)return;
        $('start').disabled=false;
    }
    playGameSound('start');score=0;elapsed=0;last=performance.now();chaseAccumulator=0;pointer.x=spawn.x;pointer.y=spawn.y;particles=[];trail=[];state={spawn:0,lives:5,combo:0,lastHit:-10,items:[],enemies:[],player:{...spawn},cooldown:-10,decoy:null};
    if(game.id==='chase')Object.assign(state,{challenge,roundName:challenge?.handle??requestedName,globalRoundId:challenge?.round_id??chaseGlobalLeaderboard.uuid(),randomSeed:challenge?.seed??(crypto.getRandomValues(new Uint32Array(1))[0]||1),tick:0,replay:[],shieldRequested:false});
    if(game.id==='flight'){state.player={x:170,y:250};state.items=[];pointer.x=170;pointer.y=250;state.lives=3;}if(game.id==='runes')newRunes(3);if(game.id==='shadow'){state.shadow={x:110,y:250};state.history=[];state.items=[crystal(),crystal(),crystal()];state.lives=3;}if(game.id==='orbit'){state.angle=0;state.direction=1;state.target=0;state.lastHit=0;}game.init?.();setPhase('playing');$('score').textContent=0;$('timer').textContent=game.duration;$('overlay').hidden=true;$('pause').disabled=false;$('pause').textContent='Pause';$('feedback').textContent=chase&&!challenge?(eligible?'Practice round · Global verification unavailable.':'Practice round · For ranked play, use 1–18 letters, numbers, spaces, underscores, dots, or hyphens. Start with a letter, number, or underscore.'):'Round in progress';canvas.focus({preventScroll:true});
}
function end(message='Time is up!'){
    if(phase!=='playing')return;
    const isChase=game.id==='chase';
    const remainingLives=isChase&&elapsed>=game.duration?Math.max(0,state.lives):0;
    const survivalBonus=remainingLives*chaseLifeBonus;
    const crystalScore=score;
    score+=survivalBonus;
    if(isChase&&elapsed>=game.duration)$('timer').textContent=0;
    const roundSummary=isChase&&remainingLives>0?`${message} ${crystalScore.toLocaleString()} crystal points + ${survivalBonus.toLocaleString()} survival bonus (${remainingLives} ${remainingLives===1?'life':'lives'} left).`:message;
    const name=state.roundName??playerName(),rows=ranks(),previousTop=rows[0]?.score??0,previousBest=personalBest(name);
    const rankedBest=game.id==='chase'&&name===playerName()?chaseGlobalLeaderboard.best():0;
    const newBest=score>Math.max(previousBest,rankedBest);
    const result=newBest?'personal-best':(state.lives<=0||state.fatalAt!==undefined?'loss':'complete');
    setPhase('ended',result);playGameSound('end');cancelInput();renderDirty=true;game.finish?.(message);$('score').textContent=score;
    savePersonalBest(name,score);rows.push({name,score});
    save('sage-arcade-ranks-'+gameScoreKey(),topScores(rows));renderRanks();$('pause').disabled=true;
    const achievement=score>previousTop?'Top score!':score>previousBest?'New personal best!':'Try again to beat your record.';
    if(game.id==='chase'){
        const roundId=state.globalRoundId;
        const resultText=score>0&&state.challenge?'Verifying your global score…':score>0?'Practice score saved on this browser.':'Collect crystals or survive the round to enter the global leaderboard.';
        const resultTag=newBest?'NEW PERSONAL BEST':'ROUND COMPLETE';
        overlay(resultTag,`${score.toLocaleString()} points`,`${roundSummary} ${resultText}`,'Play again →');$('feedback').textContent=newBest?'New personal best!':survivalBonus?`+${survivalBonus} survival bonus`:message;
        animateSurvivalBonus(crystalScore,remainingLives);
        if(score>0&&state.challenge)chaseGlobalLeaderboard.queue({challenge:state.challenge,score,crystals:state.crystals,duration:Math.round(elapsed*1000),replay:state.replay},result=>{
            if(game.id!=='chase'||phase!=='ended'||state.globalRoundId!==roundId)return;
            if(result.kind==='submitted'){
                if(survivalAnimation?.frame)survivalAnimation.verified=true;
                else playGameSound('verified');
            }
            const text=result.kind==='submitted'?`Verified global personal best: ${result.best.toLocaleString()}${result.rank?` · Rank #${result.rank}`:''}.`:result.kind==='pending'?'Score saved locally. Global verification pending.':'Score saved locally. Global verification was rejected.';
            $('overlay-message').textContent=`${roundSummary} ${text}`;
        });
    }else{overlay('ROUND COMPLETE',`${score.toLocaleString()} points`,`${message} ${achievement}`,'Play again →');$('feedback').textContent=message;}
}
async function pause(){
    if(phase==='playing'){setPhase('paused');playGameSound('pause');cancelInput();renderDirty=true;$('pause').textContent='Resume';overlay('PAUSED',game.title,'Take a breather. Your time is frozen.','Resume →');}
    else if(phase==='paused'){
        const version=++startVersion;
        if(game.id==='chase'){
            setPhase('starting');$('pause').disabled=true;$('start').disabled=true;
            overlay('TAKEOFF',game.title,'Sage is returning to the arena.','Resuming…');
            await enterChase(state.player);
            if(version!==startVersion)return;
            $('pause').disabled=false;$('start').disabled=false;
        }
        setPhase('playing');playGameSound('resume');last=performance.now();$('overlay').hidden=true;$('pause').textContent='Pause';canvas.focus({preventScroll:true})
    }
}
function cancelInput(){
    const id=activePointerId;activePointerId=null;keyboardPress=false;pointer.down=false;
    if(id!==null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    game.cancel?.();
}
let startClick=null;
$('start').addEventListener('click',event=>{startClick=event;});
$('round-form').addEventListener('submit',event=>{
    event.preventDefault();
    const click=startClick;
    startClick=null;
    if(phase==='paused'){void pause();return;}
    if(phase!=='ready'&&phase!=='ended')return;
    if(!chaseGlobalLeaderboard.validHandle(playerName())){
        renderRanks();
        $('handle').focus();
        return;
    }
    void start(click);
});
$('pause').onclick=pause;
$('restart').onclick=()=>{
    prepareRound();
    $('handle').focus({preventScroll:true});
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&phase==='playing')pause()});
function setGamePointer(x,y){
    const point=game.id==='chase'?chasePointerPosition(x,y):{x:clamp(x,0,W),y:clamp(y,0,H)};
    pointer.x=point.x;
    pointer.y=point.y;
}
function locate(e){
    const rect=canvas.getBoundingClientRect(),scale=Math.min(rect.width/W,rect.height/H);
    if(scale<=0)return false;
    setGamePointer((e.clientX-rect.left-(rect.width-W*scale)/2)/scale,
        (e.clientY-rect.top-(rect.height-H*scale)/2)/scale);
    return true;
}
canvas.addEventListener('pointermove',e=>{if(activePointerId===null||e.pointerId===activePointerId)locate(e)});
canvas.addEventListener('pointerdown',e=>{
    if(phase!=='playing'||activePointerId!==null||keyboardPress||!e.isPrimary||e.button!==0)return;
    if(!locate(e))return;
    activePointerId=e.pointerId;pointer.down=true;canvas.setPointerCapture(e.pointerId);action();
});
canvas.addEventListener('pointerup',e=>{
    if(e.pointerId!==activePointerId)return;locate(e);activePointerId=null;
    if(phase==='playing'&&pointer.down)game.release?.();pointer.down=false;
});
canvas.addEventListener('pointercancel',e=>{if(e.pointerId===activePointerId)cancelInput()});
canvas.addEventListener('lostpointercapture',e=>{if(e.pointerId===activePointerId)cancelInput()});
canvas.addEventListener('keydown',e=>{
    if(e.key==='Escape'){pause();return}
    if(phase!=='playing')return;
    const dirs={ArrowUp:[0,-25],ArrowDown:[0,25],ArrowLeft:[-25,0],ArrowRight:[25,0]};
    if(dirs[e.key]){e.preventDefault();setGamePointer(pointer.x+dirs[e.key][0],pointer.y+dirs[e.key][1])}
    if(e.code==='Space'){e.preventDefault();if(phase==='playing'&&!e.repeat&&activePointerId===null){keyboardPress=true;pointer.down=true;action()}}
});
canvas.addEventListener('keyup',e=>{if(e.code==='Space'){e.preventDefault();if(!keyboardPress)return;keyboardPress=false;if(phase==='playing')game.release?.();pointer.down=false}});
window.addEventListener('blur',()=>{if(phase==='playing')pause()});
function burst(x,y,color=accent,n=18){for(let i=0;i<n;i++){const a=rand(0,Math.PI*2),v=rand(30,170);particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:rand(.25,.75),color})}}
function points(amount,x,y){if(phase!=='playing')return;score=Math.max(0,score+amount);playGameSound(amount>0?'collect':'damage',{combo:state.combo});particles.push({x,y,vx:0,vy:-35,life:1,color:amount>0?accent:red,text:(amount>0?'+':'')+amount});burst(x,y,amount>0?accent:red,9);}
function hit(){if(phase!=='playing'||elapsed-state.lastHit<1)return;state.lastHit=elapsed;state.lives--;state.combo=0;playGameSound('damage');burst(state.player.x,state.player.y,red,30);if(state.lives<=0)end('Out of lives.');}
function action(){if(game.action){game.action();return}if(game.id==='rift'){if(elapsed-state.cooldown<.12)return;state.cooldown=elapsed;const target=state.enemies.find(e=>distance(e,pointer)<e.r+20);state.beam={x:pointer.x,y:pointer.y,t:elapsed};if(target){state.enemies.splice(state.enemies.indexOf(target),1);state.combo++;points(70+Math.min(state.combo,10)*5,target.x,target.y)}else{state.combo=0;burst(pointer.x,pointer.y,red,6)}}if(game.id==='runes'&&state.mode==='input'){const i=runePositions.findIndex(p=>distance(p,pointer)<p.r+12);if(i<0)return;state.flash={i,t:elapsed};if(i===state.sequence[state.index]){state.index++;points(30,runePositions[i].x,runePositions[i].y);if(state.index===state.sequence.length){points(state.sequence.length*40,450,250);state.combo++;newRunes(state.sequence.length+1)}}else{points(-40,runePositions[i].x,runePositions[i].y);state.combo=0;newRunes(Math.max(3,state.sequence.length-1))}}if(game.id==='shadow'&&elapsed-state.cooldown>=5){state.cooldown=elapsed;state.decoy={...pointer,t:elapsed};burst(pointer.x,pointer.y,accent,24)}}
function setText(id,value){const el=$(id),text=String(value);if(el.textContent!==text)el.textContent=text;}
function step(dt){if(phase!=='playing')return;
if(game.id==='chase'){
    const x=Math.round(pointer.x),y=Math.round(pointer.y),shield=state.shieldRequested?1:0;
    pointer.x=x;pointer.y=y;state.shieldRequested=false;
    if(state.challenge){
        // The server counts the ending animation in elapsed time. Pad it with neutral input.
        const lastInput=state.replay.at(-1);
        state.replay.push(state.fatalAt===undefined?[x,y,shield]:[lastInput[0],lastInput[1],0]);
    }
    if(shield)chaseActivateShield();
    elapsed=++state.tick/chaseTickRate;
}else elapsed+=dt;
if(elapsed>=game.duration){elapsed=game.duration;end(game.timeLimitMessage?.());return}const s=state,p=s.player;if(!game.update){p.x+=(pointer.x-p.x)*Math.min(1,dt*12);p.y+=(pointer.y-p.y)*Math.min(1,dt*12)}s.spawn-=dt;
if(game.update){game.update(dt);if(phase!=='playing')return;setText('score',game.displayScore?.()??score);setText('timer',Math.ceil(game.duration-elapsed));return}
if(game.id==='flight'){p.x=170;if(s.spawn<=0){const gap=Math.max(112,185-elapsed*1.3);s.items.push({x:W+55,y:rand(gap/2+25,H-gap/2-25),gap,passed:false,star:true});s.spawn=1.85}for(const g of s.items){g.x-=(205+elapsed*3)*dt;if(Math.abs(g.x-p.x)<34&&Math.abs(g.y-p.y)>g.gap/2-13&&!g.passed){hit();g.passed=true}if(g.star&&Math.hypot(g.x-p.x,g.y-p.y)<30){g.star=false;points(100,g.x,g.y)}if(g.x<p.x-38&&!g.passed){g.passed=true;s.combo++;points(125+Math.min(s.combo,10)*10,p.x,p.y)}}s.items=s.items.filter(g=>g.x>-60)}
if(game.id==='rift'){if(s.spawn<=0){s.enemies.push(edge());s.spawn=Math.max(.23,1.05-elapsed*.02)}for(const e of s.enemies){const a=Math.atan2(250-e.y,450-e.x);e.x+=Math.cos(a)*(e.speed+elapsed*1.5)*dt;e.y+=Math.sin(a)*(e.speed+elapsed*1.5)*dt;if(phase==='playing'&&distance(e,{x:450,y:250})<47){e.dead=true;s.lives--;s.combo=0;burst(450,250,red,25);if(s.lives<=0){end('The core collapsed.');return}}}s.enemies=s.enemies.filter(e=>!e.dead);if(pointer.down)action()}
if(game.id==='runes'&&s.mode==='watch'&&elapsed-s.show>s.sequence.length*.65+.4){s.mode='input';$('feedback').textContent='Repeat the sequence.'}
if(game.id==='shadow'){s.history.push({x:p.x,y:p.y,t:elapsed});while(s.history.length>1&&s.history[1].t<elapsed-1.35)s.history.shift();const target=s.decoy&&elapsed-s.decoy.t<1.8?s.decoy:s.history[0];s.shadow.x+=(target.x-s.shadow.x)*dt*5;s.shadow.y+=(target.y-s.shadow.y)*dt*5;for(let i=0;i<s.items.length;i++){const trap=s.items[i];trap.x+=Math.sin(elapsed*1.2+i)*24*dt;trap.y+=Math.cos(elapsed+i)*20*dt;if(distance(p,trap)<30){hit();s.items[i]=crystal()}else if(distance(s.shadow,trap)<35){s.combo++;points(175+Math.min(8,s.combo)*15,trap.x,trap.y);s.items[i]=crystal()}}if(distance(p,s.shadow)<24&&elapsed>2)hit()}
if(game.id==='orbit'){s.angle+=dt*(.45+elapsed*.018)*s.direction;const target=orbitPos(s.target);if(distance(p,target)<27){s.combo++;points(80+Math.min(s.combo,15)*10,target.x,target.y);s.target=(s.target+1)%8;s.lastHit=elapsed;if(s.target===0)s.direction*=-1}else if(elapsed-s.lastHit>2.1){s.combo=0;s.lastHit=elapsed;s.target=(s.target+1)%8;burst(target.x,target.y,red,8)}}
if(phase!=='playing')return;trail.push({x:p.x,y:p.y});if(trail.length>19)trail.shift();setText('score',score);setText('timer',Math.ceil(game.duration-elapsed));const extra=$('extra');extra.innerHTML=game.id==='runes'?`<span>${s.mode==='watch'?'WATCH':'REPEAT'}</span><strong>${s.mode==='watch'?s.sequence.length:`${s.index}/${s.sequence.length}`}</strong>`:game.id==='orbit'?`COMBO <strong>×${s.combo}</strong>`:`LIVES <strong>${'●'.repeat(Math.max(0,s.lives))}</strong>`;}
function orbitPos(i){const a=state.angle+i*Math.PI/4;return{x:450+280*Math.cos(a),y:250+160*Math.sin(a),r:17}}
function circle(x,y,r,fill,stroke){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke()}}
function line(x,y,a,b,color,width=2){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
function diamond(x,y,r,color){ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillStyle=color;ctx.fillRect(-r/1.4,-r/1.4,r*1.4,r*1.4);ctx.restore()}
function label(text,x,y,color=ink,size=15){ctx.fillStyle=color;ctx.font=`600 ${size}px monospace`;ctx.textAlign='center';ctx.fillText(text,x,y)}
function sage(x,y){if(sprite.complete&&sprite.naturalWidth){const h=68,w=h*sprite.naturalWidth/sprite.naturalHeight;ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(sprite,x-w/2,y-h/2,w,h);ctx.restore()}else{circle(x,y,12,accent);line(x-22,y+9,x+20,y+4,ink,4)}}
function render(now,dt){const mono=game.id==='chase',darkChase=mono&&document.documentElement.classList.contains('chase-dark');ctx.fillStyle=mono?(darkChase?'#101010':'#fafafa'):'#f5f7f2';ctx.fillRect(0,0,W,H);ctx.fillStyle=mono?(darkChase?'#303030':'#dedede'):'#dce3d7';for(let x=20;x<W;x+=28)for(let y=20;y<H;y+=28)ctx.fillRect(x,y,1.5,1.5);if(!state.player){if(game.id!=='chase')sage(450,250);return}const s=state,p=s.player;if(game.draw)game.draw(now);
if(game.id==='flight'){for(let i=0;i<16;i++){const x=(i*83-elapsed*95)%W;line((x+W)%W,65+i*27,(x+W)%W+32,65+i*27,'#dce6d6',2)}for(const g of s.items){ctx.fillStyle='#cad8c2';ctx.fillRect(g.x-20,0,40,g.y-g.gap/2);ctx.fillRect(g.x-20,g.y+g.gap/2,40,H);line(g.x-20,g.y-g.gap/2,g.x+20,g.y-g.gap/2,accent,4);line(g.x-20,g.y+g.gap/2,g.x+20,g.y+g.gap/2,accent,4);if(g.star)diamond(g.x,g.y,10,'#b78e44')}sage(p.x,p.y)}
if(game.id==='rift'){circle(450,250,55,'#e0ebd8',accent);circle(450,250,34,null,accent);diamond(450,250,15,accent);for(const e of s.enemies){ctx.save();ctx.translate(e.x,e.y);ctx.rotate(now*.002+e.r);ctx.fillStyle='#bd7770';ctx.fillRect(-e.r,-e.r,e.r*2,e.r*2);ctx.fillStyle='#f5f7f2';ctx.fillRect(-5,-5,10,10);ctx.restore()}if(s.beam&&elapsed-s.beam.t<.13){line(450,250,s.beam.x,s.beam.y,accent,5);circle(s.beam.x,s.beam.y,17,null,accent)}sage(450,315)}
if(game.id==='runes'){let active=-1;if(s.mode==='watch'){const t=elapsed-s.show;const index=Math.floor(t/.65);if(t%.65<.47&&index<s.sequence.length)active=s.sequence[index]}else if(s.flash&&elapsed-s.flash.t<.22)active=s.flash.i;const symbols=['△','◇','×','○','+','□'];for(let i=0;i<6;i++){const r=runePositions[i],on=i===active;circle(r.x,r.y,42,on?'#d5e5ca':'#e8ede4');circle(r.x,r.y,r.r,on?accent:'#fff',accent);label(symbols[i],r.x,r.y+10,on?'white':ink,29)}sage(450,242);label(s.mode==='watch'?'WATCH THE RUNES':'YOUR TURN',450,309,accent,17)}
if(game.id==='shadow'){for(const t of s.items){circle(t.x,t.y,32,'#e8cac5',red);circle(t.x,t.y,20,null,red);diamond(t.x,t.y,11,red)}circle(s.shadow.x,s.shadow.y,19,'#34473a');circle(s.shadow.x,s.shadow.y,7,'#fff');if(s.decoy&&elapsed-s.decoy.t<1.8)circle(s.decoy.x,s.decoy.y,29,null,accent);sage(p.x-32,p.y+22);label(elapsed-s.cooldown>=5?'DECOY READY':'DECOY RECHARGING',450,30,accent)}
if(game.id==='orbit'){ctx.beginPath();ctx.ellipse(450,250,280,160,0,0,Math.PI*2);ctx.strokeStyle='#b6c6ae';ctx.setLineDash([5,9]);ctx.stroke();ctx.setLineDash([]);for(let i=0;i<8;i++){const q=orbitPos(i),on=i===s.target;circle(q.x,q.y,on?28:14,on?'#d6e7cb':'#e0e7dc',on?accent:undefined);if(on)diamond(q.x,q.y,12,accent);else circle(q.x,q.y,5,'#aabca1')}sage(450,250);label('FOLLOW THE NEXT RUNE',450,310,accent)}
for(let i=0;i<trail.length;i++){ctx.globalAlpha=i/trail.length*.35;circle(trail[i].x,trail[i].y,2+i/5,accent)}ctx.globalAlpha=1;for(const b of particles){ctx.globalAlpha=Math.min(1,b.life*2);if(b.text)label(b.text,b.x,b.y,b.color,20);else circle(b.x,b.y,3,b.color)}ctx.globalAlpha=1;
if(phase==='playing'&&!game.customCursor){ctx.save();ctx.globalCompositeOperation='difference';circle(pointer.x,pointer.y,8,'white');circle(pointer.x,pointer.y,18,null,'white');ctx.restore();if(game.id==='flight')circle(p.x,p.y,11,null,accent)} }
function frame(now){
    let remaining=Math.min(.25,Math.max(0,(now-last)/1000));last=now;
    if(game.id==='chase'&&phase==='playing'){
        chaseAccumulator+=remaining;remaining=0;
        while(chaseAccumulator+1e-9>=chaseTickSeconds&&phase==='playing'){
            chaseAccumulator-=chaseTickSeconds;step(chaseTickSeconds);
            for(const b of particles){b.x+=b.vx*chaseTickSeconds;b.y+=b.vy*chaseTickSeconds;b.life-=chaseTickSeconds}particles=particles.filter(b=>b.life>0);
        }
    }
    // Substeps keep movement and the round clock consistent on slower displays.
    while(remaining>0&&phase==='playing'){
        const dt=Math.min(.025,remaining);remaining-=dt;step(dt);
        for(const b of particles){b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt}particles=particles.filter(b=>b.life>0);
    }
    if(phase==='playing'||renderDirty){render(now,0);renderDirty=false;}
    requestAnimationFrame(frame);
}
function syncChaseTheme(){renderDirty=true;const root=document.documentElement;const isChase=game.id==="chase";root.classList.toggle("chase-theme",isChase);const theme=readTheme();root.classList.toggle("chase-dark",isChase&&(theme==="dark"||theme==="dark-mode"));}
function readTheme(){try{return localStorage.getItem("theme")}catch{return null}}
window.addEventListener('storage',event=>{
    if(event.key==='theme')syncChaseTheme();
    if(event.key==='sage-arcade-player'){if(document.activeElement!==$('handle'))restorePlayerName();renderRanks();if(game.id==='chase')chaseGlobalLeaderboard.scheduleRefresh()}
    else if(event.key==='sage-arcade-ranks-'+gameScoreKey()||event.key==='sage-arcade-personal-'+gameScoreKey())renderRanks();
});
syncChaseTheme();
$('title').textContent=game.title;
$('genre').textContent=game.genre.toUpperCase();
$('timer').textContent=game.duration;
chaseGlobalLeaderboard.activate();
prepareRound();
requestAnimationFrame(frame);
const embeddedChase=document.documentElement.classList.contains('embedded-chase')&&window.parent!==window;
let arcadeVisible=!embeddedChase,boardVisible=true;
function syncRankedBoard(){
    if(game.id!=='chase'||document.hidden||!arcadeVisible||!boardVisible)return;
    void chaseGlobalLeaderboard.refresh();
    void chaseGlobalLeaderboard.flush();
}
window.addEventListener('online',syncRankedBoard);
document.addEventListener('visibilitychange',syncRankedBoard);
if(typeof IntersectionObserver==='function'){
    const boardObserver=new IntersectionObserver(([entry])=>{
        boardVisible=entry.isIntersecting;
        if(boardVisible)syncRankedBoard();
    });
    boardObserver.observe($('leaderboard'));
}
setInterval(syncRankedBoard,30000);






if(embeddedChase){
    let lastPointer=null, pointerFrame=null;
    function relayPointer(event){
        if(event.pointerType==='touch')return;
        lastPointer={x:event.clientX,y:event.clientY};
        if(pointerFrame!==null)return;
        pointerFrame=requestAnimationFrame(()=>{
            pointerFrame=null;
            window.parent.postMessage({type:'sage-arcade-pointer',point:lastPointer},location.origin);
        });
    }
    document.documentElement.addEventListener('pointerenter',relayPointer,{passive:true});
    document.addEventListener('pointermove',relayPointer,{passive:true});
    window.addEventListener('message',event=>{
        if(event.source!==window.parent||event.origin!==location.origin)return;
        if(event.data?.type!=='sage-arcade-visibility')return;
        arcadeVisible=event.data.visible===true;
        if(!arcadeVisible&&phase==='playing')pause();
        if(arcadeVisible)syncRankedBoard();
    });
}
