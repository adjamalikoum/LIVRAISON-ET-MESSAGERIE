# AS LIVRAISON SARL — Application Front-End

Application web et mobile-first (PWA) de gestion des livraisons, suivi des colis, preuve de livraison et messagerie temps réel, conforme au Cahier des Charges v1.3 (Koumassi, Abidjan).

## Parcours disponibles

- **`/`** : Page d'accueil, suivi rapide, grille tarifaire en direct et accès aux portails.
- **`/client`** : Espace Client (création de compte Particulier / E-commerçant / Entreprise, demande d'envoi avec calcul tarifaire, suivi de ses envois et réceptions, preuves, étiquettes QR et chat direct avec le livreur).
- **`/suivi/$code`** : Page de suivi publique sans compte (6 étapes nominales + statuts d'exception, historique horodaté, preuve de livraison, messagerie protégée client ↔ livreur, journal SMS/WhatsApp).
- **`/dispatch`** : Espace Opérateur & Administrateur (tableau de bord du jour, enregistrement des colis + calcul tarifaire, import en lot, étiquette QR, affectation manuelle ou automatique `BF-AF-06`, reprogrammation/retours, rapports livreurs, validation des inscriptions, grille tarifaire paramétrable).
- **`/livreur`** : Application mobile-first du livreur avec mode hors ligne (`offline-first`), file de synchronisation automatique, transitions conformes à l'Annexe A, signature tactile / photo / code + GPS, messagerie avec messages prédéfinis.
- **`/connexion`** : Authentification par rôle, création de compte client et inscription de nouveaux livreurs.

## Comptes de démonstration (mot de passe : `123`)

- **Clients** : `abidjanchic` (E-commerçant), `mariam` (Particulier), `ivoireconseil` (Entreprise)
- **Administrateur** : `admin`
- **Opérateur / Dispatcher** : `dispatch`
- **Livreurs actifs** : `koffi`, `aminata`, `moussa`, `sekou`, `nadia`
- **Livreur en attente de validation** : `ibrahim`

## Commandes

```bash
npm install
npm run dev
npm run build
```

## Mode démonstration et production

Les comptes de démonstration, la connexion rapide et le bouton « Réinitialiser la démo » ne sont visibles qu'en développement (`npm run dev`).
Pour les afficher dans un build de production : `VITE_DEMO_MODE=true npm run build` (voir `.env.example`).

## PWA

`public/manifest.webmanifest`, `public/sw.js` et `public/icons/` rendent l'application installable et chargeable sans réseau.
Le service worker est enregistré uniquement en production (`npm run build && npm run preview`).

## Limites connues (à traiter avec le backend)

- Les données restent dans `localStorage` : authentification, droits d'accès, WebSocket (WSS), SMS/WhatsApp et synchronisation hors ligne réelle nécessitent une API.
- L'annulation d'un colis le supprime encore (statut « Annulé » à ajouter).
- Pas de carte de suivi (BF-SU-06) ni d'export PDF/Excel.

## Tableaux de bord et mode sombre

- Graphiques en SVG pur (`src/components/charts.tsx`, aucune dépendance) : KPI avec mini-courbes, histogrammes, camemberts, barres de progression.
- Les agrégations sont dans `src/lib/analytics.ts`.
- Mode sombre : bouton lune/soleil dans chaque en-tête, choix mémorisé (`asl_theme`), thème système par défaut.
- Espace client : menu latéral (Aperçu, Mes colis, Messages) ; la messagerie occupe toute la page, navigation basse sur mobile.
