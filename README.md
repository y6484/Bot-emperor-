# EMPEREUR CRIMSON — Baileys multi-utilisateur

Plateforme publique avec tableau de bord web et service Node.js permanent utilisant **Baileys** pour connecter les comptes WhatsApp via QR code.

## Architecture
- Frontend statique français, thème noir/crimson, hébergé sur Vercel.
- Supabase Auth pour les comptes utilisateurs.
- Service Node.js permanent dans `worker/server.js` pour maintenir les connexions WhatsApp.
- Une session Baileys isolée par UUID utilisateur, stockée dans un dossier persistant.
- QR code affiché dans le tableau de bord et état de connexion actualisé automatiquement.
- Commandes initiales en conversation individuelle : `!menu`, `!help`, `!aide`, `!ping`, `!info`.

## Déploiement du tableau de bord (Vercel)
Variables Vercel :
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `BAILEYS_SERVICE_URL` : URL publique du service Node.js permanent, sans slash final.

Puis redéployer le projet.

## Déploiement du service Baileys
Le service ne doit **pas** être déployé comme fonction serverless. Utiliser un hébergeur Node.js permanent ou Docker avec disque persistant.

Le dépôt contient un `Dockerfile` à la racine. Construire depuis la racine du dépôt et monter un volume persistant sur `/data`.

Variables du service :
- `PORT` : port fourni par l'hébergeur (souvent automatique).
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `DATA_DIR=/data/sessions`
- `ALLOWED_ORIGIN=https://empereur-crimson-bot.vercel.app`

Le service vérifie chaque jeton Supabase auprès de Supabase Auth. Les sessions sont rangées par UUID utilisateur et ne sont jamais renvoyées au navigateur. Garder le volume privé et sauvegardé.

## Routes du service
- `GET /health`
- `POST /api/whatsapp/start` (Bearer Supabase access token)
- `GET /api/whatsapp/status`
- `POST /api/whatsapp/logout`

## Sécurité et limites
Baileys est une bibliothèque non officielle qui utilise le protocole WhatsApp Web. WhatsApp peut déconnecter ou restreindre les comptes. Utiliser uniquement son propre compte, ne jamais partager son QR code et respecter les conditions applicables. Pas d'envoi en masse ni de messages non sollicités. Les groupes sont ignorés dans cette V1.

Les paiements, quotas facturés, rôles administrateur avancés et monitoring complet ne sont pas encore activés.

## Tests
`npm test` vérifie la syntaxe des points d'entrée. Tester d'abord avec un compte secondaire et vérifier la persistance du volume avant l'ouverture publique.
