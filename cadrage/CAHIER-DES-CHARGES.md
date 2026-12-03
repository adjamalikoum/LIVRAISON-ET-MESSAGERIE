# Cahier des charges — Dossier de réalisation (v2.0)

**Projet :** AS LIVRAISON — Application de gestion des livraisons, suivi des colis, preuve de livraison et messagerie
**Entreprise :** AS LIVRAISON SARL — Koumassi, Abidjan
**Date :** 3 décembre 2026
**Statut :** Version réalisée (remplace la version initiale de cadrage)
**Dépôt :** `LIVRAISON-ET-MESSAGERIE` — dossiers `frontend/`, `backend/`, `cadrage/`

---

## 1. Contexte

AS LIVRAISON SARL (créée en 2024 à Koumassi) assure l'enlèvement, l'acheminement et la livraison de colis et documents pour particuliers, e-commerçants et entreprises. L'entreprise compte 6 salariés, 6 véhicules et traite environ 20 livraisons par jour ; l'offre express lancée en 2026 a multiplié le volume par quatre.

Avant le projet : commandes et tournées gérées sur papier et WhatsApp, suivi insuffisant, retards et erreurs d'adresse, litiges faute de preuve fiable, absence de notification automatique.

## 2. Objectifs

- Enregistrer chaque colis de façon uniforme avec un numéro de suivi unique.
- Remplacer la planification manuelle par une affectation claire avec charge visible par livreur.
- Suivre l'état de chaque colis jusqu'à la livraison et le rendre consultable par le client.
- Conserver une preuve de livraison fiable (signature, photo ou code + GPS).
- Fournir un tableau de bord au responsable et réduire les appels « où est mon colis ? » d'au moins 50 %.
- Réduire d'au moins 30 % retards, échecs et litiges mesurés trois mois après la mise en service.

## 3. Périmètre réalisé

### Inclus

| Domaine | Fonctions livrées |
| --- | --- |
| Colis | Enregistrement, numéro de suivi `ASL-XXXX-XXXX`, calcul tarifaire, modification/annulation avant collecte, import en lot, étiquette QR |
| Affectation | Affectation manuelle, réaffectation, affectation automatique par zone/charge/note (`BF-AF-06`) |
| Suivi | 6 étapes nominales + 3 statuts d'exception, historique horodaté, page publique sans compte, notifications journalisées |
| Preuve | Signature tactile, photo, code de confirmation, GPS, preuve de tentative d'échec |
| Messagerie | Chat client ↔ livreur, temps réel via Socket.IO, messages prédéfinis côté front |
| Gestion | Comptes et rôles, validation des livreurs, tableau de bord, rapports CSV, grille tarifaire paramétrable |
| Mobilité | PWA installable, mode hors ligne côté livreur + endpoint de synchronisation idempotent |

### Exclus de la version 1

Paiement en ligne, comptabilité/facturation complète, optimisation automatique d'itinéraires, gestion d'entrepôts, carte de suivi temps réel, export PDF, envoi SMS/WhatsApp réel (simulé et journalisé).

## 4. Acteurs et droits

| Profil | Rôle technique | Droits principaux |
| --- | --- | --- |
| Client (particulier, e-commerçant, entreprise) | `CLIENT` | Créer un envoi, suivre ses colis, consulter preuves, discuter avec le livreur |
| Opérateur / dispatcher | `OPERATOR` | Enregistrer, affecting, suivre, reprogrammer, rapports |
| Livreur (salarié ou indépendant) | `DRIVER` | Voir ses courses, mettre à jour les statuts, enregistrer preuves/échecs, messagerie, position GPS |
| Administrateur / responsable | `ADMIN` | Superviser, valider les livreurs, gérer comptes et tarifs, forcer des transitions |

Inscription d'un livreur : profil created avec statut `PENDING`, validé par l'administrateur avant affectation.

## 5. Parcours d'un colis

1. L'opérateur enregistre le colis → numéro de suivi unique, statut `ENREGISTRE`, tarif calculé.
2. Affectation manuelle ou automatique → `AFFECTE`, notification au livreur.
3. Le livreur collecte → `COLLECTE`, puis `EN_TRANSIT`, `EN_COURS_LIVRAISON`.
4. Le client suit avec son numéro de suivi (page publique, données masquées).
5. Livraison : signature, photo ou code + GPS → `LIVRE`, notification au destinataire.
6. Échec : motif (absent, adresse introuvable, refus, injoignable, autre) → `DESTINATAIRE_INJOIGNABLE` ou `ECHEC_LIVRAISON`, puis reprogrammation ou `RETOURNE`.

Transitions validées côté serveur ; seul l'administrateur peut forcer une transition inhabituelle.

## 6. Architecture

### Front-end (`frontend/`)

React 18 + TypeScript + Vite 6 + TailwindCSS 3 + TanStack Router + Lucide + qrcode.react. PWA (manifest + service worker en production). Pages : `/`, `/client`, `/suivi/$code`, `/dispatch`, `/livreur`, `/connexion`. Données de démonstration dans `localStorage` (`src/lib/store.tsx`, `src/lib/seed.ts`). Graphiques SVG maison, mode sombre persistant.

### Backend (`backend/`)

Node.js + Express 4 + TypeScript + Prisma 6 + SQLite (migration PostgreSQL possible) + Socket.IO + Zod + JWT + bcryptjs + Helmet. Couches : `routes`, `middleware`, `services`, `serializers`, `realtime`, `db`, `domain`. Documentation API : `backend/docs/API.md`.

### Principales routes API

| Groupe | Routes |
| --- | --- |
| Auth | `POST /auth/login`, `/auth/register/client`, `/auth/register/driver`, `GET /auth/me`, `PATCH /auth/me`, `POST /auth/password` |
| Utilisateurs | `GET/PATCH /users`, `POST /users/:id/validate-driver`, `/suspend`, `/activate`, `GET /drivers` |
| Colis | `POST /parcels`, `/parcels/bulk`, `GET /parcels`, `GET/PATCH/DELETE /parcels/:id`, assign/reassign/auto-assign, status, reschedule, return, history, label, proof, attempt |
| Suivi public | `GET /tracking/:code` |
| Tarifs | `GET /pricing`, `GET /pricing/quote`, `PUT /pricing/:zone` |
| Chat | `GET/POST /parcels/:id/messages`, `POST /parcels/:id/messages/read`, WebSocket `message:new` |
| Notifications | `GET /notifications`, `POST /notifications/send` |
| Rapports | `GET /dashboard/summary`, `/drivers`, `/series`, `/zones`, `/reports/parcels.csv`, `/reports/drivers.csv` |
| Offline | `POST /sync` (opérations idempotentes STATUS / PROOF / ATTEMPT) |
| Fichiers | `POST /uploads` (images ≤ 10 Mo) |
| Santé | `GET /health` |

Tarif : `base(zone) + max(1, ceil(poids)) × perKg(zone) + surcharge(si EXPRESS)` en FCFA.

## 7. Modèle de données

`User`, `Parcel`, `StatusEvent`, `ProofOfDelivery`, `AttemptProof`, `ChatMessage`, `NotificationLog`, `PricingRule`. Chaque changement de statut est horodaté et attribué à son auteur. Les données personnelles sont masquées sur le suivi public.

## 8. Sécurité et non-fonctionnel

- Mots de passe bcrypt (10 rounds), JWT signé, expiration configurable.
- Contrôle d'accès par rôle et par appartenance au colis ; compte suspendu bloqué.
- Helmet, CORS configurable, limitation de débit (300 req/min ; 30 connexions/15 min).
- Validation Zod de toutes les entrées ; erreurs JSON structurées.
- Interface en français, mobile-first, écrans livreur à gros boutons, service worker pour reprise hors ligne.
- Sauvegardes : fichier SQLite ou base PostgreSQL ; déploiement Docker fourni.

## 9. Données de démonstration

Seed : 11 comptes, 14 colis, 60 événements de statut, 2 conversations, 7 notifications, 3 règles tarifaires.
Mot de passe : `123`. Comptes : `admin`, `dispatch`, `abidjanchic`, `mariam`, `ivoireconseil`, `koffi`, `aminata`, `moussa`, `sekou`, `nadia`, `ibrahim` (en attente de validation).

## 10. Installation

```bash
# Front-end
cd frontend && npm install && npm run dev      # http://localhost:5173

# Backend
cd backend && npm install && npx prisma generate && npx prisma db push && npm run seed && npm run dev
# http://localhost:4000/api/health
```

Docker : `docker compose up --build` à la racine du dépôt.

## 11. Recette

Scénario de validation : se connecter comme opérateur → enregistrer un colis → l'affecter → suivre les statuts jusqu'à la livraison → consulter la preuve → gérer un destinataire injoignable. Testé sur l'API : connexion, création, affectation, transitions, preuve CODE, messagerie, synchronisation, tarification, export CSV et upload d'image.

## 12. Limites et évolutions

- Le front-end n'est pas encore câblé sur l'API (fonctionne en mode démonstration).
- SMS/WhatsApp simulés : brancher un fournisseur réel dans `notificationService.ts`.
- Carte de suivi GPS et export PDF à venir.
- Migration PostgreSQL recommandée pour la production (changer `provider` dans `prisma/schema.prisma`).

---

*Ce document remplace le cahier des charges initial conservé dans l'historique Git du dépôt.*

