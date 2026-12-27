# Service Baileys EMPEREUR CRIMSON

Ce service doit tourner sur un hébergement Node.js permanent avec disque persistant. Ne pas le déployer comme fonction serverless.

## Installation sur Solare (panel Node.js)

1. Ouvrir le serveur `crimson-harbor` dans le panel Solare.
2. Vérifier que le serveur est démarré et choisir Node.js 22 si le panel propose une version.
3. Récupérer/cloner le dépôt GitHub `https://github.com/y6484/Bot-emperor-` dans le dossier de travail du serveur. Le point de départ doit être la racine du dépôt (là où se trouve `package.json`).
4. Commande d'installation : `npm install`.
5. Commande de démarrage : `npm run start:worker`.
6. Créer un stockage/dossier persistant pour les données, puis définir `DATA_DIR` vers ce dossier. Ne pas placer les sessions dans un dossier temporaire.
7. Définir les variables d'environnement ci-dessous dans le panel.
8. Démarrer le serveur et vérifier `/health`.

Si Solare fournit automatiquement une variable `PORT`, la laisser telle quelle. Sinon, utiliser le port TCP attribué au serveur dans l'onglet Réseau. L'adresse affichée par le panel est `204.168.225.25:26414`, mais vérifier dans Réseau que le port 26414 est bien celui attribué à l'application HTTP.

## Variables

- `PORT` : port TCP attribué par Solare (variable fournie automatiquement si disponible).
- `SUPABASE_URL` : URL du projet Supabase.
- `SUPABASE_ANON_KEY` : clé publishable/anon Supabase.
- `DATA_DIR` : dossier persistant des sessions (ex. `/home/container/data/sessions`, selon les chemins autorisés par Solare).
- `ALLOWED_ORIGIN` : `https://empereur-crimson-bot.vercel.app`.
- `LOG_LEVEL` : `warn`.\n- `MAX_SESSIONS` : capacité simultanée (défaut 100, à ajuster selon les ressources).\n- `START_COOLDOWN_MS` : délai anti-relance (défaut 30000 ms).

Ne pas publier les valeurs des variables ni les fichiers de session. Ne jamais envoyer un QR code WhatsApp dans un chat.

## URL publique et Vercel

L'adresse IP:port affichée dans le panel n'est pas automatiquement une URL HTTPS. Avant de renseigner `BAILEYS_SERVICE_URL` dans Vercel, vérifier que Solare fournit une URL HTTP(S) publique pour l'application, idéalement HTTPS. Une page Vercel en HTTPS ne doit pas appeler un service HTTP non sécurisé depuis le navigateur (contenu mixte). Si Solare ne fournit qu'une adresse IP:port, demander au support Solare comment activer un domaine et HTTPS ou un proxy TLS.

Une fois l'URL HTTPS confirmée, l'ajouter dans Vercel comme `BAILEYS_SERVICE_URL` (sans slash final), puis redéployer le tableau de bord.

## Lancement manuel

```bash
npm install
npm run start:worker
```

Ou utiliser le Dockerfile et monter un volume persistant sur `/data`.

## Routes

- `GET /health`
- `POST /api/whatsapp/start` (Bearer Supabase access token)
- `GET /api/whatsapp/status`
- `POST /api/whatsapp/logout`

Chaque utilisateur est identifié par Supabase Auth. Ses fichiers d'authentification Baileys sont stockés dans un dossier isolé portant son UUID. Le disque doit être persistant et les sauvegardes doivent rester privées.

## Limites de cette V1

Les commandes `!menu`, `!ping` et `!info` sont activées dans les conversations individuelles. Les groupes sont ignorés. Pas d'envoi en masse ni d'automatisation non sollicitée. Baileys est non officiel et peut entraîner des restrictions de compte selon les règles de WhatsApp.

Avant d'ouvrir le service au public, renforcer et tester la sécurité, les limites d'utilisation, la restauration des sessions et la persistance du stockage. Cette version est un prototype, pas encore une plateforme publique de production.
