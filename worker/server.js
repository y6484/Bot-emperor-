import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import pino from "pino";
import makeWASocket, { DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion } from "@whiskeysockets/baileys";

const app=express();
app.use(express.json({limit:"32kb"}));
const PORT=Number(process.env.PORT||3000);
const SUPABASE_URL=process.env.SUPABASE_URL||"";
const SUPABASE_ANON_KEY=process.env.SUPABASE_ANON_KEY||"";
const SERVICE_SECRET=process.env.BAILEYS_SERVICE_SECRET||"";
const DATA_DIR=path.resolve(process.env.DATA_DIR||"./data/sessions");
const ALLOWED_ORIGIN=process.env.ALLOWED_ORIGIN||"*";
const sessions=new Map();
const logger=pino({level:process.env.LOG_LEVEL||"warn"});
app.use((req,res,next)=>{
  const origin=req.headers.origin||"";
  if(ALLOWED_ORIGIN==="*"||origin===ALLOWED_ORIGIN){res.setHeader("Access-Control-Allow-Origin",ALLOWED_ORIGIN==="*"?"*":origin);res.setHeader("Vary","Origin");}
  res.setHeader("Access-Control-Allow-Headers","Authorization,Content-Type,X-Service-Secret");
  res.setHeader("Access-Control-Allow-Methods","GET,POST,OPTIONS");
  if(req.method==="OPTIONS")return res.sendStatus(204);
  next();
});
const safeId=id=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
async function getUser(req){
  const header=req.headers.authorization||"";
  if(!header.startsWith("Bearer ")||!SUPABASE_URL||!SUPABASE_ANON_KEY)return null;
  const r=await fetch(SUPABASE_URL+"/auth/v1/user",{headers:{apikey:SUPABASE_ANON_KEY,Authorization:header}});
  if(!r.ok)return null;
  const user=await r.json();
  return user?.id&&safeId(user.id)?user:null;
}
async function auth(req,res,next){
  try{const user=await getUser(req);if(!user)return res.status(401).json({error:"Session invalide ou expirée."});req.user=user;next();}
  catch{return res.status(503).json({error:"Vérification du compte indisponible."});}
}
function getState(userId){
  let s=sessions.get(userId);
  if(!s){s={sock:null,qr:null,status:"disconnected",lastError:null,starting:false};sessions.set(userId,s);}
  return s;
}
async function startSession(userId){
  const state=getState(userId);
  if(state.starting||state.status==="connected")return state;
  state.starting=true;state.status="connecting";state.qr=null;state.lastError=null;
  const folder=path.join(DATA_DIR,userId);
  await fs.mkdir(folder,{recursive:true,mode:0o700});
  const {state:authState,saveCreds}=await useMultiFileAuthState(folder);
  const {version}=await fetchLatestBaileysVersion();
  const sock=makeWASocket({version,auth:authState,logger:logger.child({userId}),printQRInTerminal:false,browser:["EMPEREUR CRIMSON","Chrome","1.0.0"],syncFullHistory:false,markOnlineOnConnect:false});
  state.sock=sock;
  sock.ev.on("creds.update",saveCreds);
  sock.ev.on("connection.update",async update=>{
    if(update.qr){state.qr=update.qr;state.status="qr";}
    if(update.connection==="open"){state.qr=null;state.status="connected";state.lastError=null;state.starting=false;}
    if(update.connection==="close"){
      state.sock=null;state.starting=false;state.qr=null;
      const code=update.lastDisconnect?.error?.output?.statusCode;
      if(code===DisconnectReason.loggedOut){state.status="logged_out";state.lastError="Session déconnectée. Relance le QR code.";return;}
      state.status="reconnecting";
      setTimeout(()=>{if(sessions.get(userId)===state&&state.status==="reconnecting")startSession(userId).catch(e=>{state.status="error";state.lastError=e.message;});},2500);
    }
  });
  sock.ev.on("messages.upsert",async({messages,type})=>{
    if(type!=="notify")return;
    for(const m of messages){
      if(!m.message||m.key.fromMe||m.key.remoteJid==="status@broadcast"||m.key.remoteJid?.endsWith("@g.us"))continue;
      const jid=m.key.remoteJid;
      const body=m.message.conversation||m.message.extendedTextMessage?.text||"";
      const cmd=body.trim().toLowerCase();
      let answer=null;
      if(["!menu","!help","!aide"].includes(cmd))answer="👑 EMPEREUR CRIMSON\n!menu — afficher les commandes\n!ping — vérifier le bot\n!info — informations";
      else if(cmd==="!ping")answer="🏓 Pong ! EMPEREUR CRIMSON est connecté.";
      else if(cmd==="!info")answer="EMPEREUR CRIMSON · Bot WhatsApp propulsé par Baileys.";
      if(answer)await sock.sendMessage(jid,{text:answer});
    }
  });
  return state;
}
app.get("/health",(req,res)=>res.json({ok:true,service:"empereur-crimson-baileys",activeSessions:[...sessions.values()].filter(s=>s.status==="connected").length}));
app.post("/api/whatsapp/start",auth,async(req,res)=>{
  try{const s=await startSession(req.user.id);res.json({status:s.status,qr:s.qr});}
  catch(e){const s=getState(req.user.id);s.status="error";s.lastError=e.message;s.starting=false;res.status(500).json({error:"Impossible de démarrer la session WhatsApp."});}
});
app.get("/api/whatsapp/status",auth,(req,res)=>{
  const s=getState(req.user.id);
  res.setHeader("Cache-Control","no-store");
  res.json({status:s.status,qr:s.qr,lastError:s.lastError});
});
app.post("/api/whatsapp/logout",auth,async(req,res)=>{
  const s=sessions.get(req.user.id);
  if(s?.sock){try{await s.sock.logout();}catch{}}
  sessions.delete(req.user.id);
  try{await fs.rm(path.join(DATA_DIR,req.user.id),{recursive:true,force:true});}catch{}
  res.json({ok:true,status:"disconnected"});
});
app.listen(PORT,"0.0.0.0",async()=>{await fs.mkdir(DATA_DIR,{recursive:true});logger.info({port:PORT},"Baileys service ready");});
