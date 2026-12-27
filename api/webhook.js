import crypto from "node:crypto";
export const config={api:{bodyParser:false}};
const send=(res,s,d)=>res.status(s).json(d);
async function rawBody(req){const chunks=[];for await(const chunk of req)chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));return Buffer.concat(chunks)}
function decrypt(value){const [iv,tag,data]=String(value).split(":");const key=Buffer.from(process.env.MASTER_ENCRYPTION_KEY||"","hex");if(key.length!==32)throw new Error("Clé de chiffrement invalide");const decipher=crypto.createDecipheriv("aes-256-gcm",key,Buffer.from(iv,"hex"));decipher.setAuthTag(Buffer.from(tag,"hex"));return Buffer.concat([decipher.update(Buffer.from(data,"hex")),decipher.final()]).toString("utf8")}
async function db(path){const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw new Error("Supabase non configuré");const r=await fetch(url+"/rest/v1/"+path,{headers:{apikey:key,Authorization:"Bearer "+key}});if(!r.ok)throw new Error("DB "+r.status);return r.json()}
async function reply(numberId,to,text){const rows=await db("whatsapp_numbers?phone_number_id=eq."+encodeURIComponent(numberId)+"&select=access_token_enc&limit=1");if(!rows.length)return;const token=decrypt(rows[0].access_token_enc),version=process.env.GRAPH_API_VERSION||"v23.0";const r=await fetch("https://graph.facebook.com/"+version+"/"+numberId+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",to,type:"text",text:{body}})});if(!r.ok)throw new Error("Meta send failed "+r.status)}
function command(text){const t=(text||"").trim().toLowerCase();if(["!menu","!help","!aide"].includes(t))return "👑 EMPEREUR CRIMSON\n!menu — afficher les commandes\n!ping — vérifier le service\n!info — informations du bot";if(t==="!ping")return "🏓 Pong ! EMPEREUR CRIMSON est opérationnel.";if(t==="!info")return "EMPEREUR CRIMSON — assistant WhatsApp Business officiel. Version 1.0.";return null}
export default async function handler(req,res){
 if(req.method==="GET"){const mode=req.query["hub.mode"],token=req.query["hub.verify_token"],challenge=req.query["hub.challenge"];if(mode==="subscribe"&&token&&token===process.env.WHATSAPP_VERIFY_TOKEN)return res.status(200).send(challenge);return send(res,403,{error:"Vérification refusée"})}
 if(req.method!=="POST")return send(res,405,{error:"Méthode non autorisée"});
 const secret=process.env.META_APP_SECRET,signature=req.headers["x-hub-signature-256"];if(!secret||!signature)return send(res,401,{error:"Signature absente"});
 let raw;try{raw=await rawBody(req)}catch{return send(res,400,{error:"Corps invalide"})}
 const expected="sha256="+crypto.createHmac("sha256",secret).update(raw).digest("hex"),a=Buffer.from(signature),b=Buffer.from(expected);
 if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return send(res,401,{error:"Signature invalide"});
 let payload;try{payload=JSON.parse(raw.toString("utf8"))}catch{return send(res,400,{error:"JSON invalide"})}
 try{for(const entry of payload.entry||[])for(const change of entry.changes||[]){const value=change.value||{},numberId=value.metadata?.phone_number_id;if(!numberId)continue;for(const message of value.messages||[]){if(message.type!=="text")continue;const answer=command(message.text?.body);if(answer)await reply(numberId,message.from,answer)}}return send(res,200,{received:true})}
 catch(e){console.error("webhook processing error",e.message);return send(res,200,{received:true,processing:"partial"})}
}