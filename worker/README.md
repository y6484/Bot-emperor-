# Service Baileys EMPEREUR CRIMSON

Ce service doit tourner sur un hébergement Node.js permanent avec disque persistant. Ne pas le déployer comme fonction serverless.

## Variables
- PORT : port fourni par l'hébergeur
- SUPABASE_URL : URL du projet Supabase
- SUPABASE_ANON_KEY : clé publishable Supabase
- DATA_DIR : dossier persistant des sessions (ex. /data/sessions)
- ALLOWED_ORIGIN : domaine Vercel du tableau de bord

## Lancement
```bash
npm install
npm run start:worker
```

Ou utiliser le Dockerfile et monter un volume persistant sur /data.

## Routes
- GET /health
- POST /api/whatsapp/start (Bearer Supabase access token)
- GET /api/whatsapp/status
- POST /api/whatsapp/logout

Chaque utilisateur est identifié par Supabase Auth. Ses fichiers d'authentification Baileys sont stockés dans un dossier isolé portant son UUID. Le disque doit être persistant et les sauvegardes doivent rester privées.

## Limites de cette V1
Les commandes !menu, !ping et !info sont activées dans les conversations individuelles. Les groupes sont ignorés. Pas d'envoi en masse ni d'automatisation non sollicitée. Baileys est non officiel et peut entraîner des restrictions de compte selon les règles de WhatsApp.
