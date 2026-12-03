# AS LIVRAISON — Monorepo

Plateforme de gestion des livraisons, de suivi des colis, de preuve de livraison et de messagerie pour AS LIVRAISON SARL (Koumassi, Abidjan).

## Structure

- `frontend/` — Application web PWA (React, TypeScript, Vite, Tailwind, TanStack Router). Démo front-only (`localStorage`).
- `backend/` — API REST + temps réel (Node.js, Express, TypeScript, Prisma/SQLite, Socket.IO).
- `cadrage/` — Cahier des charges (réalisé) et documents de cadrage.
- `docs/` — Présentation PowerPoint du backend et section d'intégration front ↔ back.

## Lancer le front-end

```bash
cd frontend
npm install
npm run dev
```

## Lancer le backend

```bash
cd backend
npm install
npx prisma generate
npx prisma db push
npm run seed
npm run dev
```

API : `http://localhost:4000/api/health` — documentation : `backend/docs/API.md`.

## Comptes de démonstration (backend / seed)

Mot de passe : `123`. Comptes : `admin`, `dispatch`, `abidjanchic`, `mariam`, `ivoireconseil`, `koffi`, `aminata`, `moussa`, `sekou`, `nadia`, `ibrahim` (en attente).

## État du projet

- Front-end : fonctionnel en mode démonstration (données `localStorage`).
- Backend : complet et testé (auth JWT, rôles, colis, statuts, preuves, suivi public, chat, notifications simulées, rapports CSV, sync offline, uploads).
- Intégration front ↔ API : à câbler (voir `backend/README.md`).

## Section intégration Front-end + Backend

Le document unique qui réunit les deux composants est **`docs/INTEGRATION.md`** : lancement simultané, variables d'environnement, client HTTP, mapping des champs, Socket.IO, flux complets et checklist de brancage.

La présentation technique du backend est disponible ici : **`docs/Presentation-Backend-AS-Livraison.pptx`** (17 diapositives : architecture, modèle de données, API, cycle de vie, sécurité, recette, intégration).
