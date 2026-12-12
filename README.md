# VOST+ — Plateforme Privée & Éducative de Référencement

Application web 100 % statique (HTML5 / CSS3 / Vanilla JS) compatible **GitHub Pages**, connectée à **Supabase** pour l'authentification privée et le stockage en temps réel.

## Structure du projet

- `./index.html` — Page Accueil (Héros multi-contenus & carrousels Nouveaux Films / Nouvelles Séries)
- `./catalogue.html` — Page Catalogue (Filtres cumulables en temps réel, tri & pagination)
- `./watch.html` — Fiche & Lecteur style Anime-Sama (verrouillé si non connecté)
- `./admin.html` — Espace Administrateur (gestion films/séries/lecteurs & création privée des comptes)
- `./css/style.css` — Design System Dark Mode (`#0B0B0F`, `#14141C`, `#22222E`, `#E91E63`)
- `./js/` — Scripts Vanilla JS (`config.js`, `supabase-client.js`, `ui.js`, `home.js`, `catalogue.js`, `watch.js`, `admin.js`)
- `./supabase_setup.sql` — Script SQL complet (tables, RLS strict, premier compte admin, fonctions RPC)

## Déploiement & Configuration

1. **Créer un projet Supabase** sur [supabase.com](https://supabase.com).
2. **Désactiver l'inscription publique** dans Supabase :
   `Authentication > Sign In / Providers > Email` → désactivez **Allow new users to sign up** (ou **Enable Sign Ups** = OFF).
3. **Exécuter le script SQL** :
   - Ouvrez `supabase_setup.sql`.
   - Modifiez `v_admin_email` et `v_admin_password` dans la section 6 (`INSERTION DU PREMIER COMPTE ADMINISTRATEUR`).
   - Copiez-collez tout le fichier dans **Supabase > SQL Editor** et cliquez sur **Run**.
4. **Configurer le front-end** :
   - Dans `./js/config.js`, renseignez `SUPABASE_URL` et `SUPABASE_ANON_KEY` (clé `anon public` uniquement, jamais `service_role`).
5. **Héberger sur GitHub Pages** :
   - Poussez les fichiers à la racine de votre dépôt GitHub (ou dossier `/docs`).
   - Activez **Settings > Pages** sur la branche correspondante. Tous les chemins sont relatifs (`./css/...`, `./js/...`, `./watch.html?...`).
