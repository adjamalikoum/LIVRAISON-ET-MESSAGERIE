# API AS LIVRAISON — v1.0.0

Base URL : `http://localhost:4000/api`
Format : JSON (UTF-8). Authentification : `Authorization: Bearer <token>` (JWT).

## Codes de statut

| Statut | Signification |
| --- | --- |
| `200` | Succès |
| `201` | Ressource créée |
| `204` | Suppression effectuée |
| `400` | Données invalides (validation Zod) |
| `401` | Jeton absent, invalide ou expiré |
| `403` | Droits insuffisants ou compte suspendu |
| `404` | Ressource introuvable |
| `409` | Conflit (doublon, transition de statut impossible) |
| `429` | Trop de requêtes |

Erreurs : `{ "error": { "message": "...", "details": ... } }`

## Rôles

`ADMIN` (responsable), `OPERATOR` (dispatcher), `DRIVER` (livreur), `CLIENT`.

- Les routes publiques : `/health`, `/pricing`, `/tracking/:code`, `/auth/login`, `/auth/register/*`.
- Staff = `ADMIN` + `OPERATOR`.
- Un `CLIENT` ne voit que ses colis (`clientUserId`). Un `DRIVER` ne voit que ses colis (`assignedDriverId`).

## Authentification

| Méthode | Route | Description |
| --- | --- | --- |
| POST | `/auth/register/client` | Créer un compte client (actif immédiatement) |
| POST | `/auth/register/driver` | Inscrire un livreur (statut `PENDING`, à valider par l'admin) |
| POST | `/auth/login` | Connexion → `{ token, user }` |
| GET | `/auth/me` | Profil courant |
| PATCH | `/auth/me` | Mettre à jour coordonnées, position, disponibilité |
| POST | `/auth/password` | Changer le mot de passe |

## Utilisateurs et livreurs

| Méthode | Route | Rôles | Description |
| --- | --- | --- | --- |
| GET | `/users?q=&role=&status=&page=&limit=` | staff | Liste paginée |
| GET | `/users/:id` | soi / staff | Détail |
| PATCH | `/users/:id` | ADMIN | Modifier un compte |
| POST | `/users/:id/validate-driver` | ADMIN | Valider un livreur (`PENDING` → `ACTIVE`) |
| POST | `/users/:id/suspend` | ADMIN | Suspendre un compte |
| POST | `/users/:id/activate` | ADMIN | Réactiver un compte |
| DELETE | `/users/:id` | ADMIN | Supprimer un compte |
| GET | `/drivers?q=&zone=&status=` | staff | Livreurs + charge en cours |
| GET | `/drivers/:id/parcels?status=&from=&to=` | soi / staff | Courses d'un livreur |
| GET | `/drivers/:id/performance?from=&to=` | soi / staff | Performance d'un livreur |
| PATCH | `/drivers/:id/location` | soi / staff | Position GPS + disponibilité |

## Colis

| Méthode | Route | Rôles | Description |
| --- | --- | --- | --- |
| POST | `/parcels` | staff | Enregistrer un colis (numéro de suivi + tarif automatiques) |
| POST | `/parcels/bulk` | staff | Import en lot (1 à 100 colis) |
| GET | `/parcels?q=&status=&zone=&speed=&driverId=&clientId=&from=&to=&page=&limit=` | tous (filtré par rôle) | Liste paginée |
| GET | `/parcels/:id` | autorisés | Détail complet (historique, preuves, tentative) |
| PATCH | `/parcels/:id` | staff / client (avant collecte) | Modifier la fiche et recalculer le tarif |
| DELETE | `/parcels/:id` | staff | Annuler un colis non collecté |
| POST | `/parcels/:id/assign` `{driverId}` | staff | Affectation manuelle |
| POST | `/parcels/:id/reassign` `{driverId}` | staff | Réaffectation |
| POST | `/parcels/:id/auto-assign` | staff | Affectation automatique (zone + charge + note) |
| POST | `/parcels/:id/status` `{status,note?,gps?,timestamp?}` | staff / livreur affecté | Changer le statut |
| POST | `/parcels/:id/reschedule` `{expectedEta,note?}` | staff / livreur | Reprogrammer après échec |
| POST | `/parcels/:id/return` `{note?}` | staff | Retour à l'expéditeur |
| GET | `/parcels/:id/history` | autorisés | Historique des statuts + preuves |
| GET | `/parcels/:id/label` | autorisés | Étiquette avec QR code (data URL) |
| GET | `/parcels/:id/proof` | autorisés | Preuve de livraison |
| POST | `/parcels/:id/proof` `{method,...}` | livreur affecté / staff | Enregistrer la preuve et passer à `LIVRE` |
| POST | `/parcels/:id/attempt` `{reason,...}` | livreur affecté / staff | Enregistrer un échec/injoignabilité |

### Création d'un colis — exemple

```json
{
  "type": "COLIS",
  "weightKg": 2.5,
  "zone": "ZONE_1",
  "speed": "EXPRESS",
  "paymentMethod": "MOBILE_MONEY",
  "clientUserId": "<id du client>",
  "sender": { "name": "Abidjan Chic", "phone": "+225 07...", "address": "Koumassi", "commune": "Koumassi" },
  "recipient": { "name": "Fatou Diallo", "phone": "+225 07...", "address": "Cocody", "commune": "Cocody" }
}
```

Réponse : `{ "parcel": { "id", "trackingCode", "accessToken", "priceFcfa", "status": "ENREGISTRE", ... } }`

### Cycle de vie

`ENREGISTRE → AFFECTE → COLLECTE → EN_TRANSIT → EN_COURS_LIVRAISON → LIVRE`

Sorties : `DESTINATAIRE_INJOIGNABLE`, `ECHEC_LIVRAISON`, `RETOURNE`. Les transitions sont validées serveur (`STATUS_TRANSITIONS`) ; un `ADMIN` peut forcer avec `force: true`. Le passage à `LIVRE` exige une preuve, sauf via `POST /proof` qui la crée dans la même transaction.

## Suivi public (sans compte)

| Méthode | Route | Description |
| --- | --- | --- |
| GET | `/tracking/:code` | Statut, historique, livreur, preuve (données personnelles masquées) |

## Tarifs

| Méthode | Route | Rôles | Description |
| --- | --- | --- | --- |
| GET | `/pricing` | public | Grille des 3 zones |
| GET | `/pricing/quote?zone=&weightKg=&speed=` | public | Calcul du tarif |
| PUT | `/pricing/:zone` | ADMIN | Créer/mettre à jour une règle |

Formule : `base + plafond(poids, 1) × perKg + (EXPRESS ? surcharge : 0)` FCFA.

## Messagerie temps réel

| Méthode | Route | Description |
| --- | --- | --- |
| GET | `/parcels/:id/messages?page=&limit=` | Historique (client ↔ livreur) |
| POST | `/parcels/:id/messages` `{body}` | Envoyer un message |
| POST | `/parcels/:id/messages/read` | Marquer comme lus |

WebSocket (Socket.IO) : `ws://localhost:4000`, handshake `{ auth: { token } }`.
- `parcel:join(parcelId, ack)` → rejoindre la room du colis (contrôle d'accès serveur)
- `message:new` → nouveau message
- `parcel:status` → changement de statut
- `parcel:assigned` → notification au livreur
- `user:<userId>` et `staff` : rooms automatiques

## Notifications

| Méthode | Route | Rôles | Description |
| --- | --- | --- | --- |
| GET | `/notifications?parcelId=&channel=` | participants / staff | Journal SMS / WhatsApp |
| POST | `/notifications/send` `{parcelId?,channel,message}` | staff | Ajouter une notification (simulation d'envoi) |

Les statuts clés (`EN_COURS_LIVRAISON`, `LIVRE`, `DESTINATAIRE_INJOIGNABLE`, `ECHEC_LIVRAISON`) génèrent automatiquement une notification journalisée.

## Tableaux de bord et rapports

| Méthode | Route | Description |
| --- | --- | --- |
| GET | `/dashboard/summary?date=` | KPI du jour |
| GET | `/dashboard/drivers?from=&to=` | Performance par livreur |
| GET | `/dashboard/series?days=14` | Série quotidienne (créations, livraisons, CA) |
| GET | `/dashboard/zones` | Répartition par zone |
| GET | `/dashboard/reports/parcels.csv?from=&to=&status=&zone=` | Export CSV des colis |
| GET | `/dashboard/reports/drivers.csv?from=&to=` | Export CSV des livreurs |

Toutes ces routes sont réservées au staff.

## Synchronisation hors ligne (livreurs)

`POST /sync` — lots de 1 à 200 opérations :

```json
{
  "operations": [
    { "type": "STATUS", "id": "op-123", "parcelId": "...", "status": "COLLECTE", "clientTimestamp": "2026-12-03T09:00:00Z" },
    { "type": "PROOF", "parcelId": "...", "method": "CODE", "confirmationCode": "1234" },
    { "type": "ATTEMPT", "parcelId": "...", "reason": "ABSENT" }
  ]
}
```

Réponse : `{ serverTime, results, successCount, failureCount }`. Le champ `id` rend l'opération idempotente (réapplication = `alreadyApplied: true`).

## Fichiers

`POST /uploads` (multipart `file`, image ≤ 10 Mo) → `{ url, filename, size, mimetype }`. Les fichiers sont servis sur `/uploads/<filename>`.

## Santé

`GET /health` → `{ status: "ok", service, version, time }`.
