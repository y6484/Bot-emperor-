export default function handler(req,res){
 if(req.method!=="GET")return res.status(405).json({ok:false,error:"Method not allowed"});
 const required=["SUPABASE_URL","SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY","MASTER_ENCRYPTION_KEY","WHATSAPP_VERIFY_TOKEN","META_APP_SECRET"];
 const missing=required.filter(k=>!process.env[k]);
 res.setHeader("Cache-Control","no-store");
 return res.status(200).json({service:"EMPEREUR CRIMSON",version:"1.0.0",status:missing.length?"needs_configuration":"configured",missing});
}