# Cahier des charges â€” Dossier de rÃ©alisation (v2.0)

**Projet :** AS LIVRAISON â€” Application de gestion des livraisons, suivi des colis, preuve de livraison et messagerie
**Entreprise :** AS LIVRAISON SARL â€” Koumassi, Abidjan
**Date :** 3 dÃ©cembre 2026
**Statut :** Version rÃ©alisÃ©e (remplace la version initiale de cadrage)
**DÃ©pÃ´t :** `LIVRAISON-ET-MESSAGERIE` â€” dossiers `frontend/`, `backend/`, `cadrage/`

---

## 1. Contexte

AS LIVRAISON SARL (crÃ©Ã©e en 2024 Ã  Koumassi) assure l'enlÃ¨vement, l'acheminement et la livraison de colis et documents pour particuliers, e-commerÃ§ants et entreprises. L'entreprise compte 6 salariÃ©s, 6 vÃ©hicules et traite environ 20 livraisons par jour ; l'offre express lancÃ©e en 2026 a multipliÃ© le volume par quatre.

Avant le projet : commandes et tournÃ©es gÃ©rÃ©es sur papier et WhatsApp, suivi insuffisant, retards et erreurs d'adresse, litiges faute de preuve fiable, absence de notification automatique.

## 2. Objectifs

- Enregistrer chaque colis de faÃ§on uniforme avec un numÃ©ro de suivi unique.
- Remplacer la planification manuelle par une affectation claire avec charge visible par livreur.
- Suivre l'Ã©tat de chaque colis jusqu'Ã  la livraison et le rendre consultable par le client.
- Conserver une preuve de livraison fiable (signature, photo ou code + GPS).
- Fournir un tableau de bord au responsable et rÃ©duire les appels Â« oÃ¹ est mon colis ? Â» d'au moins 50 %.
- RÃ©duire d'au moins 30 % retards, Ã©checs et litiges mesurÃ©s trois mois aprÃ¨s la mise en service.

## 3. PÃ©rimÃ¨tre rÃ©alisÃ©

### Inclus

| Domaine | Fonctions livrÃ©es |
| --- | --- |
| Colis | Enregistrement, numÃ©ro de suivi `ASL-XXXX-XXXX`, calcul tarifaire, modification/annulation avant collecte, import en lot, Ã©tiquette QR |
| Affectation | Affectation manuelle, rÃ©affectation, affectation automatique par zone/charge/note (`BF-AF-06`) |
| Suivi | 6 Ã©tapes nominales + 3 statuts d'exception, historique horodatÃ©, page publique sans compte, notifications journalisÃ©es |
| Preuve | Signature tactile, photo, code de confirmation, GPS, preuve de tentative d'Ã©chec |
| Messagerie | Chat client â†” livreur, temps rÃ©el via Socket.IO, messages prÃ©dÃ©finis cÃ´tÃ© front |
| Gestion | Comptes et rÃ´les, validation des livreurs, tableau de bord, rapports CSV, grille tarifaire paramÃ©trable |
| MobilitÃ© | PWA installable, mode hors ligne cÃ´tÃ© livreur + endpoint de synchronisation idempotent |

### Exclus de la version 1

Paiement en ligne, comptabilitÃ©/facturation complÃ¨te, optimisation automatique d'itinÃ©raires, gestion d'entrepÃ´ts, carte de suivi temps rÃ©el, export PDF, envoi SMS/WhatsApp rÃ©el (simulÃ© et journalisÃ©).

## 4. Acteurs et droits

| Profil | RÃ´le technique | Droits principaux |
| --- | --- | --- |
| Client (particulier, e-commerÃ§ant, entreprise) | `CLIENT` | CrÃ©er un envoi, suivre ses colis, consulter preuves, discuter avec le livreur |
| OpÃ©rateur / dispatcher | `OPERATOR` | Enregistrer, affecting, suivre, reprogrammer, rapports |
| Livreur (salariÃ© ou indÃ©pendant) | `DRIVER` | Voir ses courses, mettre Ã  jour les statuts, enregistrer preuves/Ã©checs, messagerie, position GPS |
| Administrateur / responsable | `ADMIN` | Superviser, valider les livreurs, gÃ©rer comptes et tarifs, forcer des transitions |

æ–° Inscription d'un livreur : profil created avec statut `PENDING`, validÃ© par l'administrateur avant affectation.

## 5. Parcours d'un colis

1. L'opÃ©rateur enregistre le colis â†’ numÃ©ro de suivi unique, statut `ENREGISTRE`, tarif calculÃ©.
2. Affectation manuelle ou automatique â†’ `AFFECTE`, notification au livreur.
3. Le livreur collecte â†’ `COLLECTE`, puis `EN_TRANSIT`, `EN_COURS_LIVRAISON`.
4. Le client suit avec son numÃ©ro de suivi (page publique, donnÃ©es masquÃ©es).
5. Livraison : signature, photo ou code + GPS â†’ `LIVRE`, notification au destinataire.
6. Ã‰chec : motif (absent, adresse introuvable, refus, injoignable, autre) â†’ `DESTINATAIRE_INJOIGNABLE` ou `ECHEC_LIVRAISON`, puis reprogrammation ou `RETOURNE`.

Transitions validÃ©es cÃ´tÃ© serveur ; seul l'administrateur peut forcer une transition inhabituelle.

## 6. Architecture

### Front-end (`frontend/`)

React 18 + TypeScript + Vite 6 + TailwindCSS 3 + TanStack Router + Lucide + qrcode.react. PWA (manifest + service worker en production). Pages : `/`, `/client`, `/suivi/$code`, `/dispatch`, `/livreur`, `/connexion`. DonnÃ©es de dÃ©monstration dans `localStorage` (`src/lib/store.tsx`, `src/lib/seed.ts`). Graphiques SVG maison, mode sombre persistant.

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
| Offline | `POST /sync` (opÃ©rations idempotentes STATUS / PROOF / ATTEMPT) |
| Fichiers | `POST /uploads` (images â‰¤ 10 Mo) |
| SantÃ© | `GET /health` |

Tarif : `base(zone) + max(1, ceil(poids)) Ã— perKg(zone) + surcharge(si EXPRESS)` en FCFA.

## 7. ModÃ¨le de donnÃ©es

`User`, `Parcel`, `StatusEvent`, `ProofOfDelivery`, `AttemptProof`, `ChatMessage`, `NotificationLog`, `PricingRule`. Chaque changement de statut est horodatÃ© et attribuÃ© Ã  son auteur. Les donnÃ©es personnelles sont masquÃ©es sur le suivi public.

## 8. SÃ©curitÃ© et non-fonctionnel

- Mots de passe bcrypt (10 rounds), JWT signÃ©, expiration configurable.
- ContrÃ´le d'accÃ¨s par rÃ´le et par appartenance au colis ; compte suspendu bloquÃ©.
- Helmet, CORS configurable, limitation de dÃ©bit (300 req/min ; 30 connexions/15 min).
- Validation Zod de toutes les entrÃ©es ; erreurs JSON structurÃ©es.
- Interface en franÃ§ais, mobile-first, Ã©crans livreur Ã  gros boutons, service worker pour reprise hors ligne.
- Sauvegardes : fichier SQLite ou base PostgreSQL ; dÃ©ploiement Docker fourni.

## 9. DonnÃ©es de dÃ©monstration

Seed : 11 comptes, 14 colis, 60 Ã©vÃ©nements de statut, 2 conversations, 7 notifications, 3 rÃ¨gles tarifaires.
Mot de passe : `123`. Comptes : `admin`, `dispatch`, `abidjanchic`, `mariam`, `ivoireconseil`, `koffi`, `aminata`, `moussa`, `sekou`, `nadia`, `ibrahim` (en attente de validation).

## 10. Installation

```bash
# Front-end
cd frontend && npm install && npm run dev      # http://localhost:5173

# Backend
cd backend && npm install && npx prisma generate && npx prisma db push && npm run seed && npm run dev
# http://localhost:4000/api/health
```

Docker : `docker compose up --build` Ã  la racine du dÃ©pÃ´t.

## 11. Recette

ScÃ©nario de validation : se connecter comme opÃ©rateur â†’ enregistrer un colis â†’ l'affecter â†’ suivre les statuts jusqu'Ã  la livraison â†’ consulter la preuve â†’ gÃ©rer un destinataire injoignable. TestÃ© sur l'API : connexion, crÃ©ation, affectation, transitions, preuve CODE, messagerie, synchronisation, tarification, export CSV et upload d'image.

## 12. Limites et Ã©volutions

- Le front-end n'est pas encore cÃ¢blÃ© sur l'API (fonctionne en mode dÃ©monstration).
- SMS/WhatsApp simulÃ©s : brancher un fournisseur rÃ©el dans `notificationService.ts`.
- Carte de suivi GPS et export PDF Ã  venir.
- Migration PostgreSQL recommandÃ©e pour la production (changer `provider` dans `prisma/schema.prisma`).

---

*Ce document remplace le cahier des charges initial conservÃ© dans l'historique Git du dÃ©pÃ´t.*

