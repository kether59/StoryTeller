# 📖 StoryTeller

**Atelier local d’accompagnement à l’écriture de romans.** Préparation du projet,
premier jet, fiches d’univers, relecture, bêta-lecture, objectifs quotidiens et
assistant IA configurable — le tout dans une application privée, accessible depuis
un navigateur, sur votre machine.

---

## Démarrage rapide

**Prérequis : Node.js 20 ou plus récent** (aucun Java, aucun Python, aucune base de
données à installer).

```bash
git clone https://github.com/kether59/StoryTeller
cd StoryTeller

npm run setup     # installe, compile le front et crée le compte de l'atelier
npm start         # http://localhost:5175
```

Ou, en une commande : `./quickstart.sh` (macOS/Linux) ou `quickstart.bat` (Windows).

À la première ouverture, une base vierge contient déjà un **projet de
démonstration** complet (« Les Lanternes de Verre ») : quatre chapitres, trois
personnages, des lieux, un grimoire, une chronologie, des annotations, un lecteur
bêta et des sessions d’écriture. Il peut être supprimé sans risque.

**Docker :**

```bash
SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))")" \
  docker compose up -d --build
```

---

## Ce que fait l’application

### Projets de roman
Création, sélection, résumé, accroche, genre, tonalité, objectif de mots, objectif
quotidien, étape de travail (idée → structure → premier jet → relecture → bêta →
publication) et statut. Chaque projet est indépendant ; le changement de roman se
fait en un clic depuis la barre latérale.

### Recherche et grimoire
Fiches d’univers, règles, lieux, inspirations, recherches et personnages, avec
catégories et étiquettes libres. Recherche locale plein texte dans tout l’atelier
(chapitres, personnages, lieux, grimoire, chronologie, annotations, retours) et
**recherche externe assistée** : Google, Wikipédia, CNRTL ou BnF s’ouvrent dans un
nouvel onglet, sans proxy côté serveur.

### Structure
Chapitres ordonnés (réordonnancement par boutons ↑/↓), actes, synopsis par chapitre,
point de vue, lieu, statut et objectif de mots. Raccourci direct vers le studio
d’écriture.

### Personnages
Rôle, archétype, âge, métier, description, **désir conscient**, **besoin profond**,
faille, obstacles, arc, secret, caractéristiques (étiquettes) et notes. Relations
typées (alliance, famille, amour, rivalité, mentorat, dette, trahison) avec
intensité et réciprocité.

### Graphique de relations et chronologie
Graphe SVG interactif : personnages sur un cercle intérieur, lieux sur un cercle
extérieur, liens colorés par type et épaisseur selon l’intensité. Carte des lieux
éditable par glisser-déposer (positions persistées). Frise chronologique
horizontalisable, avec dates libres (« an 12 », « trois jours plus tard »),
événements de passé, de récit ou de projet, et lien vers un chapitre.

### Premier jet
Éditeur de chapitre avec sauvegarde automatique (frappe + filet de sécurité toutes
les 20 s), compteur de mots, objectif du chapitre, statut, point de vue et lieu.
**Mode sprint** (5/10/15/25 min) et **mode anti-autocensure** qui masque compteurs,
objectifs et analyses. Le temps et les mots sont enregistrés comme sessions, ce qui
alimente objectifs et **cartes de déblocage**.

L’assistant propose **trois gestes** : reformulation d’une sélection (sobre, rythmée,
sensorielle, voix active), aide à la cohérence (répétitions, phrases longues,
adverbes, filtres de perception, typographie des dialogues, mélange de temps), et
**extraction d’éléments** du chapitre vers les fiches du projet (personnages, lieux,
règles, événements) avec validation case par case et dédoublonnage.

### Relecture
Annotations liées au projet et à un chapitre, avec gravité (alerte/note/idée),
catégorie, statut résolu. Diagnostic de cohérence par chapitre (score et problèmes
localisés) et analyse approfondie via l’assistant si un fournisseur est configuré.

### Bêta-lecture et exports
Lecteurs avec statut, échéance et notes ; retours typés avec statut (nouveau, traité,
archivé) et compteurs par lecteur. Exports : **manuscrit TXT**, **manuscrit
Markdown**, **dossier de présentation** (accroche, résumé, structure, personnages,
lieux, points ouverts), **projet JSON** et **sauvegarde complète de l’atelier**.

### Objectifs d’écriture
Objectif quotidien et global, progression du manuscrit, graphique des 30 derniers
jours, série de jours consécutifs, historique des sessions (avec ajout et suppression
manuelle) et neuf cartes de déblocage à progression chiffrée.

### Assistant IA configurable
Moteur intégré hors ligne, Ollama, LM Studio, API personnalisée compatible OpenAI,
OpenAI/ChatGPT, Gemini, xAI Grok, Anthropic Claude et OpenRouter. Modèles suggérés
par fournisseur, **saisie libre** de tout identifiant, `openrouter/auto` proposé.
Test de connexion, température et jetons max. Les fournisseurs locaux n’envoient
rien à l’extérieur ; une mention explicite prévient quand un fournisseur distant est
actif.

### Aides intégrées
Boussole du débutant (huit étapes calculées depuis l’état réel du projet),
vision et architecture (proportions d’actes, cible de chapitres déduite de
l’objectif de mots), stratégies de déblocage de scène et rappels de confidentialité.

### Connexion privée
Page de connexion, compte unique, mot de passe haché (scrypt), **cookie HTTP-only
signé**, session expirant après **12 heures**, déconnexion, changement de mot de
passe invalidant les sessions. Toutes les pages métier et l’API sont protégées.

---

## Revue de code et refonte

La version précédente du dépôt ne correspondait pas au cahier des charges : le
backend Spring Boot déclarait Java 25 et Spring Boot 4.1.0 (versions inexistantes),
les DTO référencés (`Requests`, `Responses`) n’existaient pas, la couche LLM locale
visait un conteneur `llama-cpp` absent, et le front ne comportait ni connexion, ni
objectifs, ni relecture, ni bêta-lecture, ni exports, ni recherche. Aucun test.

| Constat | Correction |
| --- | --- |
| Backend non compilable (versions, DTO manquants, couches incohérentes) | backend Node.js/Express unique, modules explicites, aucune génération de code |
| Base SQLite + ORM pour un usage mono-utilisateur | état JSON atomique, sauvegarde = copie de fichier |
| Aucune authentification | compte unique, scrypt, cookie signé 12 h, limitation des tentatives |
| Aucune protection des API | middleware d’authentification sur tout `/api` sauf santé et connexion |
| Front en onglets non protégés, sans routage | espace de travail avec routes par hash, session, changement de projet |
| Exports absents | TXT, Markdown, dossier de présentation, projet JSON, sauvegarde/restauration |
| Objectifs et sessions absents | objectifs quotidiens/globaux, séries, historique, cartes de déblocage |
| Relecture et bêta-lecture absentes | annotations liées au chapitre, lecteurs, retours, statuts |
| `llm_config_test.json` dupliqué et config LLM incohérente | configuration unique, masquage de la clé, fournisseurs normalisés, moteur local par défaut |
| Front dépendant de `react-markdown-editor-lite` (éditeur lourd) | éditeur natif, autosave, sprint, extraction, sans dépendance superflue |
| Aucun test | 30 tests : unitaires, API de bout en bout, interface montée dans jsdom |
| CORS ouvert, erreurs non normalisées | en-têtes CSP, réponses `{error:{code,message}}`, pas de CORS |
| `docker-compose` incohérent (Java + llama.cpp + nginx) | un service applicatif, modèle local en profil optionnel |

**Bugs corrigés en cours de route** (tous détectés par les tests ajoutés) :

- route `GET /api/projects` interceptée par `/:projectId` → montage dédié du routeur ;
- boucle de rendu infinie sur la page Lieux (tableau recréé à chaque rendu) ;
- sauvegarde automatique qui réinitialisait le compteur de session ;
- moteur local produisant « Il y avait de silence » après suppression d’une béquille ;
- extraction confondant « rue Basse » ou « Halle » avec des personnages ;
- test de connexion du moteur intégré renvoyant un texte générique.

### Limites assumées

- Application **mono-utilisateur** : un compte, un atelier, pas de collaboration temps réel.
- Les sessions vivent en mémoire : un redémarrage du serveur déconnecte (les données restent).
- Le moteur intégré est un jeu d’heuristiques éditoriales, pas un modèle génératif.
- La recherche locale est un balayage linéaire (suffisant pour un manuscrit, pas pour une bibliothèque).
- Pas de génération d’EPUB/PDF (TXT, Markdown et dossier de présentation sont couverts).

---

## Structure du dépôt

```
StoryTeller/
├── app/                 application actuelle (Node.js + React) — voir app/README.md
│   ├── server/          API, authentification, persistance, assistant IA
│   ├── web/             front React/Vite
│   ├── test/            tests unitaires, API, interface
│   └── scripts/         création du compte
├── docker-compose.yml   atelier + Ollama optionnel
├── quickstart.sh/.bat
├── backend-java/        ancien backend Spring Boot (conservé comme archive, non maintenu)
└── frontend/            ancien front React (conservé comme archive, non maintenu)
```

Les dossiers `backend-java/` et `frontend/` ne sont plus utilisés ni construits. Ils
sont conservés pour l’historique ; `app/` est la seule application à lancer.

---

## Configuration de l’assistant

Dans **Réglages → Assistant IA** :

| Fournisseur | URL | Clé | Modèles proposés |
| --- | --- | --- | --- |
| Moteur intégré | — | — | hors ligne, déterministe |
| Ollama | `http://localhost:11434` | — | `llama3.1`, `mistral`, `phi3`, `qwen2.5`, `gemma2` |
| LM Studio | `http://localhost:1234/v1` | — | identifiant local libre |
| OpenAI | par défaut | requise | `gpt-4o-mini`, `gpt-4o`, `gpt-4.1-mini`, `o4-mini` |
| Anthropic | par défaut | requise | `claude-3-5-sonnet-latest`, `claude-3-5-haiku-latest` |
| Gemini | par défaut | requise | `gemini-2.0-flash`, `gemini-1.5-flash`, `gemini-1.5-pro` |
| xAI | par défaut | requise | `grok-2-latest`, `grok-beta` |
| OpenRouter | par défaut | requise | `openrouter/auto` et identifiants libres |
| API personnalisée | à saisir | optionnelle | identifiant libre (compatible `/chat/completions`) |

La clé est stockée côté serveur, jamais renvoyée au navigateur, jamais incluse dans
une sauvegarde.

---

## Données, sauvegarde, confidentialité

- Données dans `app/data/atelier.json` (mode `0600`) et comptes dans
  `app/data/auth.json`. Ces fichiers sont ignorés par Git.
- Sauvegarde : **Réglages → Données** ou `GET /api/backup` (sans les clés d’API).
- Restauration : dépôt du fichier JSON depuis les réglages (remplace l’atelier).
- Aucune télémétrie. Les seules requêtes sortantes possibles sont celles que vous
  déclenchez : fournisseur IA distant configuré, ou ouverture d’un moteur de
  recherche dans un onglet.

---

## Tests

```bash
npm test
```

30 tests couvrent les heuristiques d’écriture, la validation, l’authentification,
les parcours API complets (projets, chapitres, sessions, fiches, relecture,
bêta-lecture, assistant, exports, sauvegarde) et le montage réel de l’interface
(navigation, saisie, sauvegarde automatique). Voir `app/README.md`.
