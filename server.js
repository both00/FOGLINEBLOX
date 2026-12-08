const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: false } });
const PORT = Number(process.env.PORT || 3000);
const SECRET = process.env.SESSION_SECRET || "development-only-change-this-secret-before-deploying";
const DB_PATH = path.join(__dirname, "data", "db.json");

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/api", rateLimit({ windowMs: 60_000, limit: 180, standardHeaders: true, legacyHeaders: false }));

const defaultDb = { users: [], sessions: [], messages: [], friendRequests: [], friendships: [], reports: [], scores: [] };
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
if (!fs.existsSync(DB_PATH)) fs.writeFileSync(DB_PATH, JSON.stringify(defaultDb, null, 2));
let db;
try { db = { ...defaultDb, ...JSON.parse(fs.readFileSync(DB_PATH, "utf8")) }; }
catch { db = { ...defaultDb }; fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)); }
let saveTimer;
function saveDb() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DB_PATH + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, DB_PATH);
  }, 80);
}
const id = () => crypto.randomUUID();
const clean = (v, max=40) => String(v ?? "").trim().replace(/[<>]/g, "").slice(0, max);
const cookieOptions = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 1000*60*60*24*14 };
function getCookie(req, name) {
  const raw = req.headers.cookie || "";
  const item = raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="));
  return item ? decodeURIComponent(item.slice(name.length+1)) : "";
}
function currentUser(req) {
  const token = getCookie(req, "fog_session");
  if (!token) return null;
  const session = db.sessions.find(s => s.token === token && s.expires > Date.now());
  if (!session) return null;
  return db.users.find(u => u.id === session.userId) || null;
}
function publicUser(u) {
  return { id:u.id, username:u.username, displayName:u.displayName, bio:u.bio, avatar:u.avatar, createdAt:u.createdAt };
}
function auth(req,res,next) {
  const u = currentUser(req);
  if (!u) return res.status(401).json({ error:"Please sign in to continue." });
  req.user = u; next();
}
function pair(a,b) { return [a,b].sort().join(":"); }
const gameCatalog = [
  { id:"fog-obby", name:"Fog Obby", genre:"Obstacle course", description:"Jump across floating platforms, dodge hazards and reach the finish.", players:"Solo challenge", color:"mint", icon:"🏁" },
  { id:"grow-garden", name:"Grow a Garden", genre:"Garden simulator", description:"Plant seeds, water crops and build a peaceful little garden.", players:"Solo simulator", color:"green", icon:"🌱" },
  { id:"hide-seek", name:"Hide & Seek", genre:"Arcade", description:"Find a hiding spot before the seeker bot discovers you.", players:"Vs. seeker bot", color:"blue", icon:"🕵️" },
  { id:"slap-arena", name:"Slap Arena", genre:"Arena", description:"Outplay training bots and stay on the arena platform.", players:"Bot arena", color:"red", icon:"🥊" },
  { id:"fog-tycoon", name:"Fog Tycoon", genre:"Builder", description:"Build your own growing business and collect income.", players:"Solo builder", color:"gold", icon:"🏗️" }
];
const banned = /\b(?:kill yourself|kys|n[i1]gg[e3]r|f[a4]gg[o0]t|retard)\b/i;
function validMessage(text) {
  const t = clean(text, 240);
  if (!t) return "Message cannot be empty.";
  if (t.length > 240) return "Message is too long (240 characters max).";
  if (banned.test(t)) return "That message was blocked by the chat safety filter.";
  return null;
}

app.get("/api/health", (_,res)=>res.json({ ok:true, name:"FoglineBlox", version:"1.0.0" }));
app.get("/api/games", (_,res)=>res.json({ games:gameCatalog }));
app.get("/api/me", (req,res) => {
  const u = currentUser(req);
  if (!u) return res.json({ user:null });
  res.json({ user:publicUser(u), friends:db.friendships.filter(f=>f.includes(u.id)).length });
});

const authLimiter = rateLimit({ windowMs: 15*60_000, limit: 12, message:{error:"Too many attempts. Please wait a little and try again."} });
app.post("/api/register", authLimiter, async (req,res) => {
  const username = clean(req.body.username, 20);
  const displayName = clean(req.body.displayName || username, 28);
  const email = clean(req.body.email, 120).toLowerCase();
  const password = String(req.body.password || "");
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return res.status(400).json({error:"Username must be 3–20 characters: letters, numbers or underscores."});
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({error:"Enter a valid email address."});
  if (password.length < 8 || password.length > 72) return res.status(400).json({error:"Password must be 8–72 characters."});
  if (db.users.some(u=>u.username.toLowerCase()===username.toLowerCase())) return res.status(409).json({error:"That username is already taken."});
  if (db.users.some(u=>u.email===email)) return res.status(409).json({error:"An account with that email already exists."});
  const user = { id:id(), username, displayName, email, password:await bcrypt.hash(password,12), bio:"Hey! I'm new to FoglineBlox.", avatar:{skin:"#d9a47f",hair:"#242424",shirt:"#777777",pants:"#333333",face:"smile"}, createdAt:new Date().toISOString() };
  db.users.push(user);
  const token = crypto.randomBytes(32).toString("hex");
  db.sessions.push({token,userId:user.id,expires:Date.now()+cookieOptions.maxAge});
  saveDb(); res.cookie("fog_session",token,cookieOptions).json({user:publicUser(user)});
});
app.post("/api/login", authLimiter, async (req,res) => {
  const login = clean(req.body.login,120).toLowerCase(), password = String(req.body.password||"");
  const user = db.users.find(u=>u.email===login || u.username.toLowerCase()===login);
  if (!user || !await bcrypt.compare(password,user.password)) return res.status(401).json({error:"Incorrect username/email or password."});
  const token = crypto.randomBytes(32).toString("hex");
  db.sessions.push({token,userId:user.id,expires:Date.now()+cookieOptions.maxAge});
  saveDb(); res.cookie("fog_session",token,cookieOptions).json({user:publicUser(user)});
});
app.post("/api/logout", (req,res)=>{
  const token=getCookie(req,"fog_session"); db.sessions=db.sessions.filter(s=>s.token!==token); saveDb();
  res.clearCookie("fog_session",{path:"/"}).json({ok:true});
});

app.get("/api/profile/:username", (req,res)=>{
  const u=db.users.find(x=>x.username.toLowerCase()===String(req.params.username).toLowerCase());
  if(!u) return res.status(404).json({error:"Player not found."});
  const me=currentUser(req);
  res.json({user:{...publicUser(u),email:me?.id===u.id?u.email:undefined},isMe:me?.id===u.id,friend:!!me&&db.friendships.some(f=>f.includes(me.id)&&f.includes(u.id))});
});
app.patch("/api/profile",auth,(req,res)=>{
  const displayName=clean(req.body.displayName,28), bio=clean(req.body.bio,160);
  if(!displayName) return res.status(400).json({error:"Display name cannot be empty."});
  req.user.displayName=displayName; req.user.bio=bio; saveDb(); res.json({user:publicUser(req.user)});
});
app.patch("/api/avatar",auth,(req,res)=>{
  const allowed={skin:["#f1c7a5","#d9a47f","#a96f50","#75452f","#e5b98d"],hair:["#242424","#5b3825","#d6b45d","#a8a8a8","#eeeeee","#7b4ca0"],shirt:["#ffffff","#bdbdbd","#777777","#333333","#8b8b8b"],pants:["#222222","#555555","#888888","#eeeeee","#444444"],face:["smile","cool","happy"]};
  const next={};
  for(const key of Object.keys(allowed)) next[key]=allowed[key].includes(req.body[key])?req.body[key]:req.user.avatar[key];
  req.user.avatar=next; saveDb(); res.json({avatar:next});
});

app.get("/api/players",auth,(req,res)=>{
  const q=clean(req.query.q||"",30).toLowerCase();
  const users=db.users.filter(u=>u.id!==req.user.id && (!q||u.username.toLowerCase().includes(q)||u.displayName.toLowerCase().includes(q))).slice(0,30).map(publicUser);
  res.json({users});
});
app.get("/api/friends",auth,(req,res)=>{
  const ids=db.friendships.filter(f=>f.includes(req.user.id)).map(f=>f.find(x=>x!==req.user.id));
  const friends=ids.map(uid=>db.users.find(u=>u.id===uid)).filter(Boolean).map(publicUser);
  const incoming=db.friendRequests.filter(r=>r.to===req.user.id&&r.status==="pending").map(r=>({...r,from:publicUser(db.users.find(u=>u.id===r.from))}));
  const outgoing=db.friendRequests.filter(r=>r.from===req.user.id&&r.status==="pending");
  res.json({friends,incoming,outgoing});
});
app.post("/api/friends/request",auth,(req,res)=>{
  const target=db.users.find(u=>u.username.toLowerCase()===clean(req.body.username,20).toLowerCase());
  if(!target||target.id===req.user.id) return res.status(400).json({error:"Player not found."});
  if(db.friendships.some(f=>f.includes(req.user.id)&&f.includes(target.id))) return res.status(409).json({error:"You are already friends."});
  if(db.friendRequests.some(r=>r.from===req.user.id&&r.to===target.id&&r.status==="pending")) return res.status(409).json({error:"Request already sent."});
  const reverse=db.friendRequests.find(r=>r.from===target.id&&r.to===req.user.id&&r.status==="pending");
  if(reverse){ reverse.status="accepted"; db.friendships.push([req.user.id,target.id]); }
  else db.friendRequests.push({id:id(),from:req.user.id,to:target.id,status:"pending",createdAt:Date.now()});
  saveDb(); res.json({ok:true});
});
app.post("/api/friends/respond",auth,(req,res)=>{
  const r=db.friendRequests.find(x=>x.id===req.body.requestId&&x.to===req.user.id&&x.status==="pending");
  if(!r) return res.status(404).json({error:"Friend request not found."});
  r.status=req.body.accept?"accepted":"declined";
  if(req.body.accept&&!db.friendships.some(f=>f.includes(r.from)&&f.includes(r.to))) db.friendships.push([r.from,r.to]);
  saveDb(); res.json({ok:true});
});
app.delete("/api/friends/:id",auth,(req,res)=>{
  db.friendships=db.friendships.filter(f=>!(f.includes(req.user.id)&&f.includes(req.params.id))); saveDb(); res.json({ok:true});
});

app.get("/api/messages",auth,(req,res)=>{
  const blocked=new Set(db.users.find(u=>u.id===req.user.id)?.blocked||[]);
  const messages=db.messages.filter(m=>!blocked.has(m.userId)).slice(-80).map(m=>({...m,me:m.userId===req.user.id}));
  res.json({messages});
});
app.post("/api/messages",auth,(req,res)=>{
  const error=validMessage(req.body.text); if(error) return res.status(400).json({error});
  const recent=db.messages.filter(m=>m.userId===req.user.id&&Date.now()-m.time<5000);
  if(recent.length>=4) return res.status(429).json({error:"You're sending messages too quickly. Please slow down."});
  const message={id:id(),userId:req.user.id,username:req.user.username,displayName:req.user.displayName,text:clean(req.body.text,240),time:Date.now()};
  db.messages.push(message); if(db.messages.length>500) db.messages=db.messages.slice(-500);
  saveDb(); io.emit("chat:new",message); res.json({message});
});
app.post("/api/block/:id",auth,(req,res)=>{
  if(req.params.id===req.user.id) return res.status(400).json({error:"You cannot block yourself."});
  req.user.blocked=req.user.blocked||[]; if(!req.user.blocked.includes(req.params.id)) req.user.blocked.push(req.params.id);
  saveDb(); res.json({ok:true});
});
app.post("/api/report",auth,(req,res)=>{
  const message=db.messages.find(m=>m.id===req.body.messageId);
  if(!message||message.userId===req.user.id) return res.status(400).json({error:"This message cannot be reported."});
  if(db.reports.some(r=>r.messageId===message.id&&r.reporter===req.user.id)) return res.status(409).json({error:"You've already reported this message."});
  db.reports.push({id:id(),messageId:message.id,reporter:req.user.id,reason:clean(req.body.reason||"Other",60),createdAt:Date.now()});
  saveDb(); res.json({ok:true});
});
app.post("/api/scores",auth,(req,res)=>{
  const game=gameCatalog.find(g=>g.id===req.body.gameId);
  const score=Math.max(0,Math.min(1000000,Math.floor(Number(req.body.score)||0)));
  if(!game) return res.status(400).json({error:"Unknown game."});
  db.scores.push({id:id(),gameId:game.id,userId:req.user.id,username:req.user.username,score,createdAt:Date.now()});
  db.scores=db.scores.slice(-5000); saveDb(); res.json({ok:true});
});
app.get("/api/leaderboard/:gameId",(req,res)=>{
  const rows=db.scores.filter(s=>s.gameId===req.params.gameId).sort((a,b)=>b.score-a.score).slice(0,10);
  res.json({scores:rows});
});

io.on("connection", socket=>{
  socket.on("chat:typing",()=>socket.broadcast.emit("chat:typing"));
});
app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
server.listen(PORT,()=>console.log(`FoglineBlox running at http://localhost:${PORT}`));
