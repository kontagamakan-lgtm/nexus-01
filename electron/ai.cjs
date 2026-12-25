const { AppError } = require('./errors.cjs');
const { createStreamGuard } = require('./stream-guard.cjs');
const security = require('./security.cjs');
const { log } = require('./logger.cjs');
const { createSseReader } = require('./sse.cjs');

const RETRY_DELAY_MS = 900;
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const MAX_CONTENT_CHARS = 200000;

/** Lit le corps de la reponse avec un plafond : un fournisseur ne peut pas saturer la memoire. */
async function readLimited(res, maxBytes) {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        throw new AppError('PROVIDER_TOO_LARGE', 'Réponse du fournisseur trop volumineuse.');
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return text;
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Flux deja ferme.
    }
  }
}

function endpoint(baseUrl, suffix) {
  return `${String(baseUrl).replace(/\/+$/, '')}${suffix}`;
}

function providerMessage(raw) {
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw);
    const message = parsed?.error?.message ?? parsed?.message;
    if (typeof message === 'string') return security.redactText(message).replace(/\s+/g, ' ').slice(0, 180);
  } catch {
    /* corps non JSON */
  }
  return security.redactText(String(raw)).replace(/\s+/g, ' ').slice(0, 180);
}

function httpError(status, raw) {
  const detail = providerMessage(raw);
  const suffix = detail ? ` ${detail}` : '';
  if (status === 401 || status === 403) {
    return new AppError('PROVIDER_AUTH', `Clé API refusée (${status}). Vérifiez la clé.${suffix}`);
  }
  if (status === 402) {
    return new AppError('PROVIDER_BILLING', `Crédit ou quota épuisé (402).${suffix}`);
  }
  if (status === 404) {
    return new AppError('PROVIDER_NOT_FOUND', `Modèle ou route introuvable (404).${suffix}`);
  }
  if (status === 429) {
    return new AppError('PROVIDER_QUOTA', `Quota ou débit dépassé (429). Réessayez plus tard.${suffix}`);
  }
  if (status >= 500) {
    return new AppError('PROVIDER_UNAVAILABLE', `Fournisseur indisponible (${status}).${suffix}`);
  }
  return new AppError('PROVIDER_ERROR', `Le fournisseur a refusé la requête (${status}).${suffix}`);
}

function isRetryable(err) {
  return ['PROVIDER_QUOTA', 'PROVIDER_UNAVAILABLE', 'PROVIDER_NETWORK'].includes(err?.code);
}

async function requestOnce({ url, apiKey, body, timeoutMs, signalLabel, signal }) {
  const controller = new AbortController();
  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', forwardAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const raw = await readLimited(res, MAX_RESPONSE_BYTES);
    if (!res.ok) throw httpError(res.status, raw);
    try {
      return JSON.parse(raw);
    } catch {
      throw new AppError('PROVIDER_BAD_JSON', 'Réponse illisible du fournisseur.');
    }
  } catch (err) {
    if (err?.name === 'AbortError') {
      if (signal?.aborted) {
        throw new AppError('RUN_CANCELLED', 'Requête arrêtée par vous.');
      }
      throw new AppError(
        'PROVIDER_TIMEOUT',
        `Délai dépassé (${Math.round(timeoutMs / 1000)} s) ${signalLabel || ''}`.trim(),
      );
    }
    if (err instanceof AppError) throw err;
    log.warn('Réseau indisponible', { url: security.redactText(url), message: security.redactText(err?.message) });
    throw new AppError(
      'PROVIDER_NETWORK',
      'Connexion impossible au fournisseur. Vérifiez l’adresse et le réseau.',
    );
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', forwardAbort);
  }
}

async function withRetry(args) {
  try {
    return await requestOnce(args);
  } catch (err) {
    if (!isRetryable(err)) throw err;
    // Avec un pool de clés, un 429 marque la clé épuisée et la rotation passe à la suivante.
    if (args.noQuotaRetry && err?.code === 'PROVIDER_QUOTA') throw err;
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    if (args.signal?.aborted) {
      throw new AppError('RUN_CANCELLED', 'Requête arrêtée par vous.');
    }
    return requestOnce(args);
  }
}

function textOf(message) {
  const content = message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part?.text ?? ''))
      .join('')
      .trim();
  }
  return '';
}

async function chat({
  baseUrl,
  apiKey,
  model,
  messages,
  temperature,
  maxTokens = 1400,
  timeoutMs,
  signal,
  noQuotaRetry = false,
}) {
  const started = Date.now();
  const data = await withRetry({
    url: endpoint(baseUrl, '/chat/completions'),
    apiKey,
    noQuotaRetry,
    timeoutMs,
    body: {
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
    },
    signalLabel: `pour ${model}`,
    signal,
  });

  const content = textOf(data?.choices?.[0]?.message);
  if (!content) {
    throw new AppError('PROVIDER_EMPTY', `Réponse vide de ${model}.`);
  }
  const tokens =
    Number(data?.usage?.total_tokens) ||
    Math.ceil(messages.reduce((sum, m) => sum + m.content.length, 0) / 4) +
      Math.ceil(content.length / 4);

  const latencyMs = Date.now() - started;
  return { content, tokens, latency_ms: latencyMs, transportMs: latencyMs, firstTokenMs: latencyMs };
}

/**
 * Appel en flux. Le texte arrive par onDelta. Si le fournisseur ignore stream:true,
 * la reponse complete est renvoyee en un seul morceau : l'interface ne casse pas.
 * Pas de nouvelle tentative : du texte a pu deja s'afficher.
 */
async function chatStream({
  baseUrl,
  apiKey,
  model,
  messages,
  temperature,
  topP,
  presencePenalty,
  frequencyPenalty,
  maxTokens = 1400,
  timeoutMs,
  onDelta,
  signal,
}) {
  const started = Date.now();
  const controller = new AbortController();
  let timer = null;
  let content = '';
  let cancelled = false;

  const onAbort = () => {
    cancelled = true;
    controller.abort();
  };
  if (signal) {
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  const arm = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), timeoutMs);
  };
  arm();
  let firstTokenMs = 0;
  let transportMs = 0;
  let gotFirst = false;
  const guard = createStreamGuard();
  const emitDelta = (raw, meta) => {
    const accepted = guard.push(raw, meta);
    if (!accepted) return;
    content += accepted;
    if (content.length > MAX_CONTENT_CHARS) {
      controller.abort();
      throw new AppError('PROVIDER_TOO_LARGE', 'Réponse du fournisseur trop longue.');
    }
    if (!gotFirst) {
      firstTokenMs = Date.now() - started;
      gotFirst = true;
    }
    arm();
    onDelta?.(accepted);
  };

  try {
    const res = await fetch(endpoint(baseUrl, '/chat/completions'), {
      method: 'POST',
      headers: {
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        ...(typeof topP === 'number' ? { top_p: topP } : {}),
        ...(typeof presencePenalty === 'number' ? { presence_penalty: presencePenalty } : {}),
        ...(typeof frequencyPenalty === 'number' ? { frequency_penalty: frequencyPenalty } : {}),
        max_tokens: maxTokens,
        stream: true,
      }),
      signal: controller.signal,
    });

    transportMs = Date.now() - started;
    if (!res.ok) {
      const raw = await readLimited(res, MAX_RESPONSE_BYTES).catch(() => '');
      throw httpError(res.status, raw);
    }

    const contentType = res.headers.get('content-type') || '';
    const isEventStream = contentType.includes('text/event-stream') && res.body;

    if (!isEventStream) {
      const raw = await readLimited(res, MAX_RESPONSE_BYTES);
      let data = null;
      try {
        data = JSON.parse(raw);
      } catch {
        data = null;
      }
      const text = textOf(data?.choices?.[0]?.message);
      if (!text) throw new AppError('PROVIDER_EMPTY', `Réponse vide de ${model}.`);
      content = '';
      if (!gotFirst) {
        firstTokenMs = Date.now() - started;
        gotFirst = true;
      }
      content = guard.push(text);
      if (content) onDelta?.(content);
    } else {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      const sse = createSseReader((payload, meta) => {
        let event;
        try {
          event = JSON.parse(payload);
        } catch {
          return;
        }
        const choice = event?.choices?.[0];
        const delta = choice?.delta?.content;
        if (typeof delta === 'string' && delta) {
          emitDelta(delta, meta);
          return;
        }
        const full = choice?.message?.content;
        if (typeof full === 'string' && full && !content) {
          emitDelta(full, meta);
        }
      });

      while (!sse.finished) {
        const { value, done } = await reader.read();
        if (done) break;
        sse.push(decoder.decode(value, { stream: true }));
      }
      // Un dernier saut de ligne traite une eventuelle ligne sans fin explicite.
      sse.push(`${decoder.decode()}\n`);
      const flushed = guard.flush();
      if (flushed) {
        content += flushed;
        if (!gotFirst) {
          firstTokenMs = Date.now() - started;
          gotFirst = true;
        }
        onDelta?.(flushed);
      }
      try {
        await reader.cancel();
      } catch {
        /* flux deja ferme */
      }
    }

    if (!content.trim()) {
      throw new AppError('PROVIDER_EMPTY', `Réponse vide de ${model}.`);
    }

    const inputChars = messages.reduce((sum, message) => sum + message.content.length, 0);
    return {
      content: content.trim(),
      tokens: Math.ceil((inputChars + content.length) / 4),
      latency_ms: Date.now() - started,
      transportMs: transportMs || Date.now() - started,
      firstTokenMs: firstTokenMs || 0,
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      const error = cancelled
        ? new AppError('RUN_CANCELLED', `Réponse de ${model} arrêtée par vous.`)
        : new AppError(
            'PROVIDER_TIMEOUT',
            `Délai dépassé (${Math.round(timeoutMs / 1000)} s) pour ${model}.`,
          );
      error.partial = content;
      throw error;
    }
    if (err instanceof AppError) {
      err.partial = content;
      throw err;
    }
    log.warn('Flux interrompu', { model, message: security.redactText(err?.message) });
    const error = new AppError(
      'PROVIDER_NETWORK',
      'Connexion interrompue avec le fournisseur.',
    );
    error.partial = content;
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

async function listModels({ baseUrl, apiKey, timeoutMs = 15000, noQuotaRetry = false }) {
  const data = await withRetry({
    url: endpoint(baseUrl, '/models'),
    apiKey,
    noQuotaRetry,
    timeoutMs,
    body: null,
  });
  const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
  return rows
    .map((row) => (typeof row === 'string' ? row : row?.id))
    .filter((id) => typeof id === 'string' && id.length > 0)
    .sort((a, b) => a.localeCompare(b));
}

module.exports = { chat, chatStream, listModels, endpoint, providerMessage };
