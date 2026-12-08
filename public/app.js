const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let me=null, games=[], socket=null, currentGame=null, gameLoop=null, gameState=null, chatSeen=new Set(), chatTimer=null;
const api=async(url,opts={})=>{
  const res=await fetch("/api"+url,{credentials:"same-origin",headers:{"Content-Type":"application/json",...(opts.headers||{})},...opts});
  let data={};try{data=await res.json()}catch{}
  if(!res.ok) throw new Error(data.error||"Something went wrong.");
  return data;
};
function notice(msg,error=false){const n=$("#notice");n.textContent=msg;n.classList.remove("hidden","error");if(error)n.classList.add("error");clearTimeout(notice.timer);notice.timer=setTimeout(()=>n.classList.add("hidden"),3300)}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function avatarSvg(a={}){const skin=a.skin||"#d9a47f",hair=a.hair||"#242424",shirt=a.shirt||"#777",pants=a.pants||"#333";return `<svg viewBox="0 0 100 130" aria-label="Player avatar"><rect x="24" y="78" width="23" height="43" rx="4" fill="${pants}"/><rect x="53" y="78" width="23" height="43" rx="4" fill="${pants}"/><rect x="17" y="43" width="66" height="43" rx="7" fill="${shirt}"/><rect x="8" y="46" width="12" height="36" rx="5" fill="${skin}"/><rect x="80" y="46" width="12" height="36" rx="5" fill="${skin}"/><rect x="27" y="5" width="46" height="48" rx="12" fill="${skin}"/><path d="M26 26 Q25 3 50 3 Q76 3 75 27 L72 18 Q50 27 28 18Z" fill="${hair}"/><circle cx="41" cy="31" r="2.5" fill="#171717"/><circle cx="59" cy="31" r="2.5" fill="#171717"/><path d="M43 41 Q50 47 57 41" stroke="#633d31" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`}
function avatarBox(a){return `<div class="mini-avatar" style="overflow:hidden;padding:2px">${avatarSvg(a)}</div>`}
function showView(name){
  if(!me && ["friends","chat","profile","settings"].includes(name)){openAuth("login");return}
  $$(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+name));
  $$(".nav").forEach(b=>b.classList.toggle("active",b.dataset.view===name));
  $("#pageName").textContent=name.toUpperCase();$(".sidebar").classList.remove("open");
  if(name==="friends")loadFriends();if(name==="chat")loadChat();if(name==="profile")loadProfile();if(name==="settings")loadSettings();
  window.scrollTo(0,0);
}
function gameCard(g,i){return `<article class="game-card"><div class="game-cover"><span class="game-index">0${i+1} / ARCADE</span><span class="game-tag">FOGLINE ORIGINAL</span><span class="game-emoji">${g.icon}</span></div><div class="game-info"><h3>${escapeHtml(g.name)}</h3><p>${escapeHtml(g.description)}</p><div class="game-meta"><span>${escapeHtml(g.genre)}</span><button class="play-btn" data-play="${g.id}">PLAY ↗</button></div></div></article>`}
function renderGames(){ $("#homeGames").innerHTML=games.slice(0,3).map(gameCard).join("");$("#allGames").innerHTML=games.map(gameCard).join("")}
function setUser(u){
  me=u;
  $("#guestActions").classList.toggle("hidden",!!me);$("#userActions").classList.toggle("hidden",!me);
  $("#sideUser").innerHTML=me?`${avatarBox(me.avatar)}<div><b>${escapeHtml(me.displayName)}</b><small>@${escapeHtml(me.username)}</small></div>`:`<div class="mini-avatar">?</div><div><b>Guest player</b><small>Not signed in</small></div>`;
  $("#topAvatar").innerHTML=me?avatarSvg(me.avatar):"?";
  $("#chatInput").disabled=!me;$("#sendChat").disabled=!me;
  if(me) refreshBadges();
}
async function refreshBadges(){try{const d=await api("/friends");$("#friendBadge").textContent=d.incoming.length;$("#friendBadge").classList.toggle("hidden",!d.incoming.length)}catch{}}
function openAuth(mode){const reg=mode==="register";$("#authModal").classList.remove("hidden");$("#authTitle").textContent=reg?"Create your account":"Welcome back";$("#authSubtitle").textContent=reg?"Join the community and start playing.":"Sign in to continue your adventure.";$("#usernameLabel").classList.toggle("hidden",!reg);$("#displayLabel").classList.toggle("hidden",!reg);$("#emailLabel").classList.remove("hidden");$("#emailLabel").firstChild.textContent=reg?"Email":"Email or username";$("#authUsername").required=reg;$("#authDisplay").required=reg;$("#authEmail").required=true;$("#authEmail").type=reg?"email":"text";$("#authPassword").autocomplete=reg?"new-password":"current-password";$("#authSubmit").textContent=reg?"Create account":"Sign in";$("#authSwitch").innerHTML=reg?'Already have an account? <button class="text-btn" data-auth="login">Sign in</button>':'New to FoglineBlox? <button class="text-btn" data-auth="register">Create account</button>';$("#authError").textContent="";$("#authForm").dataset.mode=mode}
async function loadFriends(){
  const d=await api("/friends");
  $("#friendCount").textContent=d.friends.length+" players";
  $("#friendList").innerHTML=d.friends.length?d.friends.map(u=>playerRow(u,"friend")).join(""):'<div class="empty-state">No friends yet. Search for players above.</div>';
  $("#requestList").innerHTML=d.incoming.length?d.incoming.map(r=>playerRow(r.from,"request",r.id)).join(""):'<div class="empty-state">No incoming requests.</div>';
  refreshBadges();
}
function playerRow(u,type,requestId){return `<div class="player-row">${avatarBox(u.avatar)}<div class="player-details"><b>${escapeHtml(u.displayName)}</b><small>@${escapeHtml(u.username)}</small></div><div class="player-actions">${type==="request"?`<button class="small-btn" data-accept="${requestId}">Accept</button><button class="small-btn" data-decline="${requestId}">Decline</button>`:type==="friend"?`<button class="small-btn" data-remove="${u.id}">Remove</button>`:`<button class="small-btn" data-add="${escapeHtml(u.username)}">Add friend</button>`}</div></div>`}
async function searchPlayers(){const q=$("#playerSearch").value.trim();if(!q)return;const d=await api("/players?q="+encodeURIComponent(q));$("#playerResults").innerHTML=d.users.length?d.users.map(u=>playerRow(u,"search")).join(""):'<div class="empty-state">No players found.</div>'}
async function loadProfile(){
  if(!me)return;
  const d=await api("/profile/"+encodeURIComponent(me.username)),u=d.user,a=u.avatar||{};
  $("#profileContent").innerHTML=`<div class="profile-card"><div class="big-avatar">${avatarSvg(a)}</div><h2>${escapeHtml(u.displayName)}</h2><p>@${escapeHtml(u.username)}</p><p>${escapeHtml(u.bio||"No bio yet.")}</p><small class="muted">PLAYER SINCE ${new Date(u.createdAt).toLocaleDateString()}</small></div><div class="panel"><div class="panel-head"><h3>Edit profile</h3><span class="muted">Your public identity</span></div><form id="profileForm" class="profile-form"><label>Display name<input id="profileName" maxlength="28" value="${escapeHtml(u.displayName)}"></label><label>About you<textarea id="profileBio" maxlength="160">${escapeHtml(u.bio||"")}</textarea></label><button class="btn btn-white">Save profile</button></form><div class="rule"></div><div class="panel-head"><h3>Avatar editor</h3><span class="muted">Make it yours</span></div><div class="avatar-editor"><label>Skin tone<select id="skin">${options(["#f1c7a5","#d9a47f","#a96f50","#75452f","#e5b98d"],a.skin)}</select></label><label>Hair color<select id="hair">${options(["#242424","#5b3825","#d6b45d","#a8a8a8","#eeeeee","#7b4ca0"],a.hair)}</select></label><label>Shirt color<select id="shirt">${options(["#ffffff","#bdbdbd","#777777","#333333","#8b8b8b"],a.shirt)}</select></label><label>Pants color<select id="pants">${options(["#222222","#555555","#888888","#eeeeee","#444444"],a.pants)}</select></label></div><button id="saveAvatar" class="btn btn-white" style="margin-top:14px">Save avatar</button></div>`;
}
function options(arr,val){return arr.map(x=>`<option value="${x}" ${x===val?"selected":""}>${x}</option>`).join("")}
async function loadSettings(){if(!me)return;$("#settingsAccount").innerHTML=`Signed in as <b>@${escapeHtml(me.username)}</b>`;$("#logoutBtn").classList.remove("hidden")}
function connectSocket(){if(socket)socket.disconnect();socket=io();socket.on("chat:new",m=>{if($("#view-chat").classList.contains("active"))appendMessage(m);});}
function appendMessage(m){
  if(chatSeen.has(m.id))return;chatSeen.add(m.id);
  const box=$("#chatMessages");if(box.querySelector(".empty-state"))box.innerHTML="";
  const mine=m.userId===me?.id;
  const el=document.createElement("div");el.className="message"+(mine?" mine":"");
  el.innerHTML=`<div class="mini-avatar">${escapeHtml((m.displayName||m.username||"?").slice(0,1).toUpperCase())}</div><div class="message-bubble"><div class="message-head">${escapeHtml(m.displayName||m.username)}<time>${new Date(m.time).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</time></div><p>${escapeHtml(m.text)}</p>${!mine?`<div class="message-tools"><button data-report="${m.id}">Report</button><button data-block="${m.userId}">Block player</button></div>`:""}</div>`;
  box.appendChild(el);box.scrollTop=box.scrollHeight;
}
async function loadChat(){const d=await api("/messages");$("#chatMessages").innerHTML="";chatSeen.clear();if(!d.messages.length)$("#chatMessages").innerHTML='<div class="empty-state">No messages yet. Be the first to say hello!</div>';d.messages.forEach(appendMessage)}
async function start(){
  const [g,u]=await Promise.all([api("/games"),api("/me")]);games=g.games;renderGames();setUser(u.user);connectSocket();
}
document.addEventListener("click",async e=>{
  const view=e.target.closest("[data-view]");if(view){e.preventDefault();showView(view.dataset.view);return}
  const authBtn=e.target.closest("[data-auth]");if(authBtn){openAuth(authBtn.dataset.auth);return}
  if(e.target.closest("[data-close]")){$("#authModal").classList.add("hidden");return}
  const play=e.target.closest("[data-play]");if(play){launchGame(play.dataset.play);return}
  const add=e.target.closest("[data-add]");if(add){try{await api("/friends/request",{method:"POST",body:JSON.stringify({username:add.dataset.add})});notice("Friend request sent.");loadFriends()}catch(err){notice(err.message,true)}return}
  const accept=e.target.closest("[data-accept]");if(accept){await api("/friends/respond",{method:"POST",body:JSON.stringify({requestId:accept.dataset.accept,accept:true})});notice("Friend request accepted.");loadFriends();return}
  const decline=e.target.closest("[data-decline]");if(decline){await api("/friends/respond",{method:"POST",body:JSON.stringify({requestId:decline.dataset.decline,accept:false})});loadFriends();return}
  const remove=e.target.closest("[data-remove]");if(remove){await api("/friends/"+remove.dataset.remove,{method:"DELETE"});notice("Friend removed.");loadFriends();return}
  const report=e.target.closest("[data-report]");if(report){const reason=prompt("Why are you reporting this message? (Spam, harassment, inappropriate, other)");if(reason){try{await api("/report",{method:"POST",body:JSON.stringify({messageId:report.dataset.report,reason})});notice("Report submitted for review.")}catch(err){notice(err.message,true)}}return}
  const block=e.target.closest("[data-block]");if(block){if(confirm("Block this player? Their messages will be hidden from you.")){await api("/block/"+block.dataset.block,{method:"POST"});notice("Player blocked.");loadChat()}return}
});
$("#mobileMenu").onclick=()=>$(".sidebar").classList.toggle("open");
$("#searchPlayers").onclick=()=>searchPlayers().catch(e=>notice(e.message,true));
$("#playerSearch").addEventListener("keydown",e=>{if(e.key==="Enter")searchPlayers().catch(x=>notice(x.message,true))});
$("#authForm").addEventListener("submit",async e=>{
  e.preventDefault();const mode=e.currentTarget.dataset.mode;$("#authError").textContent="";
  try{const body=mode==="register"?{username:$("#authUsername").value,displayName:$("#authDisplay").value,email:$("#authEmail").value,password:$("#authPassword").value}:{login:$("#authEmail").value||$("#authUsername").value,password:$("#authPassword").value};
    if(mode==="login")body.login=($("#authEmail").value||$("#authUsername").value);
    const d=await api("/"+(mode==="register"?"register":"login"),{method:"POST",body:JSON.stringify(body)});
    setUser(d.user);$("#authModal").classList.add("hidden");notice("Welcome to FoglineBlox, "+d.user.displayName+"!");showView("home");
  }catch(err){$("#authError").textContent=err.message}
});
$("#authEmail").addEventListener("input",()=>{if($("#authForm").dataset.mode==="login")$("#authEmail").placeholder="Email or username"});
$("#authForm").querySelector("#authEmail").setAttribute("autocomplete","username");
$("#sendChat").onclick=sendMessage;$("#chatInput").addEventListener("keydown",e=>{if(e.key==="Enter")sendMessage()});
async function sendMessage(){const text=$("#chatInput").value.trim();if(!text)return;try{await api("/messages",{method:"POST",body:JSON.stringify({text})});$("#chatInput").value=""}catch(e){notice(e.message,true)}}
$("#profileContent").addEventListener("submit",async e=>{if(e.target.id!=="profileForm")return;e.preventDefault();try{const d=await api("/profile",{method:"PATCH",body:JSON.stringify({displayName:$("#profileName").value,bio:$("#profileBio").value})});me=d.user;notice("Profile saved.");loadProfile();setUser(me)}catch(err){notice(err.message,true)}});
$("#profileContent").addEventListener("click",async e=>{if(e.target.id!=="saveAvatar")return;try{const d=await api("/avatar",{method:"PATCH",body:JSON.stringify({skin:$("#skin").value,hair:$("#hair").value,shirt:$("#shirt").value,pants:$("#pants").value})});me.avatar=d.avatar;notice("Avatar saved.");loadProfile();setUser(me)}catch(err){notice(err.message,true)}});
$("#logoutBtn").onclick=async()=>{await api("/logout",{method:"POST"});setUser(null);notice("Signed out.");showView("home")};
$("#closeGame").onclick=closeGame;
function closeGame(){if(gameLoop)cancelAnimationFrame(gameLoop);gameLoop=null;$("#gameModal").classList.add("hidden");currentGame=null}
function launchGame(id){const g=games.find(x=>x.id===id);if(!g)return;currentGame=g;$("#gameTitle").textContent=g.name;$("#gameModal").classList.remove("hidden");startGame(id)}
function startGame(id){
  const stage=$("#gameStage");stage.innerHTML='<canvas id="gameCanvas" width="900" height="430"></canvas>';const c=$("#gameCanvas"),ctx=c.getContext("2d");const W=900,H=430;
  if(gameLoop)cancelAnimationFrame(gameLoop);
  gameState={score:0,frame:0,done:false,player:{x:90,y:300,vx:0,vy:0},coins:0,plants:[],money:100,level:1,enemy:{x:720,y:300},keys:{},last:0};
  const s=gameState;
  const controls=$("#gameControls");
  const button=(label,fn)=>{const b=document.createElement("button");b.textContent=label;b.onclick=fn;controls.appendChild(b);return b};
  controls.innerHTML="";
  const finish=async score=>{if(s.done)return;s.done=true;controls.querySelectorAll("button").forEach(b=>b.disabled=true);const b=document.createElement("span");b.textContent="Run complete — score "+score;controls.appendChild(b);if(me){try{await api("/scores",{method:"POST",body:JSON.stringify({gameId:id,score})})}catch{}}button("Play again",()=>startGame(id))};
  const keyDown=e=>{if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key))e.preventDefault();s.keys[e.key.toLowerCase()]=true};
  const keyUp=e=>s.keys[e.key.toLowerCase()]=false;
  window.addEventListener("keydown",keyDown);window.addEventListener("keyup",keyUp);
  const cleanup=()=>{window.removeEventListener("keydown",keyDown);window.removeEventListener("keyup",keyUp)};
  $("#closeGame").onclick=()=>{cleanup();closeGame()};
  const text=(t,x,y,size=16,color="#eee")=>{ctx.fillStyle=color;ctx.font=`${size}px Manrope,Arial`;ctx.fillText(t,x,y)};
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
  const circle=(x,y,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()};
  const bg=()=>{rect(0,0,W,H,"#111");for(let x=0;x<W;x+=45){rect(x,0,1,H,"#202020")}for(let y=0;y<H;y+=45){rect(0,y,W,1,"#202020")}};
  const player=(x,y)=>{rect(x-13,y-10,26,25,"#ddd");rect(x-11,y-31,22,21,"#b9b9b9");rect(x-7,y-24,4,4,"#111");rect(x+3,y-24,4,4,"#111")};
  let last=performance.now();
  function frame(now){
    const dt=Math.min(.035,(now-last)/1000);last=now;s.frame++;
    bg();
    if(id==="fog-obby"){
      rect(0,365,W,65,"#252525");const platforms=[[0,365,170],[220,325,120],[405,280,120],[590,235,110],[770,185,130]];
      platforms.forEach(p=>rect(p[0],p[1],p[2],12,"#aaa"));
      for(let i=0;i<5;i++){const x=270+i*120;circle(x,350,7,"#666")}
      s.player.vx=((s.keys["arrowright"]||s.keys["d"])?1:0)-((s.keys["arrowleft"]||s.keys["a"])?1:0);s.player.x+=s.player.vx*230*dt;s.player.vy+=750*dt;s.player.y+=s.player.vy*dt;
      if(s.keys[" "]||s.keys["arrowup"]||s.keys["w"]){if(s.player.grounded){s.player.vy=-390;s.player.grounded=false}}
      s.player.grounded=false;
      platforms.forEach(p=>{if(s.player.x>p[0]-10&&s.player.x<p[0]+p[2]+10&&s.player.y+15>=p[1]&&s.player.y+15<=p[1]+20&&s.player.vy>0){s.player.y=p[1]-15;s.player.vy=0;s.player.grounded=true}});
      if(s.player.y>H+30){s.player.x=90;s.player.y=300;s.player.vy=0;s.score=Math.max(0,s.score-10)}
      s.score=Math.max(s.score,Math.floor(s.player.x));player(s.player.x,s.player.y);
      text("DISTANCE  "+Math.floor(s.score),22,32,16);text("Reach the glowing finish →",640,32,14,"#aaa");
      rect(850,150,8,35,"#fff");if(s.player.x>850){finish(Math.floor(s.score)+500);cleanup();return}
    } else if(id==="grow-garden"){
      rect(80,90,740,285,"#242424");for(let i=0;i<5;i++)for(let j=0;j<3;j++){const x=140+i*145,y=145+j*72;rect(x,y,90,45,"#393939");const plant=s.plants.find(p=>p.x===i&&p.y===j);if(plant){circle(x+45,y+24,Math.min(plant.grow,16),"#aaa");rect(x+43,y+24,4,13,"#777")}}
      text("MY LITTLE GARDEN",25,35,17);text("COINS: "+s.money,730,35,16);
      text("Click an empty plot to plant • Click again to harvest",205,405,14,"#aaa");
      s.plants.forEach(p=>p.grow=Math.min(17,p.grow+.006));
      c.onclick=e=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;const i=Math.floor((x-140)/145),j=Math.floor((y-145)/72);if(i<0||i>4||j<0||j>2)return;let p=s.plants.find(p=>p.x===i&&p.y===j);if(!p){if(s.money>=10){s.money-=10;s.plants.push({x:i,y:j,grow:1})}}else if(p.grow>=8){s.money+=25;s.plants=s.plants.filter(q=>q!==p)}};
      button("Buy seeds · 10 coins",()=>{if(s.money>=10){s.money-=10;s.plants.push({x:Math.floor(Math.random()*5),y:Math.floor(Math.random()*3),grow:1})}});
      button("Harvest ready crops",()=>{const ready=s.plants.filter(p=>p.grow>=8);s.money+=ready.length*25;s.score+=ready.length*25;s.plants=s.plants.filter(p=>p.grow<8)});
      text("GROWTH: "+s.plants.filter(p=>p.grow>=8).length+" ready",25,70,13,"#aaa");
    } else if(id==="hide-seek"){
      rect(70,65,760,310,"#202020");for(let i=0;i<6;i++){rect(100+i*120,100,65,60,"#444");rect(110+i*120,110,45,40,"#292929")}
      player(s.player.x,s.player.y);circle(s.enemy.x,s.enemy.y,16,"#aaa");text("YOU",s.player.x-16,s.player.y+27,10);text("SEEKER",s.enemy.x-28,s.enemy.y+30,10);
      s.player.x+=((((s.keys["arrowright"]||s.keys["d"])?1:0)-((s.keys["arrowleft"]||s.keys["a"])?1:0))*180*dt);
      s.player.y+=((((s.keys["arrowdown"]||s.keys["s"])?1:0)-((s.keys["arrowup"]||s.keys["w"])?1:0))*180*dt);
      s.player.x=Math.max(85,Math.min(815,s.player.x));s.player.y=Math.max(90,Math.min(350,s.player.y));
      if(s.frame%60===0){s.enemy.x+=(s.player.x>s.enemy.x?1:-1)*24;s.enemy.y+=(s.player.y>s.enemy.y?1:-1)*18}
      const dist=Math.hypot(s.player.x-s.enemy.x,s.player.y-s.enemy.y);s.score++;
      text("HIDE! SURVIVE THE SEEKER",22,32,16);text("TIME: "+Math.floor(s.score/60)+"s",760,32,16);
      if(dist<28){text("FOUND! The seeker caught you.",300,215,22);finish(Math.max(0,1000-Math.floor(s.score)));cleanup();return}
      if(s.score>1800){text("YOU ESCAPED!",360,215,24);finish(1500);cleanup();return}
    } else if(id==="slap-arena"){
      rect(110,65,680,310,"#292929");circle(450,220,135,"#333");circle(450,220,120,"#444");
      player(s.player.x,s.player.y);circle(s.enemy.x,s.enemy.y,18,"#aaa");
      s.player.x+=((((s.keys["arrowright"]||s.keys["d"])?1:0)-((s.keys["arrowleft"]||s.keys["a"])?1:0))*190*dt);
      s.player.y+=((((s.keys["arrowdown"]||s.keys["s"])?1:0)-((s.keys["arrowup"]||s.keys["w"])?1:0))*190*dt);
      const dx=s.enemy.x-s.player.x,dy=s.enemy.y-s.player.y,dist=Math.hypot(dx,dy)||1;s.enemy.x+=dx/dist*55*dt;s.enemy.y+=dy/dist*55*dt;
      s.player.x=Math.max(110,Math.min(790,s.player.x));s.player.y=Math.max(75,Math.min(365,s.player.y));
      if(s.keys[" "]&&dist<65&&s.frame%22===0){s.enemy.x+=dx/dist*95;s.enemy.y+=dy/dist*95;s.score+=10}
      if(s.enemy.x<100||s.enemy.x>800||s.enemy.y<55||s.enemy.y>380){s.score+=100;s.enemy={x:700,y:100};}
      text("MOVE WITH WASD / ARROWS • SPACE TO SLAP",20,30,15);text("SCORE "+s.score,760,30,15);
      if(s.frame>3600){finish(s.score);cleanup();return}
    } else if(id==="fog-tycoon"){
      rect(60,65,780,310,"#202020");text("FOG INDUSTRIES",85,105,18);text("CASH  $"+Math.floor(s.money),680,105,18);
      for(let i=0;i<s.level;i++){const x=100+(i%5)*145,y=170+Math.floor(i/5)*110;rect(x,y,95,65,"#555");rect(x+12,y-25,70,25,"#888");rect(x+38,y-12,18,12,"#222");}
      s.money+=s.level*.035;
      text("Build new production floors and earn more income.",90,350,14,"#aaa");
      button("Build upgrade · $50",()=>{if(s.money>=50){s.money-=50;s.level++;s.score+=50}else notice("You need more coins.")});
      button("Collect income",()=>{const earn=Math.floor(s.money);s.score+=earn;s.money=100});
      text("LEVEL "+s.level+"  •  INCOME "+(s.level*2)+"/SEC",90,135,14);
    }
    gameLoop=requestAnimationFrame(frame);
  }
  if(id==="grow-garden"){c.onclick=null;button("Plant random seed · 10",()=>{if(s.money>=10){s.money-=10;s.plants.push({x:Math.floor(Math.random()*5),y:Math.floor(Math.random()*3),grow:1})}})}
  if(id==="fog-obby")text;
  if(id==="hide-seek"||id==="slap-arena"||id==="fog-obby"){const hint=document.createElement("span");hint.textContent=id==="fog-obby"?"Move: A/D or ←/→ · Jump: Space / ↑":"Move: WASD or arrow keys"+(id==="slap-arena"?" · Space to slap":"");controls.appendChild(hint)}
  frame(performance.now());
}
start().catch(e=>notice(e.message,true));
