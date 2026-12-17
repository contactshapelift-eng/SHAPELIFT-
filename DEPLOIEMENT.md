# Déployer SHAPELIFT en ligne (sans « Google Cloud Project »)

Le bouton **Deploy** d’AI Studio déploie uniquement sur Google Cloud Run (ce qui demande de choisir un *Google Cloud Project* et parfois d’activer la facturation).  
Pour mettre ton SaaS en ligne **gratuitement et sans passer par cette fenêtre**, deux options simples sont déjà configurées dans ce projet : **Vercel** (recommandé) et **Render.com**.

---

## Option 0 — Partage immédiat (30 secondes, pour tester)
Dans AI Studio, clique simplement sur **Share** (Partager) pour obtenir ton lien d’aperçu en ligne.  
> Idéal pour montrer le projet à tes premières testeuses, mais pour un vrai nom de domaine et des clientes publiques, utilise **Vercel** ou **Render** ci-dessous.

---

## Option A — Vercel + GitHub (recommandé, gratuit, ~5 minutes)

Les fichiers `vercel.json` et `api/index.ts` sont déjà prêts. Toutes les routes `/api/*` (Coach IA, newsletter, garde anti-abus des codes d’accès, webhook de paiement) fonctionnent automatiquement.

1. **Exporter le code vers GitHub**
   - Dans AI Studio, télécharge le projet en `.zip` (ou clique sur **Save to GitHub**).
   - Crée un dépôt privé sur [github.com](https://github.com) et envoie-y les fichiers (sans `.env`).
2. **Importer sur Vercel**
   - Crée un compte gratuit sur [vercel.com](https://vercel.com) (sans carte bancaire).
   - Clique sur **Add New… → Project**, sélectionne ton dépôt GitHub.
   - Vercel détecte automatiquement `vercel.json` (`npm run build`, dossier `dist`).
3. **Ajouter tes variables d’environnement** (dans *Settings → Environment Variables*) :
   - `GEMINI_API_KEY` : ta clé Google AI Studio (pour le Coach Shapelift — reste côté serveur).
   - `APP_URL` : l’URL publique finale (ex. `https://shapelift.vercel.app` puis `https://www.shapelift.com`).
   - `PAYMENT_WEBHOOK_ENABLED` : laisse `"false"` tant que ton prestataire de paiement n’est pas branché.
   - `PAYMENT_WEBHOOK_SECRET` : chaîne secrète aléatoire (64 caractères hex) quand tu activeras le webhook.
   - *(Optionnel)* `RESEND_API_KEY` si tu actives l’envoi d’e-mails automatiques.
   - *(Optionnel)* `FIREBASE_WEB_API_KEY` et `VITE_FIREBASE_*` uniquement si tu souhaites changer de projet Firebase (sinon `firebase-applet-config.json` est déjà utilisé gratuitement sur le plan Spark).
4. **Cliquer sur Deploy**
   - En moins de 2 minutes, ton site public + SaaS est en ligne sur `https://ton-projet.vercel.app`.
5. **Autoriser ton domaine dans Firebase Auth (obligatoire pour la connexion Google)**
   - Ouvre la [console Firebase](https://console.firebase.google.com/) → ton projet → **Authentication → Settings → Authorized domains**.
   - Ajoute `ton-projet.vercel.app` (et plus tard ton nom de domaine personnalisé, ex. `shapelift.com` et `www.shapelift.com`).
   - Si tu veux aussi activer la connexion par e-mail/mot de passe, active le fournisseur **E-mail/Mot de passe** dans *Authentication → Sign-in method*.

---

## Option B — Render.com (serveur Node complet, gratuit, ~5 minutes)

Le fichier `render.yaml` est déjà prêt.
1. Crée un compte gratuit sur [render.com](https://render.com).
2. Clique sur **New → Blueprint**, connecte ton dépôt GitHub.
3. Renseigne les variables marquées `sync: false` (`GEMINI_API_KEY`, `APP_URL`, etc.).
4. Clique sur **Apply**, puis ajoute le domaine `*.onrender.com` dans Firebase **Authorized domains**.

> Note : sur le plan gratuit Render, le serveur s’endort après 15 min d’inactivité (premier chargement ~30 s). Vercel ne s’endort pas pour le site vitrine/PWA.

---

## Option C — Passer à 100 % Supabase + Vercel (quand tu souhaites sortir totalement de Firebase)

Le projet inclut déjà la migration PostgreSQL complète : `supabase/migrations/001_initial_schema.sql`.
Elle crée :
- toutes les tables relationnelles (profils, 8 rôles, offres, coupons, droits d’accès, codes, programmes 30j/12 semaines, recettes, journal alimentaire, check-ins, bilans, journal intime, communauté, modération, rendez-vous Premium, paiements, analytique agrégée) ;
- le **Row Level Security (RLS)** activé sur chaque table (aucun accès admin aux notes intimes/repas/mensurations) ;
- les données initiales des 4 offres, 8 rôles, 3 phases, 12 semaines et 7 groupes communautaires.

Pour l’initialiser :
1. Crée un projet gratuit sur [supabase.com](https://supabase.com).
2. Ouvre **SQL Editor**, colle le contenu de `supabase/migrations/001_initial_schema.sql` et clique sur **Run**.
3. Copie `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` dans les variables Vercel.
4. La bascule des lectures/écritures front (`src/lib/firestoreService.ts`) vers `@supabase/supabase-js` pourra ensuite se faire progressivement dans une étape dédiée sans casser la version en ligne.

---

## Nom de domaine personnalisé & paiements externes

- **Domaine (ex. `shapelift.com`)** : dans Vercel → *Settings → Domains*, ajoute ton domaine et copie les 2 enregistrements DNS chez ton registrar (Namecheap, OVH, Cloudflare, LWS…). Le certificat HTTPS est automatique.
- **Paiements externes (Stripe, FedaPay, CinetPay, Paystack, Maketou, Chariow, Systeme.io)** :
  1. Dès aujourd’hui, vends sur ta plateforme externe et active les clientes depuis `/admin` (code d’accès unique ou ajout par e-mail avec choix du palier : Essentiel, Transformation, Premium, Club).
  2. Pour automatiser via webhook (`POST /api/webhooks/payment`), passe `PAYMENT_WEBHOOK_ENABLED="true"`, définis `PAYMENT_WEBHOOK_SECRET`, et signe le corps JSON brut en HMAC-SHA256 dans l’en-tête `x-shapelift-signature` (avec `x-idempotency-key` pour éviter les doublons).
