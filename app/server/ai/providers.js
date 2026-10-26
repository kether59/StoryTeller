import { badGateway, badRequest } from '../utils/http.js'
import { integratedComplete } from './integrated.js'

/**
 * Fournisseurs d'assistant IA.
 *
 * `local: true` signifie que le manuscrit ne quitte pas la machine.
 * Tout fournisseur distant sans clé échoue avec un message explicite plutôt
 * que d'envoyer le texte dans le vide.
 */
export const PROVIDERS = {
  integrated: {
    label: 'Moteur intégré (100 % hors ligne)',
    local: true,
    needsKey: false,
    needsUrl: false,
    models: [],
  },
  ollama: {
    label: 'Ollama (local)',
    local: true,
    needsKey: false,
    needsUrl: true,
    defaultUrl: 'http://localhost:11434',
    models: ['llama3.1', 'mistral', 'phi3', 'qwen2.5', 'gemma2'],
  },
  lmstudio: {
    label: 'LM Studio (local)',
    local: true,
    needsKey: false,
    needsUrl: true,
    defaultUrl: 'http://localhost:1234/v1',
    models: ['local-model'],
  },
  openai: {
    label: 'OpenAI / ChatGPT',
    local: false,
    needsKey: true,
    needsUrl: false,
    defaultUrl: 'https://api.openai.com/v1',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'o4-mini'],
  },
  anthropic: {
    label: 'Anthropic Claude',
    local: false,
    needsKey: true,
    needsUrl: false,
    defaultUrl: 'https://api.anthropic.com/v1',
    models: ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'],
  },
  gemini: {
    label: 'Google Gemini',
    local: false,
    needsKey: true,
    needsUrl: false,
    defaultUrl: 'https://generativelanguage.googleapis.com/v1beta',
    models: ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'],
  },
  xai: {
    label: 'xAI Grok',
    local: false,
    needsKey: true,
    needsUrl: false,
    defaultUrl: 'https://api.x.ai/v1',
    models: ['grok-2-latest', 'grok-beta'],
  },
  openrouter: {
    label: 'OpenRouter',
    local: false,
    needsKey: true,
    needsUrl: false,
    defaultUrl: 'https://openrouter.ai/api/v1',
    models: ['openrouter/auto', 'anthropic/claude-3.5-sonnet', 'meta-llama/llama-3.1-70b-instruct'],
  },
  custom: {
    label: 'API personnalisée (compatible OpenAI)',
    local: false,
    needsKey: false,
    needsUrl: true,
    defaultUrl: '',
    models: [],
  },
}

export const PROVIDER_LIST = Object.entries(PROVIDERS).map(([id, meta]) => ({
  id,
  label: meta.label,
  local: meta.local,
  needsKey: meta.needsKey,
  needsUrl: meta.needsUrl,
  defaultUrl: meta.defaultUrl ?? '',
  models: meta.models ?? [],
}))

export const ASSISTANT_MODES = ['integrated', 'ollama', 'lmstudio', 'custom', 'openai', 'gemini', 'xai', 'anthropic', 'openrouter']

const MAX_REPLY_CHARS = 400_000

export function normaliseSettings(raw = {}) {
  const provider = ASSISTANT_MODES.includes(raw.provider) ? raw.provider : 'integrated'
  const meta = PROVIDERS[provider]
  return {
    provider,
    model: typeof raw.model === 'string' ? raw.model.trim().slice(0, 120) : '',
    baseUrl: typeof raw.baseUrl === 'string' ? raw.baseUrl.trim().slice(0, 300) : '',
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim().slice(0, 400) : '',
    temperature: clampNumber(raw.temperature, 0, 2, 0.8),
    maxTokens: Math.round(clampNumber(raw.maxTokens, 64, 8000, 1200)),
    local: meta.local,
  }
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function resolveUrl(settings, fallback) {
  const base = (settings.baseUrl || fallback || '').replace(/\/+$/, '')
  if (!base) throw badRequest("URL de l'API manquante.", 'missing_url')
  if (!/^https?:\/\//i.test(base)) throw badRequest("URL de l'API invalide (http ou https attendu).", 'invalid_url')
  return base
}

async function requestJson(url, init, timeoutMs = 120_000) {
  let response
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw badGateway("Le fournisseur IA n'a pas répondu à temps.", 'ai_timeout')
    }
    throw badGateway(
      `Impossible de joindre le fournisseur IA (${err?.message ?? 'réseau indisponible'}).`,
      'ai_unreachable'
    )
  }
  const text = await response.text()
  if (!response.ok) {
    let detail = text.slice(0, 500)
    try {
      const parsed = JSON.parse(text)
      detail = parsed?.error?.message ?? parsed?.message ?? detail
    } catch {
      /* texte brut */
    }
    if (response.status === 401 || response.status === 403) {
      throw badGateway('Clé API refusée par le fournisseur IA.', 'ai_unauthorized')
    }
    if (response.status === 429) {
      throw badGateway('Le fournisseur IA limite les requêtes. Réessayez plus tard.', 'ai_rate_limited')
    }
    throw badGateway(`Erreur du fournisseur IA (${response.status}) : ${detail}`, 'ai_error')
  }
  try {
    return JSON.parse(text)
  } catch {
    throw badGateway("Réponse illisible du fournisseur IA.", 'ai_bad_response')
  }
}

function pickText(content) {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part?.text ?? ''))
      .join('')
  }
  return ''
}

/** Appel générique : renvoie le texte produit. */
export async function complete(prompt, { settings, system, maxTokens } = {}) {
  const cfg = normaliseSettings(settings)
  const meta = PROVIDERS[cfg.provider]
  const tokens = Math.min(cfg.maxTokens, maxTokens ?? cfg.maxTokens)

  if (cfg.provider === 'integrated') {
    return integratedComplete(prompt, cfg)
  }

  if (!meta.local && !cfg.apiKey) {
    throw badRequest(
      `Le fournisseur ${meta.label} nécessite une clé API. Configurez-la ou utilisez un modèle local.`,
      'missing_api_key'
    )
  }

  let reply = ''

  if (cfg.provider === 'ollama') {
    const base = resolveUrl(cfg, meta.defaultUrl)
    const data = await requestJson(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: cfg.model || 'llama3.1',
        stream: false,
        options: { temperature: cfg.temperature, num_predict: tokens },
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
      }),
    })
    reply = data?.message?.content ?? ''
  } else if (cfg.provider === 'anthropic') {
    const base = resolveUrl(cfg, meta.defaultUrl)
    const data = await requestJson(`${base}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: cfg.model || 'claude-3-5-sonnet-latest',
        max_tokens: tokens,
        temperature: cfg.temperature,
        system: system || undefined,
        messages: [{ role: 'user', content: prompt }],
      }),
    })
    reply = pickText(data?.content)
  } else if (cfg.provider === 'gemini') {
    const base = resolveUrl(cfg, meta.defaultUrl)
    const model = cfg.model || 'gemini-2.0-flash'
    const data = await requestJson(
      `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: cfg.temperature, maxOutputTokens: tokens },
        }),
      }
    )
    reply = (data?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
  } else {
    // OpenAI, OpenRouter, xAI, LM Studio et API personnalisée : compatibles /chat/completions
    const base = resolveUrl(cfg, meta.defaultUrl)
    const headers = { 'Content-Type': 'application/json' }
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`
    if (cfg.provider === 'openrouter') {
      headers['HTTP-Referer'] = 'http://localhost'
      headers['X-Title'] = 'StoryTeller'
    }
    const data = await requestJson(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.model || (cfg.provider === 'openrouter' ? 'openrouter/auto' : 'gpt-4o-mini'),
        temperature: cfg.temperature,
        max_tokens: tokens,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
      }),
    })
    reply = pickText(data?.choices?.[0]?.message?.content)
  }

  if (typeof reply !== 'string' || !reply.trim()) {
    throw badGateway('Le fournisseur IA a renvoyé une réponse vide.', 'ai_empty')
  }
  return reply.trim().slice(0, MAX_REPLY_CHARS)
}

export async function testProvider(settings) {
  const cfg = normaliseSettings(settings)
  const meta = PROVIDERS[cfg.provider]
  const started = Date.now()
  if (cfg.provider === 'integrated') {
    return {
      ok: true,
      provider: 'integrated',
      label: meta.label,
      local: true,
      latencyMs: Date.now() - started,
      sample: 'Moteur local disponible, aucun réseau requis.',
    }
  }
  const reply = await complete('Réponds uniquement par le mot : prêt.', {
    settings: cfg,
    maxTokens: 24,
  })
  return {
    ok: true,
    provider: cfg.provider,
    label: meta.label,
    local: meta.local,
    latencyMs: Date.now() - started,
    sample: reply.slice(0, 120),
  }
}

export function describeProvider(provider) {
  return PROVIDERS[provider] ?? PROVIDERS.integrated
}
