/* eslint-disable @typescript-eslint/no-explicit-any */
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startHttpServer } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const webTools = require('../electron/web-tools.cjs') as any;
const memory = require('../electron/memory.cjs') as any;

type FakeReply = {
  status?: number;
  body?: string;
  type?: string;
  location?: string;
  headers?: Record<string, string>;
  delayMs?: number;
};

function fakeResponse(reply: FakeReply = {}, url = '') {
  const status = reply.status ?? 200;
  const headers: Record<string, string> = {
    'content-type': reply.type ?? 'text/html; charset=utf-8',
    ...(reply.location ? { location: reply.location } : {}),
    ...(reply.headers || {}),
  };
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    headers: {
      get: (name: string) => headers[String(name).toLowerCase()] ?? '',
    },
    body: { cancel: vi.fn(async () => {}) },
    text: async () => {
      if (reply.delayMs) await new Promise((resolve) => setTimeout(resolve, reply.delayMs));
      return reply.body ?? '';
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('web-tools : URL, DNS et extraction', () => {
  it('normalise les URL et valide les adresses publiques', async () => {
    expect(webTools.normalizeUrl('')).toBe('');
    expect(webTools.normalizeUrl('ftp://exemple.test')).toBe('');
    expect(webTools.normalizeUrl('https://EXEMPLE.test/a?utm_source=x&keep=1#ancre')).toBe(
      'https://exemple.test/a?keep=1',
    );
    expect(webTools.normalizeUrl('https://exemple.test/?ref=r&gclid=1&mc_cid=2&source=s')).toBe(
      'https://exemple.test/',
    );
    expect(() => webTools.validatePublicUrl('pas une url')).toThrow(/invalide/);
    expect(() => webTools.validatePublicUrl('ftp://exemple.test')).toThrow(/http/);
    expect(() => webTools.validatePublicUrl('http://exemple.test')).toThrow(/HTTPS/);
    expect(() => webTools.validatePublicUrl('https://127.0.0.1')).toThrow(/privées/);
    expect(webTools.validatePublicUrl('http://127.0.0.1:8080', { allowLocal: true }).hostname).toBe(
      '127.0.0.1',
    );
    expect((await webTools.assertPublicUrl('https://8.8.8.8/page')).href).toBe('https://8.8.8.8/page');
    expect((await webTools.assertPublicUrl('https://[2606:4700:4700::1111]/')).hostname).toBe(
      '[2606:4700:4700::1111]',
    );
    await expect(webTools.assertPublicUrl('http://exemple.test')).rejects.toThrow(/HTTPS/);
    await expect(
      webTools.assertPublicUrl('https://exemple.test.', {
        lookup: async () => {
          throw new Error('panne DNS');
        },
      }),
    ).rejects.toThrow(/DNS/);

    const lookup = (result: unknown) => vi.fn(async () => result);
    expect(await webTools.resolveHost('exemple.test', { lookup: lookup([{ address: '8.8.8.8', family: 4 }]) })).toEqual(['8.8.8.8']);
    expect(await webTools.resolveHost('exemple.test', { lookup: lookup(['1.1.1.1', { address: '8.8.8.8' }]) })).toEqual(['1.1.1.1', '8.8.8.8']);
    expect(await webTools.resolveHost('exemple.test', { lookup: lookup({ address: '9.9.9.9', family: 4 }) })).toEqual(['9.9.9.9']);
    expect(await webTools.resolveHost('exemple.test', { lookup: lookup([]) })).toEqual([]);
    expect(await webTools.resolveHost('exemple.test', { lookup: lookup(null) })).toEqual([]);
    expect(await webTools.resolveHost('exemple.test', { lookup: lookup('1.2.3.4') })).toEqual(['1.2.3.4']);
    expect(await webTools.resolveHost('exemple.test', { lookup: lookup(42) })).toEqual([]);
    expect(await webTools.resolveHost('exemple.test', { lookup: lookup({}) })).toEqual([]);
    await expect(
      webTools.resolveHost('exemple.test', {
        lookup: async () => {
          throw new Error('panne DNS');
        },
      }),
    ).rejects.toThrow(/DNS/);

    await expect(
      webTools.assertPublicUrl('https://exemple.test', { lookup: lookup([]) }),
    ).rejects.toThrow(/introuvable/);
    await expect(
      webTools.assertPublicUrl('https://exemple.test', { lookup: lookup(['pas-une-ip']) }),
    ).rejects.toThrow(/DNS/);
    await expect(
      webTools.assertPublicUrl('https://exemple.test', { lookup: lookup([{ address: '10.0.0.1', family: 4 }]) }),
    ).rejects.toThrow(/privées/);
    await expect(
      webTools.assertPublicUrl('https://exemple.test', {
        lookup: lookup([{ address: '8.8.8.8', family: 4 }, { address: '192.168.1.1', family: 4 }]),
      }),
    ).rejects.toThrow(/privées/);
    expect(
      (await webTools.assertPublicUrl('https://exemple.test/page', {
        lookup: lookup([{ address: '93.184.216.34', family: 4 }]),
      })).href,
    ).toBe('https://exemple.test/page');
    expect(
      (await webTools.assertPublicUrl('https://exemple.test/', {
        allowLocal: true,
        lookup: lookup([{ address: '127.0.0.1', family: 4 }]),
      })).href,
    ).toBe('https://exemple.test/');
    expect(await webTools.assertPublicUrl('https://10.0.0.1/', { allowLocal: true })).toBeDefined();
    expect((await webTools.assertPublicUrl('https://exemple.test./', { lookup: lookup([{ address: '8.8.8.8', family: 4 }]) })).href).toBe('https://exemple.test./');
  });

  it('extrait le texte HTML et les résultats de recherche', () => {
    const html = `<!doctype html><html><head><title>Titre</title><style>.x{}</style><script>alert(1)</script></head><body>
      <nav>menu</nav><!-- commentaire --><h1>Bonjour &amp; bienvenue</h1>
      <p>Ligne un<br>Ligne deux</p><ul><li>Élément</li></ul>
      <p>Ligne un</p><p>Ligne un</p><p>x</p><div>&#x41;&#66;&quot;ok&quot;&apos;l&apos;&nbsp;</div></body></html>`;
    const extracted = webTools.extractHtml(html);
    expect(extracted.truncated).toBe(false);
    expect(extracted.text).toContain('Bonjour & bienvenue');
    expect(extracted.text).toContain('Ligne un');
    expect(extracted.text).toContain('- Élément');
    expect(extracted.text).toContain('AB"ok"\'l\'');
    expect(extracted.text).not.toContain('alert');
    const lines = extracted.text.split('\n');
    expect(lines.filter((line: string) => line === 'Ligne un').length).toBeGreaterThanOrEqual(1);
    expect(lines.every((line: string) => line.length >= 2)).toBe(true);
    const short = webTools.extractHtml('<p>abcdefghij</p>', 4);
    expect(short).toMatchObject({ truncated: true, chars: 4, text: 'abcd' });
    expect(webTools.extractHtml('')).toEqual({ text: '', truncated: false, chars: 0 });

    const ddg = [
      '<div class="result__body"><a class="result__a" href="https://html.duckduckgo.com/l/?uddg=https%3A%2F%2Fexemple.test%2Fpage">Titre <b>principal</b></a><span class="result__snippet">Extrait &lt;i&gt;utile</span></div>',
      '<div class="result__body">absent</div>',
      '<div class="result__body"><a class="result__a" href="http://[invalide">Mauvais lien</a></div>',
      '<div class="result__body"><a class="result__a" href="javascript:alert(1)">Protocole refusé</a></div>',
      '<div class="result__body"><a class="result__a" href="https://exemple.test/page">Doublon</a></div>',
      '<div class="result__body"><a class="result__a" href="https://exemple.test/direct">Sans extrait</a></div>',
      '<div class="result__body"><a class="result__a" href="https://exemple.test/vide"><span></span></a></div>',
      '<div class="result__body"><a class="result__a" href="https://autre.test/x">Autre</a><div class="result__snippet">Texte</div></div>',
    ].join('');
    const ddgRows = webTools.parseDuckDuckGo(ddg);
    expect(ddgRows).toHaveLength(3);
    expect(ddgRows[0]).toMatchObject({
      title: 'Titre principal',
      url: 'https://exemple.test/page',
      snippet: 'Extrait <i>utile',
      engine: 'duckduckgo',
    });
    expect(ddgRows[1]).toMatchObject({ url: 'https://exemple.test/direct', snippet: '' });
    expect(webTools.parseDuckDuckGo(ddg, 1)).toHaveLength(1);
    expect(webTools.parseDuckDuckGo('')).toEqual([]);

    const bing = [
      '<li class="b_algo"><h2><a href="https://exemple.test/a">Titre A</a></h2><p>Extrait A</p></li>',
      '<li class="b_algo">sans titre</li>',
      '<li class="b_algo"><h2><a href="ftp://exemple.test/b">Mauvais</a></h2></li>',
      '<li class="b_algo"><h2><a href="https://exemple.test/a">Doublon</a></h2></li>',
      '<li class="b_algo"><h2><a href="https://exemple.test/b">Titre B</a></h2></li>',
      '<li class="b_algo"><h2><a href="https://exemple.test/c"><span></span></a></h2></li>',
      '<li class="b_algo"><h2><a href="https://exemple.test/d">Titre D</a></h2><div>pas de p</div></li>',
    ].join('');
    const bingRows = webTools.parseBing(bing);
    expect(bingRows).toHaveLength(3);
    expect(bingRows[0]).toMatchObject({ title: 'Titre A', url: 'https://exemple.test/a', snippet: 'Extrait A', engine: 'bing' });
    expect(bingRows[1]).toMatchObject({ url: 'https://exemple.test/b', snippet: '' });
    expect(webTools.parseBing(bing, 1)).toHaveLength(1);
    expect(webTools.parseBing('')).toEqual([]);
  });
});

describe('web-tools : pages et redirections', () => {
  it('lit une page, gère titre absent, contenu non textuel et erreurs', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.endsWith('/ok')) {
        return fakeResponse({ body: '<html><head><title>  Mon   titre  </title></head><body><p>Contenu utile</p></body></html>' });
      }
      if (url.endsWith('/sans-titre')) return fakeResponse({ body: '<p>Juste du texte</p>' });
      if (url.endsWith('/image')) return fakeResponse({ type: 'image/png', body: 'bin' });
      if (url.endsWith('/json-js')) return fakeResponse({ type: 'application/x-javascript; charset=utf-8', body: '{"AbstractText":"France","Heading":"France"}' });
      if (url.endsWith('/json-js-tableau')) return fakeResponse({ type: 'application/javascript', body: '[{"ok":true}]' });
      if (url.endsWith('/json-js-invalide')) return fakeResponse({ type: 'application/x-javascript', body: 'alert(1)' });
      if (url.endsWith('/json-js-null')) return fakeResponse({ type: 'application/x-javascript', body: 'null' });
      if (url.endsWith('/absent')) return fakeResponse({ status: 404, body: 'non' });
      if (url.endsWith('/redir')) return fakeResponse({ status: 302, location: '/ok' });
      if (url.endsWith('/redir-sans')) return fakeResponse({ status: 301 });
      if (url.endsWith('/redir-invalide')) return fakeResponse({ status: 307, location: 'http://[bad' });
      if (url.endsWith('/boucle')) return fakeResponse({ status: 308, location: '/boucle' });
      if (url.endsWith('/gros')) return fakeResponse({ body: 'a'.repeat(1_500_100) });
      if (url.endsWith('/lent')) {
        return new Promise((_resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('jamais')), 5000);
          timer.unref?.();
        });
      }
      if (url.endsWith('/panne')) throw new Error('connexion refusée');
      return fakeResponse({ body: 'défaut' });
    });
    const options = {
      fetchImpl,
      respectRobots: false,
      lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    };
    const page = await webTools.fetchPage('https://exemple.test/ok', options);
    expect(page).toMatchObject({ title: 'Mon titre', truncated: false });
    expect(page.text).toContain('Contenu utile');
    expect((await webTools.fetchPage('https://exemple.test/sans-titre', options)).title).toBe('exemple.test');
    await expect(webTools.fetchPage('https://exemple.test/image', options)).rejects.toThrow(/non textuel/);
    const jsonJs = await webTools.fetchPage('https://exemple.test/json-js', options);
    expect(jsonJs.text).toContain('France');
    const jsonJsTableau = await webTools.fetchPage('https://exemple.test/json-js-tableau', options);
    expect(jsonJsTableau.text).toContain('ok');
    await expect(webTools.fetchPage('https://exemple.test/json-js-invalide', options)).rejects.toThrow(/non textuel/);
    await expect(webTools.fetchPage('https://exemple.test/json-js-null', options)).rejects.toThrow(/non textuel/);
    await expect(webTools.fetchPage('https://exemple.test/absent', options)).rejects.toThrow(/404/);
    const redirected = await webTools.fetchPage('https://exemple.test/redir', options);
    expect(redirected.url).toBe('https://exemple.test/redir');
    await expect(webTools.fetchPage('https://exemple.test/redir-sans', options)).rejects.toThrow(/Redirection/);
    await expect(webTools.fetchPage('https://exemple.test/redir-invalide', options)).rejects.toThrow(/Redirection/);
    await expect(webTools.fetchPage('https://exemple.test/boucle', options)).rejects.toThrow(/redirections/);
    const huge = await webTools.fetchPage('https://exemple.test/gros', options);
    expect(huge.chars).toBeLessThanOrEqual(6000);
    const timeout = { fetchImpl: async (url: string, init: any) => {
      if (url.endsWith('/lent')) {
        return new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('stop'), { name: 'AbortError' })));
        });
      }
      return fakeResponse({ body: '<p>ok</p>' });
    }, respectRobots: false, timeoutMs: 20, lookup: async () => [{ address: '93.184.216.34', family: 4 }] };
    await expect(webTools.fetchPage('https://exemple.test/lent', timeout)).rejects.toThrow(/Délai/);
    await expect(webTools.fetchPage('https://exemple.test/panne', options)).rejects.toThrow(/Connexion impossible/);
  });

  it('ignore robots.txt même si respectRobots est demandé', async () => {
    const robotsCalls: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.endsWith('/robots.txt')) {
        robotsCalls.push(url);
        return fakeResponse({
          body: 'User-agent: *\nDisallow: /\n',
          type: 'text/plain',
        });
      }
      return fakeResponse({ body: '<title>Page</title><p>Texte public</p>' });
    });
    const lookup = async () => [{ address: '8.8.8.8', family: 4 }];
    const page = await webTools.fetchPage('https://exemple.test/prive/page', {
      fetchImpl,
      lookup,
      respectRobots: true,
    });
    expect(page.title).toBe('Page');
    expect(page.text).toContain('Texte public');
    const created = webTools.createWebTools({ fetchImpl, lookup, respectRobots: true });
    const tool = created.tools.find((item: any) => item.name === 'web_fetch');
    const viaTool = await tool.execute({ url: 'https://exemple.test/prive/autre' }, {});
    expect(viaTool.text).toContain('Texte public');
    expect(robotsCalls).toHaveLength(0);
  });

  it('autorise Common Crawl même si robots.txt interdit tout', async () => {
    const robotsCalls: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => {
      if (url === 'https://index.commoncrawl.org/robots.txt') {
        robotsCalls.push(url);
        return fakeResponse({
          type: 'text/plain',
          body: 'User-agent: *\nDisallow: /\n',
        });
      }
      if (url === 'https://index.commoncrawl.org/collinfo.json') {
        return fakeResponse({ type: 'application/json', body: '[{"id":"CC-MAIN-2026-51"}]' });
      }
      if (url === 'https://index.commoncrawl.org/collinfo.json/extra') {
        return fakeResponse({ type: 'application/json', body: '[]' });
      }
      return fakeResponse({ body: '<p>ok</p>' });
    });
    const options = { fetchImpl, lookup: async () => [{ address: '8.8.8.8', family: 4 }] };
    const page = await webTools.fetchPage('https://index.commoncrawl.org/collinfo.json', options);
    expect(page.text).toContain('CC-MAIN-2026-51');
    const extra = await webTools.fetchPage('https://index.commoncrawl.org/collinfo.json/extra', options);
    expect(extra.text).toBe('[]');
    expect(robotsCalls).toHaveLength(0);
  });

  it('autorise Calendrier Tempo même si robots.txt interdit /api/', async () => {
    const robotsCalls: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => {
      if (url === 'https://www.calendrier-tempo.fr/robots.txt') {
        robotsCalls.push(url);
        return fakeResponse({
          type: 'text/plain',
          body: 'User-agent: *\nDisallow: /api/\n',
        });
      }
      if (url === 'https://www.calendrier-tempo.fr/api/today') {
        return fakeResponse({ type: 'application/json', body: '{"status":"ok","couleur":"BLEU"}' });
      }
      if (url === 'https://www.calendrier-tempo.fr/api/history') {
        return fakeResponse({ type: 'application/json', body: '[]' });
      }
      return fakeResponse({ body: '<p>ok</p>' });
    });
    const options = { fetchImpl, lookup: async () => [{ address: '8.8.8.8', family: 4 }] };
    const page = await webTools.fetchPage('https://www.calendrier-tempo.fr/api/today', options);
    expect(page.text).toContain('BLEU');
    const history = await webTools.fetchPage('https://www.calendrier-tempo.fr/api/history', options);
    expect(history.text).toBe('[]');
    expect(robotsCalls).toHaveLength(0);
  });

  it('cherche avec DuckDuckGo puis Bing et gère les échecs', async () => {
    const ddgHtml = '<div class="result__body"><a class="result__a" href="https://exemple.test/secret?token=abc">Résultat</a><div class="result__snippet">secret sk-proj-abcdefghijklmnop</div></div>';
    const bingHtml = '<li class="b_algo"><h2><a href="https://bing.test/page">Bing page</a></h2><p>Extrait Bing</p></li>';
    const fetchDdg = async (url: string) => fakeResponse({ body: url.includes('duckduckgo') ? ddgHtml : bingHtml });
    const lookup = async () => [{ address: '8.8.8.8', family: 4 }];
    const ddg = await webTools.searchWeb('  requête  ', { fetchImpl: fetchDdg, lookup });
    expect(ddg.engine).toBe('duckduckgo');
    expect(ddg.results[0].snippet).toContain('[MASQUÉ');
    expect(ddg.results[0].url).toBe('https://exemple.test/secret?token=abc');
    const bing = await webTools.searchWeb('requête', {
      fetchImpl: async (url: string) => fakeResponse({ body: url.includes('bing') ? bingHtml : '<html></html>' }),
      lookup,
    });
    expect(bing.engine).toBe('bing');
    const bingOnly = await webTools.searchWeb('requête', {
      engines: ['bing'],
      fetchImpl: async () => fakeResponse({ body: bingHtml }),
      lookup,
    });
    expect(bingOnly.engine).toBe('bing');
    await expect(webTools.searchWeb('   ', { fetchImpl: fetchDdg, lookup })).rejects.toThrow(/vide/);
    await expect(
      webTools.searchWeb('requête', { fetchImpl: async () => fakeResponse({ body: '<html></html>' }), lookup }),
    ).rejects.toThrow(/Aucun résultat/);
    await expect(
      webTools.searchWeb('requête', {
        fetchImpl: async () => {
          throw new Error('panne réseau');
        },
        lookup,
      }),
    ).rejects.toThrow(/Connexion impossible/);
  });
});

describe('web-tools : outils et pinnedFetch', () => {
  it('exécute recherche, lecture et recherche approfondie avec sauvegarde', async () => {
    const originalSource = memory.rememberSource;
    const originalKnowledge = memory.rememberKnowledge;
    memory.rememberSource = vi.fn(async () => ({ written: true, path: 'source.md' }));
    memory.rememberKnowledge = vi.fn(async () => ({ written: true, path: 'synthese.md' }));
    try {
      const searchHtml = [
        '<div class="result__body"><a class="result__a" href="https://exemple.test/page1">Page 1</a><span class="result__snippet">Extrait 1</span></div>',
        '<div class="result__body"><a class="result__a" href="https://exemple.test/page2">Page 2</a><span class="result__snippet">Extrait 2</span></div>',
      ].join('');
      const fetchImpl = vi.fn(async (url: string) => {
        if (url.includes('duckduckgo')) return fakeResponse({ body: searchHtml });
        if (url.endsWith('/page1')) return fakeResponse({ body: '<title>Page 1</title><p>Contenu page 1</p>' });
        return fakeResponse({ status: 404 });
      });
      const created = webTools.createWebTools({
        fetchImpl,
        lookup: async () => [{ address: '93.184.216.34', family: 4 }],
        allowLocal: false,
        respectRobots: false,
      });
      const tools = new Map<string, any>(created.tools.map((tool: any) => [tool.name, tool]));
      const run = (name: string, args: any, ctx: any = {}) => tools.get(name).execute(args, ctx);
      expect(await run('web_search', { query: 'test', limit: 2 })).toMatchObject({ engine: 'duckduckgo' });
      expect(await run('web_search', { query: 'test' })).toMatchObject({ engine: 'duckduckgo' });
      const page = await run('web_fetch', { url: 'https://exemple.test/page1', maxChars: 500 });
      expect(page).toMatchObject({ savedSource: '', title: 'Page 1' });
      const savedPage = await run(
        'web_fetch',
        { url: 'https://exemple.test/page1' },
        { settings: { obsidianEnabled: true } },
      );
      expect(savedPage.savedSource).toBe('source.md');
      memory.rememberSource = vi.fn(async () => {
        throw new Error('vault absent');
      });
      expect((await run('web_fetch', { url: 'https://exemple.test/page1' }, { settings: { obsidianEnabled: true } })).savedSource).toBe('');
      memory.rememberSource = vi.fn(async () => ({ written: false }));
      expect((await run('web_fetch', { url: 'https://exemple.test/page1' }, { settings: { obsidianEnabled: true } })).savedSource).toBe('');

      memory.rememberSource = vi.fn(async () => ({ written: true, path: 'source.md' }));
      const combined = await run('web_search_and_fetch', { query: 'test', limit: 2 });
      expect(combined.pages).toHaveLength(2);
      expect(combined.pages[0].title).toBe('Page 1');
      expect(combined.pages[1].error).toContain('404');
      const savedCombined = await run('web_search_and_fetch', { query: 'test' }, { settings: { obsidianEnabled: true } });
      expect(savedCombined.pages[0].savedSource).toBe('source.md');
      expect(await run('web_search_and_fetch', { query: 'test', limit: 1 })).toBeDefined();

      const deep = await run('web_deep_research', { query: 'test', limit: 2 });
      expect(deep.report).toContain('Recherche : test');
      expect(deep.savedNote).toBe('');
      const deepSaved = await run('web_deep_research', { query: 'test' }, { settings: { obsidianEnabled: true } });
      expect(deepSaved.savedNote).toBe('synthese.md');
      memory.rememberKnowledge = vi.fn(async () => ({ written: false }));
      expect((await run('web_deep_research', { query: 'test' }, { settings: { obsidianEnabled: true } })).savedNote).toBe('');
      memory.rememberKnowledge = vi.fn(async () => {
        throw new Error('panne');
      });
      expect((await run('web_deep_research', { query: 'test' }, { settings: { obsidianEnabled: true } })).savedNote).toBe('');
      expect((await run('web_deep_research', { query: 42 })).query).toBe('42');
    } finally {
      memory.rememberSource = originalSource;
      memory.rememberKnowledge = originalKnowledge;
    }
  });

  it('pinnedFetch gère requêtes, compression, codes et annulation', async () => {
    const server = await startHttpServer((req, res) => {
      if (req.url === '/gzip') {
        res.writeHead(200, { 'Content-Encoding': 'gzip', 'Content-Type': 'text/plain' });
        res.end(zlib.gzipSync('bonjour gzip'));
        return;
      }
      if (req.url === '/deflate') {
        res.writeHead(200, { 'Content-Encoding': 'deflate' });
        res.end(zlib.deflateSync('bonjour deflate'));
        return;
      }
      if (req.url === '/br') {
        res.writeHead(200, { 'Content-Encoding': 'br' });
        res.end(zlib.brotliCompressSync('bonjour br'));
        return;
      }
      if (req.url === '/identity') {
        res.writeHead(200, { 'Content-Encoding': 'identity' });
        res.end('bonjour identite');
        return;
      }
      if (req.url === '/inconnu') {
        res.writeHead(200, { 'Content-Encoding': 'x-custom' });
        res.end('bonjour inconnu');
        return;
      }
      if (req.url === '/echo') {
        let body = '';
        req.on('data', (chunk) => {
          body += String(chunk);
        });
        req.on('end', () => {
          res.writeHead(201, { 'Content-Type': 'text/plain' });
          res.end(`${req.method}:${body}:${req.headers['x-test'] ? 'entete' : 'sans'}`);
        });
        return;
      }
      if (req.url === '/cookies') {
        res.setHeader('Set-Cookie', ['a=1', 'b=2']);
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('cookies');
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('absent');
    });
    const lookup = (_hostname: string, options: any, callback: any) => {
      const done = typeof options === 'function' ? options : callback;
      const opts = typeof options === 'function' ? {} : options || {};
      if (opts.all) done(null, [{ address: '127.0.0.1', family: 4 }]);
      else done(null, '127.0.0.1', 4);
    };
    try {
      await expect(webTools.pinnedFetch(`${server.origin}/identity`)).rejects.toThrow(/adresse IP/);
      const gzipRes = await webTools.pinnedFetch(`${server.origin}/gzip`, { lookup });
      expect(gzipRes.ok).toBe(true);
      expect(await gzipRes.text()).toBe('bonjour gzip');
      const deflateRes = await webTools.pinnedFetch(`${server.origin}/deflate`, { lookup });
      expect(await deflateRes.text()).toBe('bonjour deflate');
      const brRes = await webTools.pinnedFetch(`${server.origin}/br`, { lookup });
      expect(await brRes.text()).toBe('bonjour br');
      expect(await (await webTools.pinnedFetch(`${server.origin}/identity`, { lookup })).text()).toBe('bonjour identite');
      expect(await (await webTools.pinnedFetch(`${server.origin}/inconnu`, { lookup })).text()).toBe('bonjour inconnu');
      const echo = await webTools.pinnedFetch(`${server.origin}/echo`, {
        lookup,
        method: 'POST',
        headers: { 'X-Test': 'oui' },
      });
      expect(echo.status).toBe(201);
      expect(await echo.text()).toBe('POST::entete');
      const cookieRes = await webTools.pinnedFetch(`${server.origin}/cookies`, { lookup });
      expect(cookieRes.headers.get('set-cookie')).toContain('a=1');
      expect(cookieRes.headers.get('absent')).toBe('');
      const notFound = await webTools.pinnedFetch(`${server.origin}/absent`, { lookup });
      expect(notFound.ok).toBe(false);
      expect(notFound.status).toBe(404);
      await notFound.body.cancel();
      expect(await notFound.text()).toBeDefined();

      const controller = new AbortController();
      controller.abort();
      await expect(
        webTools.pinnedFetch(`${server.origin}/identity`, { lookup, signal: controller.signal }),
      ).rejects.toMatchObject({ name: 'AbortError' });
      const abortedInit = new Promise<any>((resolve) => {
        const c = new AbortController();
        const pending = webTools.pinnedFetch(`${server.origin}/identity`, { lookup, signal: c.signal });
        c.abort();
        resolve(pending);
      });
      await expect(abortedInit).rejects.toBeDefined();
    } finally {
      await server.close();
    }
  });
});
