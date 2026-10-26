#!/usr/bin/env node
/**
 * Première installation : crée le compte de l'atelier et vérifie l'environnement.
 *
 * Utilisation :
 *   npm run setup
 *   STORYTELLER_USER=ecrivain STORYTELLER_PASSWORD='phrase-secrete' npm run setup
 */
import { stdin, stdout } from 'node:process'
import readline from 'node:readline/promises'
import { createAccount, hasAccount } from '../server/auth.js'
import { flushNow } from '../server/store.js'
import { ensureDemoProject } from '../server/seed.js'
import { DATA_DIR, WEB_DIST } from '../server/config.js'
import fs from 'node:fs'
import path from 'node:path'

function promptHidden(question) {
  if (!stdin.isTTY) return null
  return new Promise((resolve) => {
    stdout.write(question)
    const wasRaw = stdin.isRaw
    stdin.setRawMode?.(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    let value = ''
    const onData = (char) => {
      if (char === '\u0003') {
        stdout.write('\n')
        process.exit(1)
      }
      if (char === '\r' || char === '\n') {
        stdin.setRawMode?.(wasRaw ?? false)
        stdin.pause()
        stdin.removeListener('data', onData)
        stdout.write('\n')
        resolve(value)
        return
      }
      if (char === '\u007f') {
        value = value.slice(0, -1)
        return
      }
      value += char
    }
    stdin.on('data', onData)
  })
}

async function main() {
  console.log('📖 StoryTeller — installation de l’atelier')
  console.log(`   Dossier de données : ${DATA_DIR}`)

  const major = Number(process.versions.node.split('.')[0])
  if (major < 20) {
    console.error('❌ Node.js 20 ou plus récent est requis.')
    process.exit(1)
  }

  if (!fs.existsSync(path.join(WEB_DIST, 'index.html'))) {
    console.log('ℹ️  Le front n’est pas encore compilé : lancez « npm run build » avant « npm start ».')
  }

  if (hasAccount()) {
    console.log('✓ Un compte existe déjà : rien à créer. Lancez « npm start ».')
    const project = ensureDemoProject()
    if (project) console.log(`✓ Projet de démonstration ajouté : ${project.title}`)
    return
  }

  if (!stdin.isTTY && (!process.env.STORYTELLER_USER || !process.env.STORYTELLER_PASSWORD)) {
    console.log('ℹ️  Terminal non interactif : définissez STORYTELLER_USER et STORYTELLER_PASSWORD,')
    console.log('   ou créez le compte depuis la page de connexion dans le navigateur.')
    return
  }

  const rl = readline.createInterface({ input: stdin, output: stdout })
  try {
    const username =
      process.env.STORYTELLER_USER ??
      (await rl.question('Identifiant (3 à 32 caractères, lettres/chiffres/._-) : '))
    let password = process.env.STORYTELLER_PASSWORD
    if (!password) {
      password = (await promptHidden('Mot de passe (8 caractères minimum, non affiché) : ')) ?? ''
      if (!password) password = await rl.question('Mot de passe (visible) : ')
      const confirmation = (await promptHidden('Confirmation : ')) ?? password
      if (confirmation !== password) throw new Error('Les deux mots de passe ne correspondent pas.')
    }

    const user = createAccount({ username, password: String(password) })
    ensureDemoProject()
    await flushNow()
    console.log(`✓ Compte « ${user.username} » créé, projet de démonstration ajouté.`)
    console.log('▶ Lancez maintenant : npm start')
    console.log('  Puis ouvrez http://localhost:5175')
  } finally {
    rl.close()
  }
}

main().catch((error) => {
  console.error(`❌ ${error.message}`)
  process.exit(1)
})
