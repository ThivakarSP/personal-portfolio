'use strict';
// Global competition for Spellbound Chase only. The other arcade games retain their local rankings.
const chaseGlobalLeaderboard=(()=>{
    const playerKey='sage-chase-player-id',outboxKey='sage-chase-outbox-v2';
    const uuid=()=>{
        if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
        const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
        const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
    };
    let identity=null,rows=[],personal=null,personalHandle='',total=0,hasBoard=false,mode='connecting',flushing=false,requestVersion=0,debounce=null;
    let transientQueue=[],retryAt=0;
    const removedRounds=new Set();
    const callbacks=new Map();
    function playerId(){
        if(!identity){const saved=read(playerKey,'');identity=typeof saved==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(saved)?saved:uuid();save(playerKey,identity)}
        return identity;
    }
    function guestName(){return `Guest-${playerId().slice(0,5).toUpperCase()}`}
    function handleFor(name){return name&&name.trim()?name.trim():guestName()}
    const validHandle=name=>/^[\p{L}\p{N}_][\p{L}\p{N}_ .-]{0,17}$/u.test(name);
    function apiUrl(){
        const base=['localhost','127.0.0.1','[::1]'].includes(location.hostname)?'http://localhost:8000':'https://pocket-sage-backend.onrender.com';
        return base+'/api/spellbound-chase/leaderboard';
    }
    function currentHandle(){return handleFor($('handle').value)}
    function pending(){
        const stored=read(outboxKey,[]),entries=new Map();
        for(const item of [...(Array.isArray(stored)?stored:[]),...transientQueue]){
            if(item&&typeof item.round_id==='string'&&typeof item.player_id==='string'&&Array.isArray(item.replay)&&!removedRounds.has(item.round_id))entries.set(item.round_id,item);
        }
        return [...entries.values()];
    }
    function storePending(entries){
        try{
            localStorage.setItem(outboxKey,JSON.stringify(entries));
            transientQueue=[];removedRounds.clear();
        }catch{transientQueue=entries}
    }
    function removePending(id){removedRounds.add(id);storePending(pending())}
    function updateUi(){if(game.id==='chase')renderRanks()}
    async function request(url,options={},timeout=18000){
        const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
        try{
            const response=await fetch(url,{cache:'no-store',...options,signal:controller.signal});
            if(!response.ok){const error=new Error(`Leaderboard HTTP ${response.status}`);error.status=response.status;error.retryAfter=Number(response.headers.get('Retry-After'));throw error}
            return await response.json();
        }finally{clearTimeout(timer)}
    }
    function acceptBoard(data,handle){
        rows=Array.isArray(data.leaderboard)?data.leaderboard.filter(row=>row&&typeof row.handle==='string'&&Number.isFinite(row.score)).map(row=>({name:row.handle,score:row.score})).slice(0,5):[];
        total=Number.isFinite(data.total_players)?data.total_players:rows.length;hasBoard=true;mode='online';
        if(handle.toLowerCase()===currentHandle().toLowerCase()){personal=data.personal_best||null;personalHandle=handle}
        updateUi();
    }
    async function refresh(){
        const handle=currentHandle(),version=++requestVersion;
        if(!hasBoard)mode='connecting';updateUi();
        const params=new URLSearchParams();if(validHandle(handle)){params.set('player_id',playerId());params.set('handle',handle)}
        try{const query=params.toString();const data=await request(`${apiUrl()}${query?'?'+query:''}`);if(version===requestVersion)acceptBoard(data,handle)}
        catch{if(version===requestVersion){mode='offline';updateUi()}}
    }
    async function begin(start){
        const handle=currentHandle();if(!validHandle(handle)||!navigator.onLine)return null;
        try{
            const challenge=await request(apiUrl().replace(/\/leaderboard$/,'/rounds'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({player_id:playerId(),handle,start_x:start.x,start_y:start.y})},8000);
            if(typeof challenge.round_id!=='string'||!Number.isInteger(challenge.seed)||challenge.seed<=0)return null;
            if((challenge.start_x??450)!==start.x||(challenge.start_y??250)!==start.y)return null;
            return {...challenge,handle,player_id:playerId()};
        }catch{return null}
    }
    function queue(round,onResult){
        const {challenge}=round;
        if(!challenge)return;
        const item={round_id:challenge.round_id,player_id:challenge.player_id,handle:challenge.handle,score:round.score,crystals:round.crystals,duration_ms:round.duration,replay:round.replay};
        const entries=pending();if(!entries.some(entry=>entry.round_id===item.round_id))storePending([...entries,item]);
        callbacks.set(item.round_id,onResult);updateUi();void flush();
    }
    async function flush(){
        if(flushing||Date.now()<retryAt)return;flushing=true;
        try{
            // Re-read the queue after each response so a newer round or another tab cannot lose its submission.
            for(let i=0;i<8;i++){
                const item=pending()[0];if(!item)break;
                try{
                    const data=await request(apiUrl(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(item)});
                    removePending(item.round_id);++requestVersion;acceptBoard(data,item.handle);if(item.handle.toLowerCase()!==currentHandle().toLowerCase())void refresh();
                    callbacks.get(item.round_id)?.({kind:'submitted',rank:data.personal_best?.rank??null,best:data.personal_best?.score??item.score});callbacks.delete(item.round_id);
                }catch(error){
                    if(error.status&&error.status>=400&&error.status<500&&error.status!==429){removePending(item.round_id);callbacks.get(item.round_id)?.({kind:'rejected'});callbacks.delete(item.round_id);continue}
                    if(error.status===429)retryAt=Date.now()+1000*Math.max(5,error.retryAfter||30);
                    mode='offline';callbacks.get(item.round_id)?.({kind:'pending'});break;
                }
            }
        }finally{flushing=false;updateUi()}
    }
    function activate(){ $('handle').placeholder=guestName();void refresh();void flush(); }
    function scheduleRefresh(){clearTimeout(debounce);debounce=setTimeout(()=>{if(game.id==='chase')void refresh()},300)}
    function presentation(localRows){
        const count=pending().length,hasPending=count>0;
        if(mode==='online')return {rows,scope:'GLOBAL COMPETITION',description:`Top five players worldwide · ${total} ranked${hasPending?` · Syncing ${count} pending`:''}.`};
        if(hasBoard)return {rows,scope:'GLOBAL COMPETITION',description:`Last synced global scores${hasPending?' · Score sync pending':''}. Reconnecting…`};
        return {rows:mode==='connecting'?[]:localRows,scope:mode==='connecting'?'GLOBAL COMPETITION':'LOCAL FALLBACK',description:mode==='connecting'?'Connecting to the global leaderboard…':`Global leaderboard unavailable. Showing browser scores${hasPending?' · Sync pending':''}.`};
    }
    function best(){return personal&&personalHandle.toLowerCase()===currentHandle().toLowerCase()?Number(personal.score)||0:0}
    return {uuid,activate,scheduleRefresh,refresh,flush,queue,presentation,best,guestName,begin,validHandle};
})();
