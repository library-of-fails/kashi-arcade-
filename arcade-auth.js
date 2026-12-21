(function(){
  const style=document.createElement('style');
  style.textContent=`
  #kaGate{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:20px;background:radial-gradient(circle at 15% 10%,#194a57 0,transparent 38%),radial-gradient(circle at 90% 90%,#554500 0,transparent 36%),rgba(3,6,10,.97);color:#f7f8fa;font-family:system-ui,sans-serif}
  #kaGate[hidden]{display:none}
  #kaGate .ka-card{width:min(440px,100%);padding:28px;border:1px solid #ffd400;border-radius:22px;background:linear-gradient(145deg,#111b23,#11130e);box-shadow:0 22px 80px #0009}
  #kaGate .ka-mark{display:inline-grid;place-items:center;width:42px;height:42px;border-radius:12px;background:#ffd400;color:#080a0d;font-weight:1000;font-size:22px;margin-bottom:16px}
  #kaGate h1{font-size:clamp(32px,8vw,48px);line-height:.95;margin:0 0 12px;font-weight:1000;letter-spacing:-.04em}
  #kaGate h1 span{color:#ffd400}
  #kaGate p{color:#c4d0d7;line-height:1.5}
  #kaGate label{display:block;font-size:12px;font-weight:800;letter-spacing:.12em;color:#ffd400;margin:20px 0 7px}
  #kaGate input{width:100%;padding:14px;border:1px solid #3b5260;border-radius:11px;background:#080d12;color:white;font:600 16px system-ui}
  #kaGate button{width:100%;margin-top:13px;padding:14px;border:0;border-radius:11px;background:#ffd400;color:#080a0d;font-size:15px;font-weight:1000;cursor:pointer}
  #kaGate button:disabled{opacity:.55;cursor:wait}
  #kaGate .ka-note{min-height:22px;color:#ff8b8b;font-size:13px}
  #kaIdentity{display:inline-flex;align-items:center;gap:7px;padding:7px 11px;border:1px solid #ffd40066;border-radius:999px;background:#ffd40012;color:#ffd400;font-size:12px;font-weight:900;white-space:nowrap}
  #kaIdentity button{border:0;background:none;color:#fff;font:inherit;text-decoration:underline;cursor:pointer;padding:0}
  `;
  document.head.appendChild(style);
  const gate=document.createElement('div');
  gate.id='kaGate';gate.hidden=true;
  gate.innerHTML='<section class="ka-card"><div class="ka-mark">K</div><h1>ENTER <span>KASHI</span><br>ARCADE.</h1><p>Create your free guest identity once. The same nickname and account will be used across the arcade and supported games.</p><label for="kaNickname">YOUR PLAYER NAME</label><input id="kaNickname" maxlength="20" minlength="3" autocomplete="nickname" placeholder="Choose a nickname"><button id="kaContinue" type="button">CONTINUE AS GUEST ↗</button><p class="ka-note" id="kaError" role="status"></p><p style="font-size:12px;color:#8797a1">Guest accounts stay on this browser. Clearing browser data or changing devices can lose access unless you later link a permanent sign-in.</p></section>';
  document.body.appendChild(gate);

  const api={client:null,user:null,profile:null,nickname:null,ready:null};
  const GUEST_NAME_KEY='kashi-arcade-guest-name-v1';
  const RETURN_KEY='kashi-arcade-return-to-v1';
  const scriptUrl=document.currentScript&&document.currentScript.src;
  const basePath=scriptUrl?new URL('.',scriptUrl).pathname:'/kashi-arcade-/';
  const isHome=location.pathname===basePath||location.pathname===basePath+'index.html';
  const savedGuestName=()=>{try{return localStorage.getItem(GUEST_NAME_KEY)||''}catch(e){return ''}};
  const saveGuestName=name=>{try{if(name)localStorage.setItem(GUEST_NAME_KEY,name)}catch(e){}};
  const returnAfterLogin=()=>{try{const target=localStorage.getItem(RETURN_KEY);if(target&&target.startsWith(basePath)&&target!==location.pathname+location.search){localStorage.removeItem(RETURN_KEY);location.replace(target)}}catch(e){}};
  const sendToHomeForLogin=()=>{try{localStorage.setItem(RETURN_KEY,location.pathname+location.search)}catch(e){};location.replace(basePath)};
  const allowedEvents=new Set(['site_visit','game_launch','game_complete','score_submit','game_submit','nickname_update']);
  const validName=s=>/^[A-Za-z0-9_ -]{3,20}$/.test(s);
  function setIdentity(){
    const slot=document.getElementById('kaIdentity');
    if(!slot||!api.nickname)return;
    slot.innerHTML='';
    const label=document.createElement('span');label.textContent='PLAYER · '+api.nickname;
    const edit=document.createElement('button');edit.type='button';edit.textContent='EDIT';
    edit.addEventListener('click',async()=>{
      const next=prompt('Choose a new nickname (3–20 letters, numbers, spaces, _ or -):',api.nickname);
      if(next===null)return;
      const result=await api.updateNickname(next);
      if(result.error)alert(result.error);else setIdentity();
    });
    slot.append(label,edit);
  }
  async function readProfile(){
    for(let i=0;i<8;i++){
      const {data,error}=await api.client.from('arcade_profiles').select('nickname').eq('user_id',api.user.id).maybeSingle();
      if(error)throw error;
      if(data){api.profile=data;api.nickname=data.nickname;return data}
      await new Promise(r=>setTimeout(r,250));
    }
    throw new Error('Your player profile was not created. Refresh and try again.');
  }
  api.track=async function(eventType,gameId=null,details={}){
    if(!api.user||!allowedEvents.has(eventType))return {error:new Error('Invalid activity event.')};
    const safeDetails={};
    if(details&&typeof details==='object'){
      for(const key of ['path','title','score','source']){
        const value=details[key];
        if(['string','number','boolean'].includes(typeof value))safeDetails[key]=String(value).slice(0,160);
      }
    }
    const row={user_id:api.user.id,event_type:eventType,details:safeDetails};
    if(typeof gameId==='string'&&/^[0-9a-f-]{36}$/i.test(gameId))row.game_id=gameId;
    const {error}=await api.client.from('arcade_activity').insert(row);
    if(error)console.warn('KASHI activity log:',error.message);
    return {error};
  };
  api.updateNickname=async function(value){
    const nickname=String(value||'').trim();
    if(!validName(nickname))return {error:'Use 3–20 letters, numbers, spaces, underscores or hyphens.'};
    const {error}=await api.client.from('arcade_profiles').update({nickname}).eq('user_id',api.user.id);
    if(!error){api.nickname=nickname;api.profile={...(api.profile||{}),nickname};saveGuestName(nickname);await api.track('nickname_update',null,{source:'profile'});setIdentity();}
    return {error};
  };
  api.submitScore=async function(gameId,score){
    await api.ready;
    const value=Math.floor(Number(score));
    if(!Number.isSafeInteger(value)||value<0||value>1000000000)throw new Error('Invalid score.');
    const {error}=await api.client.from('arcade_scores').insert({game_id:gameId,user_id:api.user.id,score:value});
    if(error)throw error;
    await api.track('score_submit',gameId,{score:value});
    await api.track('game_complete',gameId,{score:value});
    return {success:true,score:value,user_id:api.user.id,nickname:api.nickname};
  };
  function showGate(prefill=''){
    gate.hidden=false;
    const nameInput=document.getElementById('kaNickname');
    if(prefill)nameInput.value=prefill;
    else if(!nameInput.value)nameInput.value='Player'+Math.random().toString(36).slice(2,8).toUpperCase();
    const button=document.getElementById('kaContinue');
    if(button.dataset.bound==='1')return;
    button.dataset.bound='1';
    button.addEventListener('click',async()=>{
      const nickname=nameInput.value.trim();
      if(!validName(nickname)){document.getElementById('kaError').textContent='Choose 3–20 letters, numbers, spaces, _ or -.';return}
      const activated=await activate(nickname);
      if(activated)resolveReady();
    });
  }
  let resolveReady=()=>{};
  async function activate(nickname){
    const button=document.getElementById('kaContinue'),errorBox=document.getElementById('kaError');
    button.disabled=true;errorBox.textContent='Connecting your guest account…';
    try{
      let {data:{session},error}=await api.client.auth.getSession();
      if(error)throw error;
      if(!session){
        const result=await api.client.auth.signInAnonymously();
        if(result.error)throw result.error;
        session=result.data.session;
      }
      api.user=session.user;
      await readProfile();
      if(nickname&&nickname!==api.nickname){
        const changed=await api.client.from('arcade_profiles').update({nickname}).eq('user_id',api.user.id);
        if(changed.error)throw changed.error;
        api.nickname=nickname;api.profile.nickname=nickname;
      }
      saveGuestName(api.nickname);
      gate.hidden=true;setIdentity();
      await api.track('site_visit',null,{path:location.pathname});
      document.dispatchEvent(new CustomEvent('kashi:ready',{detail:{user:api.user,nickname:api.nickname}}));
      returnAfterLogin();
      return true;
    }catch(e){
      errorBox.textContent=e.message||'Guest sign-in failed. Check Supabase Anonymous Sign-Ins.';
      button.disabled=false;
      return false;
    }
  }
  api.ready=new Promise((resolve,reject)=>{
    resolveReady=()=>resolve(api);
    (async()=>{
      try{
        if(!window.supabase||typeof SUPABASE_URL==='undefined'||typeof SUPABASE_ANON_KEY==='undefined')throw new Error('Arcade authentication configuration is missing.');
        const authOptions={persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'sb-kybpjdpritnakratkhnm-auth-token'};
        try{authOptions.storage=window.localStorage}catch(e){}
        api.client=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:authOptions});
        const {data:{session},error}=await api.client.auth.getSession();
        if(error)throw error;
        if(session){
          api.user=session.user;
          await readProfile();
          saveGuestName(api.nickname);
          gate.hidden=true;setIdentity();
          await api.track('site_visit',null,{path:location.pathname});
          document.dispatchEvent(new CustomEvent('kashi:ready',{detail:{user:api.user,nickname:api.nickname}}));
          resolve(api);returnAfterLogin();
        }else{
          const rememberedName=savedGuestName();
          if(rememberedName){
            gate.hidden=true;
            const result=await api.client.auth.signInAnonymously();
            if(result.error)throw result.error;
            api.user=result.data.user;
            await readProfile();
            if(api.nickname!==rememberedName){
              const changed=await api.client.from('arcade_profiles').update({nickname:rememberedName}).eq('user_id',api.user.id);
              if(changed.error)throw changed.error;
              api.nickname=rememberedName;api.profile.nickname=rememberedName;
            }
            saveGuestName(api.nickname);setIdentity();
            await api.track('site_visit',null,{path:location.pathname});
            document.dispatchEvent(new CustomEvent('kashi:ready',{detail:{user:api.user,nickname:api.nickname}}));
            resolve(api);returnAfterLogin();
          }else{
            // Keep the guest gate on the page the player requested. Never bounce
            // game links back to the homepage; this avoids redirect loops and
            // preserves the intended game route while the guest signs in.
            showGate(rememberedName);
          }
        }
      }catch(e){
        console.error('KASHI authentication:',e);
        // Authentication errors should be shown on the current page, not
        // redirected to the homepage where players can get trapped.
        showGate(savedGuestName());
        document.getElementById('kaError').textContent=e.message||'Authentication could not start.';
      }
    })();
  });
  window.KASHI_ARCADE=api;
})();