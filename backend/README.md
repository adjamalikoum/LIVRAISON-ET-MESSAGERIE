# AS LIVRAISON — Backend

API REST + WebSocket (Socket.IO) pour la gestion des livraisons, le suivi, la preuve de livraison et la messagerie. TypeScript, Express, Prisma, SQLite (switchable vers PostgreSQL).

## Démarrage rapide

```bash
cd backend
npm install
cp .env.example .env        # ajuster JWT_SECRET en production
npx prisma generate
npx prisma db push          # ou : npx prisma migrate dev --name init
npm run seed                # 11 comptes, 14 colis, grille tarifaire
npm run dev                 # http://localhost:4000
```

Build / production :

```bash
npm run build
npm start
```

Vérification : `GET http://localhost:4000/api/health`. Documentation complète : `docs/API.md`.

## Comptes de démonstration (mot de passe `123`)

`admin`, `dispatch`, `abidjanchic`, `mariam`, `ivoireconseil`, `koffi`, `aminata`, `moussa`, `sekou`, `nadia`, `ibrahim` (en attente de validation).

## Scripts

| Script | Rôle |
| --- | --- |
| `npm run dev` | Serveur TS avec rechargement (`tsx watch`) |
| `npm run build` | Compilation TypeScript vers `dist/` |
| `npm start` | Serveur compilé |
| `npm run typecheck` | Vérification des types |
| `npm run seed` | Remplir la base de données de démonstration |
| `npm run db:reset` | Réinitialiser la base puis seeder |
| `npx prisma studio` | Explorer la base |

## Structure

```
prisma/schema.prisma      Modèles (User, Parcel, StatusEvent, Proof, Attempt, Message, Notification, Pricing)
prisma/seed.ts            Données de démonstration
src/config/env.ts         Configuration validée (Zod)
src/db/prisma.ts          Client Prisma (singleton)
src/domain/constants.ts   Statuts, rôles, transitions autorisées
src/middleware/           Authentification JWT, gestion des erreurs
src/services/             Logique métier (colis, notifications, analytics)
src/serializers/          Sorties API + masquage des données publiques
src/routes/               Routes REST
src/realtime/io.ts        Socket.IO
```

## Sécurité

- Mots de passe hachés (bcrypt, 10 rounds), JWT signé (`JWT_SECRET`).
- Contrôle d'accès par rôle et par appartenance au colis.
- Helmet, CORS configurable, limitation de débit (300 req/min, 30 connexions/15 min).
- Validation systématique des entrées (Zod).
- Données personnelles masquées sur la page de suivi publique.

## Intégration front-end

Le front-end (`../frontend`) utilise actuellement `localStorage`. Pour le brancher :
1. Remplacer les appels du store par un client HTTP pointant vers `/api` (base `http://localhost:4000`).
2. Utiliser le champ `token` renvoyé par `/auth/login` dans l'en-tête `Authorization`.
3. Conserver les champs `sender`/`recipient` imbriqués (déjà au format du front-end).
4. Remplacer l'écoute locale de la messagerie par les événements Socket.IO `message:new` / `parcel:status`.

## Limites / évolutions

- SMS et WhatsApp sont simulés (journalisation) : brancher un fournisseur réel dans `notificationService.ts`.
- La synchronisation hors ligne est idempotente mais sans conflits complexes (dernière opération gagnante).
- SQLite par défaut ; pour PostgreSQL, changer `provider` dans `schema.prisma`, la `DATABASE_URL`, puis générer une migration.
- Pas encore de map de suivi GPS temps réel ni d'export PDF (CSV disponible).
