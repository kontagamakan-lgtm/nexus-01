const dns = require('node:dns');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const zlib = require('node:zlib');
const { ValidationError } = require('./errors.cjs');
const { redactText, redactValue } = require('./security.cjs');
const { isPrivateHost } = require('./paths.cjs');
const memory = require('./memory.cjs');

const MAX_PAGE_BYTES = 1500000;
const DEFAULT_TIMEOUT = 15000;
const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const robotoCache = new Map();

function decodeEntities(text) {
  return String(text || '')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function normalizeUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || '').trim());
  } catch {
    return '';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|gclid$|fbclid$|mc_|ref$|source$)/i.test(key)) url.searchParams.delete(key);
  }
  url.hostname = url.hostname.toLowerCase();
  return url.toString();
}

function validatePublicUrl(raw, options = {}) {
  let url;
  try {
    url = new URL(String(raw || '').trim());
  } catch {
    throw new ValidationError('Adresse web invalide.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ValidationError('Seules les adresses http et https sont acceptées.');
  }
  if (!options.allowLocal) {
    if (url.protocol !== 'https:') throw new ValidationError('HTTPS est obligatoire pour une page publique.');
    if (isPrivateHost(url.hostname)) throw new ValidationError('Les adresses locales ou privées sont refusées.');
  }
  return url;
}

async function resolveHost(hostname, options = {}) {
  const lookup = typeof options.lookup === 'function' ? options.lookup : dns.promises.lookup;
  let timer;
  try {
    const pending = Promise.resolve().then(() => lookup(hostname, { all: true, verbatim: true }));
    const timeout = new Promise((_resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error('DNS timeout')),
        Math.max(1000, Number(options.dnsTimeoutMs) || 5000),
      );
      if (typeof timer.unref === 'function') timer.unref();
    });
    const result = await Promise.race([pending, timeout]);
    const rows = Array.isArray(result) ? result : result ? [result] : [];
    return rows
      .map((row) => (typeof row === 'string' ? row : String(row?.address || '')))
      .filter(Boolean);
  } catch {
    throw new ValidationError('Impossible de vérifier l’adresse du site (DNS).');
  } finally {
    clearTimeout(timer);
  }
}

async function resolvePublicTarget(raw, options = {}) {
  const parsed = validatePublicUrl(raw, options);
  const host = parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!options.allowLocal && isPrivateHost(host)) {
    throw new ValidationError('Les adresses locales ou privées sont refusées.');
  }
  const literalFamily = net.isIP(host);
  if (literalFamily) {
    return { url: parsed, address: host, family: literalFamily };
  }
  const addresses = await resolveHost(host, options);
  if (addresses.length === 0) throw new ValidationError('Adresse du site introuvable.');
  if (addresses.some((address) => !net.isIP(address))) {
    throw new ValidationError('Impossible de vérifier l’adresse du site (DNS).');
  }
  if (!options.allowLocal && addresses.some((address) => isPrivateHost(address))) {
    throw new ValidationError('Les adresses locales ou privées sont refusées.');
  }
  const address = addresses[0];
  return { url: parsed, address, family: net.isIP(address) };
}

async function assertPublicUrl(raw, options = {}) {
  return (await resolvePublicTarget(raw, options)).url;
}

function extractHtml(html, maxChars = 6000) {
  let text = String(html || '');
  text = text.replace(/<(script|style|noscript|svg|template|header|footer|nav|aside|form)\b[\s\S]*?<\/\1>/gi, ' ');
  text = text.replace(/<!--[\s\S]*?-->/g, ' ');
  text = text.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr|h[1-6]|section|article|blockquote|pre)>/gi, '\n');
  text = text.replace(/<li\b[^>]*>/gi, '- ').replace(/<[^>]+>/g, ' ');
  text = decodeEntities(text);
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0);
  const compact = [];
  for (const line of lines) {
    if (line.length < 2) continue;
    if (compact[compact.length - 1] === line) continue;
    compact.push(line);
  }
  const result = compact.join('\n');
  const truncated = result.length > maxChars;
  return { text: truncated ? result.slice(0, maxChars) : result, truncated, chars: Math.min(result.length, maxChars) };
}

function parseDuckDuckGo(html, limit = 6) {
  const input = String(html || '');
  const rows = [];
  const blocks = input.split(/class="[^"]*result__body[^"]*"/i).slice(1);
  const anchorRe = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i;
  const snippetRe = /class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/i;
  for (const block of blocks) {
    if (rows.length >= limit) break;
    const anchor = block.match(anchorRe);
    if (!anchor) continue;
    let href = decodeEntities(anchor[1]);
    try {
      const parsed = new URL(href, 'https://duckduckgo.com');
      const target = parsed.searchParams.get('uddg');
      href = target ? decodeURIComponent(target) : parsed.toString();
    } catch {
      continue;
    }
    const url = normalizeUrl(href);
    if (!url) continue;
    const snippetMatch = block.match(snippetRe);
    const title = extractHtml(anchor[2], 200).text.replace(/\s+/g, ' ').trim();
    const snippet = snippetMatch ? extractHtml(snippetMatch[1], 300).text.replace(/\s+/g, ' ').trim() : '';
    if (title && !rows.some((row) => row.url === url)) rows.push({ title, url, snippet, engine: 'duckduckgo' });
  }
  return rows;
}

function parseBing(html, limit = 6) {
  const input = String(html || '');
  const rows = [];
  for (const block of input.split(/<li class="b_algo"/i).slice(1)) {
    if (rows.length >= limit) break;
    const anchor = block.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!anchor) continue;
    const url = normalizeUrl(decodeEntities(anchor[1]));
    if (!url) continue;
    const title = extractHtml(anchor[2], 200).text.replace(/\s+/g, ' ').trim();
    const snippetMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const snippet = snippetMatch ? extractHtml(snippetMatch[1], 300).text.replace(/\s+/g, ' ').trim() : '';
    if (title && !rows.some((row) => row.url === url)) rows.push({ title, url, snippet, engine: 'bing' });
  }
  return rows;
}

function redirectTarget(res, base) {
  const status = Number(res?.status) || 0;
  if (!REDIRECT_STATUSES.has(status)) return '';
  const location = res?.headers?.get?.('location') || '';
  if (!location) throw new ValidationError('Redirection invalide.');
  try {
    return new URL(location, base).toString();
  } catch {
    throw new ValidationError('Redirection invalide.');
  }
}

function pinnedLookup(address, family) {
  return (_hostname, options, callback) => {
    let lookupOptions = options;
    let done = callback;
    if (typeof lookupOptions === 'function') {
      done = lookupOptions;
      lookupOptions = {};
    }
    if (typeof done !== 'function') return;
    if (lookupOptions && lookupOptions.all) done(null, [{ address, family }]);
    else done(null, address, family);
  };
}

function headerValue(headers, name) {
  const value = headers?.[String(name || '').toLowerCase()];
  if (Array.isArray(value)) return value.join(', ');
  return value === undefined ? '' : String(value);
}

function decodedStream(res) {
  const encoding = String(res.headers?.['content-encoding'] || '').trim().toLowerCase();
  if (!encoding || encoding === 'identity') return res;
  if (encoding === 'gzip' || encoding === 'x-gzip') return res.pipe(zlib.createGunzip());
  if (encoding === 'deflate') return res.pipe(zlib.createInflate());
  if (encoding === 'br') return res.pipe(zlib.createBrotliDecompress());
  return res;
}

async function pinnedFetch(rawUrl, init = {}) {
  const parsed = new URL(String(rawUrl));
  if (typeof init.lookup !== 'function') {
    throw new ValidationError('Connexion refusée : adresse IP vérifiée manquante.');
  }
  const transport = parsed.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = transport.request(
      parsed,
      {
        method: init.method || 'GET',
        headers: {
          'Accept-Encoding': 'identity',
          ...(init.headers || {}),
        },
        signal: init.signal,
        lookup: init.lookup,
        ...(init.ca ? { ca: init.ca } : {}),
        agent: false,
      },
      (res) => {
        const status = Number(res.statusCode) || 0;
        resolve({
          ok: status >= 200 && status < 300,
          status,
          headers: { get: (name) => headerValue(res.headers, name) },
          body: {
            cancel: () => {
              res.destroy();
              return Promise.resolve();
            },
          },
          text: () =>
            new Promise((resolveText, rejectText) => {
              let stream;
              try {
                stream = decodedStream(res);
              } catch (err) {
                rejectText(err);
                return;
              }
              const chunks = [];
              let total = 0;
              let settled = false;
              function cleanup() {
                if (init.signal) init.signal.removeEventListener('abort', onAbort);
                res.off('error', onError);
                res.off('aborted', onAborted);
                if (stream !== res) stream.off('error', onError);
              }
              function finish(err) {
                if (settled) return;
                settled = true;
                cleanup();
                if (err) rejectText(err);
                else resolveText(Buffer.concat(chunks).toString('utf8'));
              }
              function onError(err) {
                finish(err);
              }
              function onAborted() {
                const err = new Error('Réponse interrompue.');
                if (init.signal?.aborted) err.name = 'AbortError';
                finish(err);
              }
              function onAbort() {
                const err = new Error('Requête annulée.');
                err.name = 'AbortError';
                finish(err);
                res.destroy();
                if (stream !== res) stream.destroy();
              }
              res.on('error', onError);
              res.on('aborted', onAborted);
              if (stream !== res) stream.on('error', onError);
              if (init.signal) {
                if (init.signal.aborted) {
                  onAbort();
                  return;
                }
                init.signal.addEventListener('abort', onAbort, { once: true });
              }
              stream.on('data', (chunk) => {
                if (settled) return;
                const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
                const limit = MAX_PAGE_BYTES * 4;
                const remaining = limit - total;
                if (remaining <= 0) return;
                if (buf.length >= remaining) {
                  chunks.push(buf.subarray(0, remaining));
                  finish();
                  stream.destroy();
                  res.destroy();
                  return;
                }
                chunks.push(buf);
                total += buf.length;
              });
              stream.on('end', () => finish());
              stream.on('close', () => {
                if (!settled && !stream.readableEnded) finish(new Error('Flux interrompu.'));
              });
            }),
        });
      },
    );
    req.on('error', (err) => {
      if (init.signal?.aborted) {
        reject(Object.assign(new Error('Requête annulée.'), { name: 'AbortError' }));
      } else {
        reject(err);
      }
    });
    req.end();
  });
}

function guardTarget(checked) {
  if (checked instanceof URL) return { url: checked, lookup: null };
  if (checked && typeof checked === 'object' && checked.url) {
    const url = checked.url instanceof URL ? checked.url : new URL(String(checked.url));
    const lookup =
      checked.address && checked.family
        ? pinnedLookup(checked.address, checked.family)
        : null;
    return { url, lookup };
  }
  return { url: new URL(String(checked)), lookup: null };
}

function discardResponse(res) {
  try {
    const body = res?.body;
    if (body && typeof body.cancel === 'function') Promise.resolve(body.cancel()).catch(() => {});
  } catch {
    /* corps de redirection déjà ignoré */
  }
}

async function fetchText(fetchImpl, url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT);
  const guard =
    typeof options.guard === 'function'
      ? options.guard
      : (raw) => {
          let parsed;
          try {
            parsed = new URL(String(raw || '').trim());
          } catch {
            throw new ValidationError('Adresse web invalide.');
          }
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw new ValidationError('Adresse web invalide.');
          }
          return parsed;
        };
  try {
    let current = String(url || '');
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const checked = guardTarget(await guard(current));
      const target = checked.url.toString();
      const res = await fetchImpl(target, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        ...(checked.lookup ? { lookup: checked.lookup } : {}),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) NEXUS-01/1.1',
          Accept: 'text/html,application/xhtml+xml,text/plain,application/json;q=0.8,*/*;q=0.1',
          'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.6',
        },
      });
      const next = redirectTarget(res, target);
      if (next) {
        discardResponse(res);
        if (hop === MAX_REDIRECTS) throw new ValidationError('Trop de redirections.');
        current = next;
        continue;
      }
      if (!res.ok) {
        discardResponse(res);
        throw new ValidationError(`Le site a répondu ${res.status}.`);
      }
      const type = res.headers?.get?.('content-type') || '';
      if (type && !/text\/|json|xml|html/i.test(type)) {
        discardResponse(res);
        throwsNotText(type);
      }
      const raw = await res.text();
      if (raw.length > MAX_PAGE_BYTES) return raw.slice(0, MAX_PAGE_BYTES);
      return raw;
    }
    throw new ValidationError('Trop de redirections.');
  } catch (err) {
    if (err?.name === 'AbortError') throw new ValidationError('Délai dépassé pour cette page.');
    if (err instanceof ValidationError) throw err;
    throw new ValidationError('Connexion impossible à cette page.');
  } finally {
    clearTimeout(timer);
  }
}

function throwsNotText(type) {
  throw new ValidationError(`Contenu non textuel refusé (${type.slice(0, 60)}).`);
}

async function robotsAllows(fetchImpl, url, options = {}) {
  if (options.respectRobots === false) return true;
  try {
    const parsed = new URL(url);
    const key = parsed.origin;
    let rules = robotoCache.get(key);
    if (!rules) {
      const raw = await fetchText(fetchImpl, `${parsed.origin}/robots.txt`, {
        timeoutMs: 4000,
        guard: options.guard,
      });
      rules = [];
      let applies = false;
      for (const line of raw.split(/\r?\n/)) {
        const clean = line.replace(/#.*$/, '').trim();
        if (!clean) continue;
        const [rawKey, ...rest] = clean.split(':');
        const value = rest.join(':').trim();
        const field = String(rawKey || '').toLowerCase();
        if (field === 'user-agent') applies = value === '*';
        else if (applies && field === 'disallow' && value) rules.push(value);
      }
      robotoCache.set(key, rules);
    }
    const pathAndQuery = `${parsed.pathname}${parsed.search}`;
    return !rules.some((prefix) => pathAndQuery.startsWith(prefix));
  } catch {
    return true;
  }
}

async function searchWeb(query, options = {}) {
  const q = String(query || '').trim().slice(0, 300);
  if (!q) throw new ValidationError('La recherche web est vide.');
  const fetchImpl = options.fetchImpl || pinnedFetch;
  const limit = Math.max(1, Math.min(10, Number(options.limit) || 6));
  const engines = options.engines || ['duckduckgo', 'bing'];
  const guard = async (raw) => resolvePublicTarget(raw, options);
  let lastError = null;
  for (const engine of engines) {
    try {
      const url = engine === 'bing'
        ? `https://www.bing.com/search?q=${encodeURIComponent(q)}&setlang=fr`
        : `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}&kl=fr-fr`;
      const html = await fetchText(fetchImpl, url, { ...options, guard });
      const rows = engine === 'bing' ? parseBing(html, limit) : parseDuckDuckGo(html, limit);
      const hits = rows.filter((row) => normalizeUrl(row.url)).slice(0, limit).map((row) => ({ ...row, url: normalizeUrl(row.url), snippet: redactText(row.snippet) }));
      if (hits.length > 0) return { query: q, engine, results: hits };
      lastError = new ValidationError(`Aucun résultat ${engine}.`);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof ValidationError ? lastError : new ValidationError('Recherche web indisponible.');
}

async function fetchPage(rawUrl, options = {}) {
  const url = validatePublicUrl(rawUrl, options).toString();
  const fetchImpl = options.fetchImpl || pinnedFetch;
  const guard = async (raw) => resolvePublicTarget(raw, options);
  if (!(await robotsAllows(fetchImpl, url, { ...options, guard }))) {
    throw new ValidationError('Cette page est interdite par robots.txt.');
  }
  const raw = await fetchText(fetchImpl, url, { ...options, guard });
  const maxChars = Math.max(500, Math.min(20000, Number(options.maxChars) || 6000));
  const extracted = extractHtml(raw, maxChars);
  let title = '';
  const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch) title = decodeEntities(titleMatch[1]).replace(/\s+/g, ' ').trim().slice(0, 160);
  return { url, title: title || new URL(url).hostname, text: redactText(extracted.text), chars: extracted.chars || extracted.text.length, truncated: extracted.truncated };
}

function createWebTools(options = {}) {
  const fetchImpl = options.fetchImpl || pinnedFetch;
  const shared = {
    fetchImpl,
    respectRobots: options.respectRobots,
    allowLocal: options.allowLocal,
    lookup: options.lookup,
  };

  async function autoSaveSource(ctx, page, kind = 'web') {
    if (!ctx?.settings?.obsidianEnabled) return null;
    try {
      const saved = await memory.rememberSource(ctx.settings, {
        title: page.title || page.url || page.query || 'Source',
        url: page.url || '',
        content: page.text || page.report || '',
        kind,
      });
      return saved?.written ? saved.path : null;
    } catch {
      return null;
    }
  }

  const tools = [
    {
      name: 'web_search',
      description: 'Cherche des pages web publiques (DuckDuckGo, puis Bing en secours).',
      parameters: {
        type: 'object', additionalProperties: false, required: ['query'],
        properties: { query: { type: 'string', maxLength: 300 }, limit: { type: 'integer', minimum: 1, maximum: 10 } },
      },
      readOnly: true, dangerous: false, sensitive: false, network: true, replay: true, scope: 'web',
      async execute(args) {
        return searchWeb(args.query, { ...shared, limit: args.limit || 6 });
      },
    },
    {
      name: 'web_fetch',
      description: 'Lit une page web publique et extrait son texte principal.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['url'],
        properties: { url: { type: 'string', maxLength: 1000 }, maxChars: { type: 'integer', minimum: 500, maximum: 20000 } },
      },
      readOnly: true, dangerous: false, sensitive: false, network: true, replay: true, scope: 'web',
      async execute(args, ctx) {
        const page = await fetchPage(args.url, { ...shared, maxChars: args.maxChars });
        const saved = await autoSaveSource(ctx, page);
        return { ...page, savedSource: saved || '' };
      },
    },
    {
      name: 'web_search_and_fetch',
      description: 'Cherche sur le web puis lit les pages les plus pertinentes.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['query'],
        properties: { query: { type: 'string', maxLength: 300 }, limit: { type: 'integer', minimum: 1, maximum: 6 } },
      },
      readOnly: true, dangerous: false, sensitive: false, network: true, replay: true, scope: 'web',
      async execute(args, ctx) {
        const search = await searchWeb(args.query, { ...shared, limit: args.limit || 4 });
        const pages = [];
        for (const hit of search.results.slice(0, Math.min(3, search.results.length))) {
          try {
            const page = await fetchPage(hit.url, { ...shared, maxChars: 2500 });
            const saved = await autoSaveSource(ctx, { ...page, title: hit.title || page.title });
            pages.push({ ...page, title: hit.title || page.title, savedSource: saved || '' });
          } catch (err) {
            pages.push({ url: hit.url, title: hit.title, error: err?.message || 'Lecture impossible.' });
          }
        }
        return { query: search.query, engine: search.engine, results: search.results, pages };
      },
    },
    {
      name: 'web_deep_research',
      description: 'Prépare un rapport Markdown sourcé à partir de plusieurs pages web.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['query'],
        properties: { query: { type: 'string', maxLength: 300 }, limit: { type: 'integer', minimum: 2, maximum: 6 } },
      },
      readOnly: true, dangerous: false, sensitive: false, network: true, replay: true, scope: 'web',
      async execute(args, ctx) {
        const query = String(args.query || '').trim();
        const search = await searchWeb(query, { ...shared, limit: args.limit || 5 });
        const pages = [];
        for (const hit of search.results.slice(0, Math.min(5, search.results.length))) {
          try {
            const page = await fetchPage(hit.url, { ...shared, maxChars: 2200 });
            pages.push({ url: hit.url, title: hit.title || page.title, text: page.text, ok: true });
          } catch (err) {
            pages.push({ url: hit.url, title: hit.title, text: '', error: err?.message || 'Lecture impossible.', ok: false });
          }
        }
        const sections = pages
          .filter((page) => page.ok && page.text)
          .map((page, index) => `## Source ${index + 1} : ${page.title}\n${page.url}\n\n${page.text.slice(0, 1200)}`);
        const sources = search.results.map((hit) => `- [${hit.title}](${hit.url})`).join('\n');
        const report = redactText([
          `# Recherche : ${query}`,
          '',
          `Moteur : ${search.engine}. ${pages.filter((page) => page.ok).length} page(s) lue(s).`,
          '',
          ...sections,
          '',
          '## Sources',
          '',
          sources,
        ].join('\n'));
        let savedNote = '';
        if (ctx?.settings?.obsidianEnabled) {
          try {
            const saved = await memory.rememberKnowledge(ctx.settings, {
              title: `Recherche - ${query.slice(0, 70)}`,
              body: report.slice(0, 10000),
              tags: ['recherche', 'web'],
              source: 'web_deep_research',
            });
            savedNote = saved?.written ? saved.path : '';
          } catch {
            savedNote = '';
          }
        }
        return { query, engine: search.engine, sources: search.results, pages: pages.map((page) => ({ url: page.url, title: page.title, ok: page.ok, chars: page.text.length, error: page.error || '' })), report: report.slice(0, 12000), savedNote };
      },
    },
  ];

  return { tools };
}

module.exports = { createWebTools, searchWeb, fetchPage, extractHtml, parseDuckDuckGo, parseBing, normalizeUrl, validatePublicUrl, assertPublicUrl, resolveHost, pinnedFetch, redactValue };
