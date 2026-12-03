# Section intégration — Front-end + Backend

Cette section réunit le **front-end PWA** (`frontend/`) et l'**API backend** (`backend/`) dans un seul document. Elle explique comment les lancer ensemble, comment brancher l'un sur l'autre et quels champs convertir.

> État actuel : le front fonctionne en **mode démonstration** (`localStorage`) ; l'API est complète et testée. Les mappings ci-dessous décrivent le branchement de production.

## 1. Vue d'ensemble

```text
 Navigateur (frontend/ :5173)
        │  HTTP JSON /api/...        │  WebSocket /socket.io
        ▼                            ▼
 API Express (backend/ :4000) ── Socket.IO (rooms user / staff / parcel)
        │  Prisma
        ▼
 SQLite dev.db  ── fichiers uploads/ ── NotificationLog (SMS/WhatsApp simulés)
```

| Composant | Dossier | Port | Rôle |
|---|---|---|---|
| PWA React | `frontend/` | `5173` | Interfaces client, dispatch, livreur, suivi public |
| API REST | `backend/` | `4000` | Source de vérité, règles métier, sécurité |
| Base | `backend/prisma/dev.db` | — | Données + historique + preuves |
| Temps réel | `backend/src/realtime/io.ts` | `4000` | Chat et changements de statut |

## 2. Lancer les deux ensembles

### Option A — deux terminaux (développement)

Terminal 1 — API :

```bash
cd backend
npm install
cp .env.example .env
npx prisma generate
npx prisma db push
npm run seed
npm run dev
# http://localhost:4000/api/health
```

Terminal 2 — PWA :

```bash
cd frontend
npm install
npm run dev
# http://localhost:5173
```

### Option B — Docker (racine du dépôt)

```bash
docker compose up --build
```

Le fichier `docker-compose.yml` démarre l'API (Prisma + seed inclus) et sert le frontend. Vérifier le healthcheck sur `http://localhost:4000/api/health`.

## 3. Variables d'environnement

`backend/.env` (ne jamais committer — déjà dans `.gitignore`) :

```env
DATABASE_URL="file:./dev.db"
PORT=4000
JWT_SECRET="remplacer-par-une-cle-longue-en-production"
CORS_ORIGIN="http://localhost:5173"
UPLOAD_DIR="./uploads"
```

`frontend/.env` (à créer) :

```env
VITE_API_URL=http://localhost:4000/api
VITE_WS_URL=http://localhost:4000
VITE_DEMO_MODE=false
```

`frontend/src/lib/env.ts` expose déjà `DEMO_MODE` : en production il faut le forcer à `false` pour que le store n'utilise plus les données de démonstration.

## 4. Client HTTP minimal

Créer `frontend/src/lib/api.ts` :

```ts
const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("asl_token");
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}
```

Connexion :

```ts
type LoginResponse = { token: string; user: Record<string, unknown> };
const { token, user } = await api<LoginResponse>("/auth/login", {
  method: "POST",
  body: JSON.stringify({ username, password }),
});
localStorage.setItem("asl_token", token);
```

Comptes de démonstration du backend : `admin`, `dispatch`, `abidjanchic`, `mariam`, `ivoireconseil`, `koffi`, `aminata`, `moussa`, `sekou`, `nadia`, `ibrahim` — mot de passe `123`.

## 5. Mapping des données

### Colis — `frontend/src/lib/types.ts` ↔ `backend/src/serializers/index.ts`

| Front (`Parcel`) | Backend (API JSON) | Transformation |
|---|---|---|
| `history` | `statusHistory` | renommer à la réception |
| `proofOfDelivery` | `proofs[0]` | premier élément du tableau |
| `attemptProofs` | `attempts` | renommer |
| `assignedDriverName` | `assignedDriverName` | déjà fourni par le backend |
| `expectedEta` | `expectedEta` | chaîne ISO |
| `priceFcfa`, `zone`, `speed`, `status` | identiques | aucun changement |
| `sender`, `recipient` | `sender`, `recipient` | déjà regroupés par le serializer |

```ts
export function fromApiParcel(raw: any): Parcel {
  return {
    ...raw,
    history: raw.statusHistory ?? [],
    proofOfDelivery: raw.proofs?.[0],
    attemptProofs: raw.attempts ?? [],
  };
}
```

### Messages — `ChatMessage.text` ↔ `ChatMessage.body`

| Front | Backend | Sens |
|---|---|---|
| `text` | `body` | front → API : `body: msg.text` ; API → front : `text: msg.body` |
| `deliveryState` | — | local au front (`PENDING_OFFLINE`, `SENT`, `DELIVERED`, `READ`) |
| `photoDataUrl` | `photoUrl` / `photoDataUrl` | uploader d'abord via `POST /uploads` |

### Sync hors ligne — `SyncQueueItem.actionType`

| Front (`STATUS_UPDATE`…) | Backend (`POST /api/sync`) |
|---|---|
| `STATUS_UPDATE` | `type: "STATUS"` |
| `DELIVERY_PROOF` | `type: "PROOF"` |
| `ATTEMPT_PROOF` | `type: "ATTEMPT"` |
| `CHAT_MESSAGE` | `POST /chat/:parcelId/messages` (pas dans `/sync`) |

Le champ `parcelId` doit être l'**id interne** du colis (CUID), pas seulement le `trackingCode` ; le code de suivi sert à résoudre l'id via `GET /tracking/:code` ou `GET /parcels?search=`.

### Utilisateurs — `UserAccount`

| Front | Backend | Remarque |
|---|---|---|
| `password` | `passwordHash` | le mot de passe en clair n'est jamais renvoyé |
| `contractType` | `driverContractType` | renommer |
| `vehicleInfo` | `vehicleType` + `vehiclePlate` | scinder à l'affichage |
| `zonePreference` | `zone` | renommer |
| `defaultAddress` / `defaultCommune` | — | non stockés ; repris de `sender` à la création du colis |
| `commissionPerDeliveryFcfa` | — | non implémenté dans le backend |

## 6. Remplacer le store de démonstration

`frontend/src/lib/store.tsx` contient aujourd'hui l'état global basé sur `localStorage`. Le branchement se fait en trois étapes :

1. **Hydratation** : après `login`, appeler `GET /auth/me`, `GET /parcels`, `GET /pricing`, puis mapper avec `fromApiParcel`.
2. **Actions** : remplacer les mutations locales par les routes correspondantes.

| Action front | Route API |
|---|---|
| Créer un colis | `POST /parcels` |
| Modifier un colis | `PATCH /parcels/:id` |
| Annuler un colis (admin/operator) | `DELETE /parcels/:id` |
| Réaffecter un livreur | `POST /parcels/:id/reassign` |
| Affecter un livreur | `POST /parcels/:id/assign` |
| Affectation automatique | `POST /parcels/:id/auto-assign` |
| Changement de statut | `POST /parcels/:id/status` |
| Preuve de livraison | `POST /parcels/:id/proof` |
| Échec / reprogrammation | `POST /parcels/:id/attempt`, `/reschedule`, `/return` |
| Étiquette QR | `GET /parcels/:id/label` |
| Import lot | `POST /parcels/bulk` |
| Valider un livreur | `POST /users/:id/validate-driver` |
| Tarifs | `GET /pricing`, `PUT /pricing/:zone` |
| Dashboard | `GET /dashboard/summary`, `/series`, `/drivers`, `/zones` |
| Exports | `GET /dashboard/reports/parcels.csv`, `/drivers.csv` |
| Livreurs | `GET /drivers`, `/drivers/:id/parcels`, `/drivers/:id/performance`, `/drivers/:id/location` |
| Notifications | `GET /notifications`, `POST /notifications/send` |
| Accusé de lecture chat | `POST /chat/:parcelId/messages/read` |

3. **Événements** : rafraîchir l'état à réception des événements Socket.IO ci-dessous.

## 7. Temps réel côté front

```ts
import { io } from "socket.io-client";

const socket = io(import.meta.env.VITE_WS_URL, {
  auth: { token: localStorage.getItem("asl_token") },
});
socket.emit("parcel:join", { parcelId });

socket.on("message:new", (message) => {
  // convertir body -> text puis mettre à jour le store
});
socket.on("parcel:status", ({ parcelId, status }) => {
  // recharger le colis ou appliquer le nouveau statut
});
socket.on("parcel:assigned", ({ parcelId, driver }) => {
  // actuallyiser l'affectation dans le store
});
```

Rooms serveur : `user:<id>`, `staff`, `parcel:<id>`. L'accès à une room `parcel:` est contrôlé côté serveur (`assertParcelAccess`).

## 8. Flux complets

### Création d'un envoi (client)

1. Front : `POST /parcels` avec `type`, `weightKg`, `zone`, `speed`, `paymentMethod`, `sender`, `recipient`.
2. Back : calcule `priceFcfa`, génère `trackingCode` (`ASL-XXXX-XXXX`) et `accessToken`, statut `ENREGISTRE`.
3. Front : affiche l'étiquette `GET /parcels/:id/label` et le lien public `/suivi/:trackingCode`.

### Suivi public (sans compte)

1. Route front `src/routes/suivi.$code.tsx` appelle `GET /api/tracking/:code`.
2. La réponse masque adresses, téléphones et jeton d'accès.
3. Le chat public passe par `POST /parcels/:id/messages` si le visiteur possède le `accessToken` (ou via le jeton fourni au client).

### Livraison (dispatch → livreur)

1. Dispatch : `POST /parcels/:id/assign` ou `/auto-assign` → statut `AFFECTE`, événement `parcel:assigned`.
2. Livreur : `POST /parcels/:id/status` pour `COLLECTE`, `EN_TRANSIT`, `EN_COURS_LIVRAISON`.
3. Livreur : `POST /parcels/:id/proof` (SIGNATURE | PHOTO | CODE) → statut `LIVRE` dans la même transaction.
4. Échec : `POST /parcels/:id/attempt` puis `/reschedule` ou `/return` ; notification journalisée.

### Hors ligne puis reconnexion

1. Le store empile les actions dans `syncQueue` (`frontend/src/lib/types.ts`).
2. Au retour du réseau : convertir les types puis `POST /api/sync` avec `operations[]`.
3. Le backend répond `results[]` avec `ok`, `alreadyApplied` ou `error` ; appliquer les succès et conserver les échecs dans la file.

## 9. Checklist de branchement

- [ ] `VITE_API_URL` / `VITE_WS_URL` définis et `DEMO_MODE=false`.
- [ ] `POST /auth/login` → token stocké dans `asl_token`.
- [ ] `fromApiParcel` appliqué sur toutes les réponses colis.
- [ ] Mapping `text` ↔ `body` pour le chat.
- [ ] Conversion des types `syncQueue` → `/api/sync`.
- [ ] `Authorization: Bearer <token>` sur toutes les routes protégées.
- [ ] Rooms Socket.IO rejointes et état rafraîchi.
- [ ] `GET /api/health` vert avant les tests front.

## 10. Limites connues

- SMS/WhatsApp sont simulés et journalisés (`NotificationLog`) : aucun fournisseur réel branché.
- Pas de paiement en ligne, pas de carte GPS temps réel, pas d'export PDF (CSV seulement).
- SQLite convient au développement ; prévoir PostgreSQL pour la production (`DATABASE_URL` + `prisma migrate`).
- Le mode démo du front reste disponible pour les présentations (`VITE_DEMO_MODE=true`).

## 11. Liens

- Présentation PowerPoint du backend : `docs/Presentation-Backend-AS-Livraison.pptx`
- Documentation API complète : `backend/docs/API.md`
- README backend : `backend/README.md`
- Cahier des charges réalisé : `cadrage/CAHIER-DES-CHARGES.md` et `cadrage/Cahier des charges - AS LIVRAISON - Realise.docx`
- Dépôt : https://github.com/adjamalikoum/LIVRAISON-ET-MESSAGERIE

