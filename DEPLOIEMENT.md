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

## Nom de domaine personnalisé & paiements (Whop et autres)

- **Domaine (ex. `shapelift.com`)** : dans Vercel → *Settings → Domains*, ajoute ton domaine et copie les 2 enregistrements DNS chez ton registrar (Namecheap, OVH, Cloudflare, LWS…). Le certificat HTTPS est automatique.
- **Paiements via Whop (recommandé, intégré)** :
  1. Crée tes 4 offres dans [whop.com](https://whop.com) et récupère l’identifiant de chaque plan (`plan_...`) ou son lien direct de paiement (`https://whop.com/checkout/...`).
  2. Tu peux renseigner ces liens directement dans `/admin → Offres & Whop` (sans redéployer).
  3. Pour activer la création de sessions de paiement et la vérification serveur, ajoute dans tes variables d’environnement Vercel/Render :
     - `WHOP_API_KEY` (clé API serveur Whop)
     - `WHOP_COMPANY_ID` (`biz_...`)
     - `WHOP_WEBHOOK_SECRET` (`ws_...`, copié lors de la création du webhook)
     - *(Optionnel)* `WHOP_SANDBOX="true"` pour tester sur `sandbox.whop.com`
     - *(Optionnel)* `WHOP_PLAN_ESSENTIEL`, `WHOP_PLAN_TRANSFORMATION`, `WHOP_PLAN_PREMIUM`, `WHOP_PLAN_CLUB`
  4. Dans Whop → *Webhooks*, ajoute l’URL `https://ton-domaine/api/webhooks/whop` (événements : `payment.succeeded`, `membership.activated`, `membership.went_valid`, `membership.went_invalid`). Les paiements signés apparaissent dans `/admin → Offres & Paiements` avec un bouton pour accorder l’accès en un clic.
- **Paiements Afrique / FCFA via SasPay (intégré)** :
  1. Récupère ta clé API serveur (`SASPAY_API_KEY`) et le secret webhook (`SASPAY_WEBHOOK_SECRET`) sur ton compte [saspay.me](https://saspay.me).
  2. Ajoute `SASPAY_API_KEY`, `SASPAY_WEBHOOK_SECRET`, `SASPAY_CURRENCY="XOF"` et `SASPAY_SANDBOX="false"` dans les variables Vercel ou Render.
  3. Renseigne tes liens de paiement SasPay (optionnel) dans `/admin → Offres & Paiements`, et configure le webhook SasPay sur `https://ton-domaine/api/webhooks/saspay`.
- **Autres plateformes externes (Stripe, FedaPay, CinetPay, Paystack, Maketou, Chariow, Systeme.io)** :
  1. Active les clientes depuis `/admin → Accès & Codes` (code d’accès unique ou ajout par e-mail avec choix du palier : Essentiel, Transformation, Premium, Club).
  2. Pour automatiser via webhook générique (`POST /api/webhooks/payment`), passe `PAYMENT_WEBHOOK_ENABLED="true"`, définis `PAYMENT_WEBHOOK_SECRET`, et signe le corps JSON brut en HMAC-SHA256 dans l’en-tête `x-shapelift-signature` (avec `x-idempotency-key` pour éviter les doublons).

---

## Rappels quotidiens automatiques à heure fixe

Les clientes choisissent leur heure, leur fuseau horaire et le ton du message dans **Moi → Réglages**. Le message et l’heure par défaut se gèrent dans `/admin → Rappels`.

1. Ajoute ces variables d’environnement sur Vercel/Render :
   - `RESEND_API_KEY` (clé API [resend.com](https://resend.com) pour l’envoi des e-mails)
   - `REMINDER_FROM_EMAIL` (ex. `SHAPELIFT <bonjour@ton-domaine.com>`, domaine vérifié sur Resend)
   - `CRON_SECRET` (chaîne secrète aléatoire qui protège la route `/api/cron/reminders`)
2. **Planification** :
   - Sur **Vercel (plan Hobby gratuit)**, `vercel.json` déclenche déjà automatiquement `GET /api/cron/reminders?mode=daily` chaque jour à 08h00 UTC (sans doublon le même jour).
   - Pour respecter l’heure exacte de chaque cliente toutes les 15 minutes, crée une tâche gratuite sur [cron-job.org](https://cron-job.org) appelant `GET https://ton-domaine/api/cron/reminders` avec l’en-tête `Authorization: Bearer <CRON_SECRET>`.

