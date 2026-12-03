/** Comptes de démonstration, connexion rapide et réinitialisation : désactivés en production. */
export const DEMO_MODE: boolean =
  import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === "true";
