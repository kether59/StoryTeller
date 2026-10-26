#!/usr/bin/env bash
# StoryTeller — démarrage rapide (macOS / Linux)
set -euo pipefail

cd "$(dirname "$0")/app"

if ! command -v node >/dev/null 2>&1; then
  echo "❌ Node.js est requis (20 ou plus récent)." >&2
  exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "❌ Node.js 20+ est requis (version détectée : $(node -v))." >&2
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "📦 Installation des dépendances…"
  npm install
fi

if [ ! -f web/dist/index.html ]; then
  echo "🏗  Compilation du front…"
  npm run build
fi

echo "🔐 Vérification du compte de l’atelier…"
npm run setup

echo "🚀 Démarrage — http://localhost:5175"
npm start
