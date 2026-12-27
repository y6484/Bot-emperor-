import crypto from "node:crypto";
const json=(res,status,data)=>res.status(status).json(data);
function encrypt(value){const key=Buffer.from(process.env.MASTER_ENCRYPTION_KEY||"","hex");if(key.length!==32)throw new Error("MASTER_ENCRYPTION_KEY doit contenir 32 octets hexadécimaux");const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv("aes-256-gcm",key,iv);const encrypted=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);return [iv.toString("hex"),cipher.getAuthTag().toString("hex"),encrypted.toString("hex")].join(":")}
export default async function handler(req,res){
 if(req.method!=="POST")return json(res,405,{error:"Méthode non autorisée"});
 const auth=req.headers.authorization||"";if(!auth.startsWith("Bearer "))return json(res,401,{error:"Connexion requise"});
 const {SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY}=process.env;
 if(!SUPABASE_URL||!SUPABASE_ANON_KEY||!SUPABASE_SERVICE_ROLE_KEY)return json(res,503,{error:"Configuration Supabase incomplète"});
 try{
  const userRes=await fetch(SUPABASE_URL+"/auth/v1/user",{headers:{apikey:SUPABASE_ANON_KEY,Authorization:auth}});
  if(!userRes.ok)return json(res,401,{error:"Session invalide"});
  const user=await userRes.json(),body=req.body||{};
  const phone=String(body.phone_number_id||"").trim(),waba=String(body.waba_id||"").trim(),token=String(body.access_token||"").trim();
  if(!/^\d{5,30}$/.test(phone)||!token||token.length>5000)return json(res,400,{error:"Identifiants Meta invalides"});
  const version=process.env.GRAPH_API_VERSION||"v23.0";
  const meta=await fetch("https://graph.facebook.com/"+version+"/"+phone+"?fields=id&access_token="+encodeURIComponent(token));
  const metaData=await meta.json();if(!meta.ok||metaData.id!==phone)return json(res,400,{error:"Meta n'a pas validé ce Phone Number ID et ce jeton."});
  const headers={apikey:SUPABASE_SERVICE_ROLE_KEY,Authorization:"Bearer "+SUPABASE_SERVICE_ROLE_KEY,"Content-Type":"application/json",Prefer:"return=representation"};
  const existingRes=await fetch(SUPABASE_URL+"/rest/v1/whatsapp_numbers?phone_number_id=eq."+encodeURIComponent(phone)+"&select=owner_id",{headers});
  if(!existingRes.ok)return json(res,503,{error:"Impossible de vérifier le numéro existant"});
  const existing=await existingRes.json();if(existing.length&&existing[0].owner_id!==user.id)return json(res,409,{error:"Ce numéro est déjà associé à un autre espace."});
  const row={owner_id:user.id,phone_number_id:phone,waba_id:waba||null,access_token_enc:encrypt(token),status:"pending"};
  const save=existing.length
   ? await fetch(SUPABASE_URL+"/rest/v1/whatsapp_numbers?phone_number_id=eq."+encodeURIComponent(phone),{method:"PATCH",headers,body:JSON.stringify(row)})
   : await fetch(SUPABASE_URL+"/rest/v1/whatsapp_numbers",{method:"POST",headers,body:JSON.stringify(row)});
  if(!save.ok)return json(res,400,{error:"Enregistrement refusé : "+(await save.text()).slice(0,200)});
  return json(res,200,{ok:true});
 }catch(e){return json(res,500,{error:e.message||"Erreur serveur"})}
}