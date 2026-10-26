# StoryTeller — application

Atelier local d’écriture de romans : un seul serveur Node.js, un front React compilé,
un fichier de données JSON. Aucun compte distant, aucune télémétrie.

## Démarrage

```bash
npm install
npm run build     # compile le front dans web/dist
npm run setup     # crée le compte unique de l'atelier (et le projet de démo)
npm start         # http://localhost:5175
```

Variables d’environnement utiles :

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` | `5175` | port HTTP |
| `HOST` | `0.0.0.0` | interface d’écoute |
| `STORYTELLER_DATA` | `app/data` | dossier du fichier `atelier.json` et de `auth.json` |
| `SESSION_SECRET` | généré et stocké | clé de signature des cookies |
| `NODE_ENV` | — | `production` ajoute le drapeau `Secure` au cookie |

Docker : `SESSION_SECRET=... docker compose up -d build` depuis la racine
(voir `docker-compose.yml`).

## Architecture

```
app/
├── server/                 API HTTP (Express 4, ESM, sans ORM)
│   ├── main.js             point d'entrée
│   ├── index.js            application Express, en-têtes, statique, erreurs
│   ├── config.js           chemins, port, durée de session
│   ├── auth.js             scrypt, cookies signés, sessions, limitation
│   ├── store.js            persistance JSON atomique
│   ├── seed.js             projet de démonstration (base vierge)
│   ├── helpers.js          portée projet, statistiques, séries, séries de jours
│   ├── achievements.js     cartes de déblocage
│   ├── ai/
│   │   ├── providers.js    OpenAI, Claude, Gemini, Grok, OpenRouter, Ollama, LM Studio, custom
│   │   ├── assistant.js    prompts, appels, normalisation JSON
│   │   └── integrated.js   moteur local : style, cohérence, extraction, relances
│   ├── routes/             auth, projects, writing, bible, review, beta,
│   │                       assistant, search, exports
│   └── utils/              erreurs HTTP, validation, limitation de débit
├── web/                    front React 18 + Vite
│   ├── src/components/     pages et composants
│   ├── src/lib/            client API, constantes, formatage, hooks
│   └── vite.config.js
├── test/                   tests unitaires, API et interface (jsdom)
└── scripts/setup.js        création du compte, vérifications
```

### Modèle de données

Un seul état sérialisé (`atelier.json`) avec des collections plates, toutes
rattachées à un `projectId` :

`projects`, `acts`, `chapters`, `characters`, `relationships`, `locations`,
`grimoire`, `timeline`, `annotations`, `betaReaders`, `betaFeedback`,
`sessions`, `unlocks`.

Choix assumé : pas de SQL pour un atelier personnel. Le fichier reste lisible,
sauvegardable par copie, et les écritures sont atomiques (fichier temporaire puis
`rename`). Les comptes sont dans `auth.json` (hors sauvegarde d’atelier).

### API (extraits)

| Méthode | Chemin | Rôle |
| --- | --- | --- |
| `GET` | `/api/auth/status` | état de l’atelier (compte créé ? session ?) |
| `POST` | `/api/auth/setup` | premier compte (une seule fois) |
| `POST` | `/api/auth/login` / `logout` | session 12 h max |
| `GET/POST` | `/api/projects` | liste, création |
| `GET/PUT/DELETE` | `/api/projects/:id` | fiche du roman |
| `GET/POST` | `/api/projects/:id/chapters` | chapitres (+ `/reorder`) |
| `POST` | `/api/chapters/:id/session` | session de mots/minutes |
| `GET` | `/api/projects/:id/goals` | objectifs, historique, cartes |
| `GET/POST/PUT/DELETE` | `/api/projects/:id/{characters,locations,grimoire,timeline}` | fiches |
| `GET/POST` | `/api/projects/:id/{relationships,annotations}` | liens, relecture |
| `GET/POST` | `/api/projects/:id/{readers,feedback}` | bêta-lecture |
| `GET` | `/api/projects/:id/review` | synthèse de relecture |
| `GET` | `/api/projects/:id/search?q=` | recherche locale |
| `GET` | `/api/search/web?q=&engine=` | URL Google/Wikipédia/CNRTL/BnF |
| `GET/PUT` | `/api/assistant/settings` | configuration (clé masquée) |
| `POST` | `/api/assistant/{test,rewrite,consistency,extract,brainstorm}` | assistant |
| `POST` | `/api/projects/:id/import-extraction` | import des éléments cochés |
| `GET` | `/api/projects/:id/export/manuscript?format=txt\|md` | manuscrit |
| `GET` | `/api/projects/:id/export/presentation` | dossier de présentation |
| `GET` | `/api/backup`, `POST /api/backup/restore` | sauvegarde / restauration |

Les erreurs suivent la forme `{ "error": { "code", "message" } }`.

## Assistant IA

| Fournisseur | Local | Remarque |
| --- | --- | --- |
| Moteur intégré | oui | heuristiques éditoriales : style, répétitions, extraction, relances |
| Ollama / LM Studio | oui | adresse configurable, aucun appel sortant |
| OpenAI / ChatGPT | non | clé API requise |
| Anthropic Claude | non | clé API requise |
| Google Gemini | non | clé API requise |
| xAI Grok | non | clé API requise |
| OpenRouter | non | `openrouter/auto` accepté, identifiants de modèles libres |
| API personnalisée | selon | compatible `/chat/completions` |

Le moteur intégré n’est pas un modèle de langage : il applique des règles
déterministes (nettoyage des béquilles, découpage des phrases longues, détection
de répétitions et d’adverbes, extraction de noms propres, de lieux, de règles et
de dates). Il fonctionne sans réseau et sans clé ; les résultats sont reproductibles,
ce qui les rend testables.

Une panne ou une clé invalide côté fournisseur distant ne fait jamais échouer
l’analyse locale : la réponse bascule sur le moteur intégré avec la mention
« local ».

## Sécurité et confidentialité

- Compte unique, mot de passe haché avec **scrypt** (sel aléatoire, comparaison à
  temps constant) ; 8 caractères minimum.
- Session = jeton 256 bits + cookie **HTTP-only signé HMAC-SHA256**, `SameSite=Lax`,
  expiration **12 h** (serveur et navigateur), invalidation à la déconnexion.
- Toutes les routes `/api` métier exigent une session ; seuls `/api/health` et
  `/api/auth/*` sont publics.
- Limitation des tentatives de connexion (8 échecs / 5 min) et des appels IA
  (40 / min) par adresse.
- En-têtes CSP (`default-src 'self'`, pas de script inline), `nosniff`,
  `Referrer-Policy: no-referrer`, pas de CORS ouvert.
- Validation systématique des entrées ; identifiants vérifiés (`A-Za-z0-9_-`) ;
  noms de fichiers d’export assainis ; aucune trace interne renvoyée en production.
- La clé API n’est **jamais** renvoyée au navigateur (quatre derniers caractères
  seulement) et n’est pas incluse dans les sauvegardes.

## Tests

```bash
npm test
```

- `test/unit.test.js` : heuristiques éditoriales, extraction, validation, hachage.
- `test/api.test.js` : parcours complet sur un vrai serveur et des données
  temporaires (auth, projets, structure, sessions, bible, relecture, bêta,
  assistant, exports, sauvegarde, sécurité).
- `test/ui.test.js` : monte le composant React dans jsdom, traverse toutes les
  sections, saisit du texte et vérifie la sauvegarde automatique côté serveur.
