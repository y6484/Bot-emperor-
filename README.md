# EMPEREUR CRIMSON — plateforme multi-utilisateurs

Console web et webhook pour **WhatsApp Business Platform (Cloud API) officielle de Meta**. Cette version ne connecte pas les comptes WhatsApp personnels et ne collecte aucun code SMS ou code d'appairage.

## Architecture
- Frontend statique responsive noir/crimson.
- Supabase Auth pour les comptes.
- PostgreSQL + RLS pour isoler les numéros par propriétaire.
- Vercel Functions : configuration publique, connexion protégée, webhook Meta.
- Jetons d'accès Meta chiffrés AES-256-GCM avant stockage.
- Commandes initiales : `!menu`, `!help`, `!ping`, `!info`.

## Déploiement
1. Importer ce dépôt GitHub dans Vercel (Node.js 22.x).
2. Créer/restaurer le projet Supabase puis exécuter `supabase/schema.sql` dans SQL Editor.
3. Définir les variables Vercel ci-dessous (Production, Preview si nécessaire).
4. Redéployer après ajout des variables.
5. Dans Meta for Developers, configurer le webhook vers `https://TON-DOMAINE/api/webhook`, abonnement au champ `messages`, et le même `WHATSAPP_VERIFY_TOKEN`.

## Variables Vercel
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (clé publishable/anon, publique côté client)
- `SUPABASE_SERVICE_ROLE_KEY` (secret serveur uniquement)
- `MASTER_ENCRYPTION_KEY` (64 caractères hexadécimaux générés aléatoirement)
- `WHATSAPP_VERIFY_TOKEN` (secret aléatoire partagé avec Meta)
- `META_APP_SECRET`
- `GRAPH_API_VERSION` (facultatif, par défaut v23.0)

**Ne jamais mettre les clés secrètes dans GitHub ou dans le navigateur.** Ne partage pas ces valeurs dans le chat.

## Connexion d'un numéro
Dans le tableau de bord, chaque propriétaire saisit le Phone Number ID, le WhatsApp Business Account ID et son jeton Meta autorisé. Le jeton est chiffré dans l'API avant enregistrement. Le webhook commun reçoit les événements Meta, identifie le numéro destinataire et répond en utilisant son jeton propre.

## État actuel / limites
Le dépôt contient le socle technique V1. Les paiements, l'onboarding Meta Embedded Signup, les commandes avancées, la facturation et la supervision complète ne sont pas activés. Les plans affichés sont des propositions sans encaissement. La disponibilité dépend de l'approbation et de la configuration du compte Meta, des modèles de messages et des limites WhatsApp applicables.

## Tests
`npm test` vérifie la syntaxe des fonctions. Tester ensuite l'inscription, l'isolation RLS et les webhooks avec un numéro de test Meta avant toute mise en production.