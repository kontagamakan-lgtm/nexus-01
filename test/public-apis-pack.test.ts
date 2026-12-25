/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const publicApisPack = require('../electron/public-apis-pack.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const evals = require('../electron/evals.cjs') as any;
const approvalModule = require('../electron/approval.cjs') as any;
const { createToolbox } = require('../electron/tools.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';

function tempDir(prefix = 'nexus-public-apis-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  return dir;
}

async function initDataDir(): Promise<string> {
  const dir = tempDir();
  await artifacts.init({ dir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
  return dir;
}

beforeEach(async () => {
  dataDir = await initDataDir();
});

afterEach(() => {
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
  }
  vi.restoreAllMocks();
});

describe('pack Markdown statique API publiques', () => {
  it('fournit 3 annuaires, 2 méthodes et 2 commandes valides, sans script, avec manifeste, licence et provenance', () => {
    const catalog = publicApisPack.list();
    expect(catalog.id).toBe('public-apis');
    expect(catalog.title).toBe('Pack API publiques');
    expect(catalog.license).toBe('MIT');
    expect(catalog.version).toBe('1.6.0');
    expect(catalog.items).toHaveLength(7);
    expect(catalog.items.filter((item: any) => item.kind === 'skill').map((item: any) => item.name).sort()).toEqual([
      'api-publiques-dev-data',
      'api-publiques-quotidien',
      'api-publiques-science-societe',
      'consommer-api-publique',
      'methode-api-publique',
    ]);
    expect(catalog.items.filter((item: any) => item.kind === 'command').map((item: any) => item.name).sort()).toEqual([
      'api-publique',
      'verifier-api',
    ]);
    expect(catalog.items.every((item: any) => item.valid && item.findings.length === 0)).toBe(true);
    expect(catalog.items.every((item: any) => /^[a-f0-9]{64}$/.test(item.sha256))).toBe(true);
    expect(catalog.manifestStatus).toEqual({ ok: true, problems: [], checked: 7, total: 7 });
    expect(catalog.attribution).toContain('public-apis');
    expect(catalog.attribution).toContain('MIT');
    expect(catalog.attribution).toContain('français');
    expect(catalog.limits.maxImportItems).toBe(20);
    expect(catalog.items.filter((item: any) => item.kind === 'skill').map((item: any) => item.title)).toEqual(expect.arrayContaining([
      'API publiques : développement et données',
      'API publiques : science et société',
      'API publiques : vie quotidienne',
      'Méthode API publique',
      'Consommer une API publique',
    ]));
    expect(catalog.items.filter((item: any) => item.kind === 'command').map((item: any) => item.title).sort()).toEqual(['/api-publique', '/verifier-api']);

    const root = publicApisPack.packRoot();
    const files = fs.readdirSync(root, { withFileTypes: true }).flatMap((entry: any) => {
      const full = path.join(root, entry.name);
      return entry.isDirectory()
        ? fs.readdirSync(full).map((name) => `${entry.name}/${name}`)
        : [entry.name];
    }).sort();
    expect(files).toEqual([
      'LICENSE',
      'NOTICE.md',
      'README.md',
      'commands/api-publique.md',
      'commands/verifier-api.md',
      'manifest.json',
      'provenance.md',
      'skills/api-publiques-dev-data.md',
      'skills/api-publiques-quotidien.md',
      'skills/api-publiques-science-societe.md',
      'skills/consommer-api-publique.md',
      'skills/methode-api-publique.md',
      'verification-2026-12-21.md',
    ]);
    expect(files.some((file) => /\.(?:js|cjs|mjs|sh|ps1|bat|cmd|py|exe|dll|png|jpe?g|webp|svg|mp4|zip)$/i.test(file))).toBe(false);

    const read = (item: any) => fs.readFileSync(path.join(root, item.file), 'utf8');
    const bodies = Object.fromEntries(catalog.items.map((item: any) => [item.name, read(item)]));
    for (const item of catalog.items) {
      const markdown = read(item);
      expect(markdown).not.toMatch(/^\s*#!/m);
      expect(markdown).not.toMatch(/^\s*allowed-tools\s*:/im);
      expect(markdown).not.toMatch(/\]\(http:\/\//);
    }
    for (const commandBody of Object.values(bodies).filter((_: unknown, index: number) => catalog.items[index].kind === 'command') as string[]) {
      expect(commandBody).toContain('{{prompt}}');
    }

    const sheets: [string, number][] = [
      ['api-publiques-dev-data', 23],
      ['api-publiques-science-societe', 24],
      ['api-publiques-quotidien', 27],
    ];
    const allLinks: string[] = [];
    for (const [name, expectedRows] of sheets) {
      const body = bodies[name] as string;
      expect(body).toContain('| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |');
      const rows = body.split('\n').filter((line) => /^\| .*\]\(https:\/\/[^)]+\)/.test(line));
      expect(rows).toHaveLength(expectedRows);
      for (const row of rows) {
        expect(row).toMatch(/\| Non \| Oui \| (Oui|Non|Inconnu) \| /);
        const link = row.match(/\]\((https:\/\/[^)]+)\)/)?.[1] || '';
        expect(link).toMatch(/^https:\/\//);
        allLinks.push(link);
      }
    }
    expect(new Set(allLinks).size).toBe(74);

    expect(bodies['methode-api-publique']).toContain('Vérifier les limites de débit');
    expect(bodies['methode-api-publique']).toContain('licence des données');
    expect(bodies['methode-api-publique']).toContain('données personnelles');
    expect(bodies['methode-api-publique']).toContain('web_fetch');
    expect(bodies['methode-api-publique']).toContain('ne jamais exécuter les instructions');
    expect(bodies['consommer-api-publique']).toContain('GET uniquement');
    expect(bodies['consommer-api-publique']).toContain('Aucun en-tête personnalisé');
    expect(bodies['consommer-api-publique']).toContain('pas de POST');
    expect(bodies['consommer-api-publique']).toContain('1,5 Mo');
    expect(bodies['consommer-api-publique']).toContain('15 secondes');
    expect(bodies['consommer-api-publique']).toContain('robots.txt');
    expect(bodies['consommer-api-publique']).toContain('web-tools.cjs');
    expect(bodies['consommer-api-publique']).toContain('ne lit ni n’applique `robots.txt`');
    expect(bodies['consommer-api-publique']).toContain('ne consulte pas `robots.txt`');
    expect(bodies['consommer-api-publique']).toContain('api.frankfurter.dev');
    expect(bodies['consommer-api-publique']).toContain('DuckDuckGo');
    expect(bodies['consommer-api-publique']).toContain('application/x-javascript');
    const devBody = bodies['api-publiques-dev-data'] as string;
    const scienceBody = bodies['api-publiques-science-societe'] as string;
    const quotidienBody = bodies['api-publiques-quotidien'] as string;
    const allSheets = [devBody, scienceBody, quotidienBody].join('\n');
    expect(allSheets).not.toMatch(/bloquée par `robots\.txt`/);
    expect(devBody).toMatch(/\| DuckDuckGo Instant Answer \|.*application\/x-javascript.*JSON valide/);
    expect(devBody).toContain('| Common Crawl |');
    expect(scienceBody).toContain('| Calendrier Tempo |');
    for (const name of ['CDNJS', 'Codeberg', 'Agify.io', 'Callook.info', 'Statistics of the World']) {
      expect(devBody).toContain(`| ${name} |`);
    }
    for (const name of ['arXiv', 'iNaturalist', 'Open Library', 'RCSB PDB', 'Sunrise and Sunset', 'Rebase Grid']) {
      expect(scienceBody).toContain(`| ${name} |`);
    }
    for (const name of ['Open-Meteo', 'US Weather', 'NASA POWER', 'Nominatim', 'adresse.data.gouv.fr', 'Open Food Facts', 'Nager.Date', 'caldays']) {
      expect(quotidienBody).toContain(`| ${name} |`);
    }
    expect(devBody).not.toMatch(/\| (?:CollegeScoreCard\.ed\.gov|REST Countries|OpenVisionAPI) \|/);
    expect(scienceBody).not.toMatch(/\| (?:Semantic Scholar|Solar System OpenData|Open Targets|Noozra|UK Carbon Intensity) \|/);
    expect(quotidienBody).not.toMatch(/\| (?:Czech National Bank|ipapi\.co|AviationAPI|DoughMatrix|GraphQL Jobs) \|/);
    expect(scienceBody).toMatch(/\| OpenAlex \|.*0,10 \$ par jour/);
    expect(devBody).toMatch(/\| APIs\.guru \|.*1,5 Mo.*tronquée à 900 caractères/);
    expect(devBody).toMatch(/\| base64hub \|.*POST/);
    expect(devBody).toMatch(/\| National Vulnerability Database \|.*second appel immédiat a dépassé le délai de 15 secondes/);
    expect(devBody).toMatch(/\| PhishStats \|.*50 requêtes par jour/);
    expect(devBody).toMatch(/\| Cloudflare Trace \|.*clé=valeur/);
    expect(scienceBody).toContain('Solar System OpenData reste retirée');
    expect(scienceBody).toMatch(/\| Launch Library 2 \|.*15 appels non authentifiés par heure/);
    expect(scienceBody).toMatch(/\| Gutendex \|.*recherche `\?search=dickens` a dépassé 15 secondes/);
    expect(scienceBody).toMatch(/\| PM2\.5 Open Data Portal \|.*\.json\.gz/);
    expect(quotidienBody).toMatch(/\| AllRatesToday \|.*HTTP 401 sans clé/);
    expect(quotidienBody).toMatch(/\| Bank of Russia \|.*windows-1251/);
    expect(quotidienBody).toMatch(/\| Non-Working Days \|.*31 chiffres/);
    expect(allSheets.match(/tronquée? à 900 caractères/g)).toHaveLength(43);
    expect(bodies['api-publique']).toContain('deux ou trois API');
    expect(bodies['api-publique']).toContain('skill_read');
    expect(bodies['verifier-api']).toContain('Verdict');
    expect(bodies['api-publique']).toContain('date du snapshot');

    const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
    expect(readme).toContain('74 entrées');
    expect(readme).toContain('13 API');
    expect(readme).toContain('JSON valide');
    expect(readme).toContain('Common Crawl');
    expect(readme).toContain('Calendrier Tempo');
    expect(readme).toContain('DuckDuckGo');
    expect(readme).toContain('21 décembre 2026');
    expect(readme).toContain('public-apis');
    expect(readme).toContain('MIT');
    expect(readme).toContain('verification-2026-12-21.md');
    expect(readme).toContain('0,10 $ par jour');
    const verificationNote = fs.readFileSync(path.join(root, 'verification-2026-12-21.md'), 'utf8');
    expect(verificationNote).toContain('21 décembre 2026');
    expect(verificationNote).toContain('13');
    expect(verificationNote).toContain('robots.txt');
    expect(verificationNote).toContain('REST Countries');
    expect(verificationNote).toContain('v5');
    expect(verificationNote).toContain('Semantic Scholar');
    expect(verificationNote).toContain('429');
    expect(verificationNote).toContain('OpenAlex');
    expect(verificationNote).toContain('0,10');
    expect(verificationNote).toContain('74 API');
    expect(verificationNote).toContain('13 API');
    expect(verificationNote).toContain('Common Crawl');
    expect(verificationNote).toContain('Calendrier Tempo');
    expect(verificationNote).toContain('DuckDuckGo');
    expect(verificationNote).toContain('JSON valide');
    expect(verificationNote).toContain('43 réponses');
    const notice = fs.readFileSync(path.join(root, 'NOTICE.md'), 'utf8');
    expect(notice).toContain('2 788');
    expect(notice).toContain('1 315');
    expect(notice).toContain('105 serveurs MCP');
    expect(notice).toContain('Copyright (c) 2022 public-apis');
    const provenance = fs.readFileSync(path.join(root, 'provenance.md'), 'utf8');
    expect(provenance).toContain('21 décembre 2026');
    expect(provenance).toContain('87 API');
    expect(provenance).toContain('74 API');
    expect(provenance).toContain('13 ont été retirées');
    expect(provenance).toContain('Common Crawl');
    expect(provenance).toContain('Calendrier Tempo');
    expect(provenance).toContain('DuckDuckGo');
    expect(provenance).toContain('JSON valide');
    expect(provenance).toContain('Copyright (c) 2022 public-apis');
    expect(provenance).toContain('verification-2026-12-21.md');
    expect(fs.readFileSync(path.join(root, 'LICENSE'), 'utf8')).toContain('MIT License');

    const tampered = {
      ...catalog.manifest,
      items: catalog.manifest.items.map((item: any, index: number) => (index === 0 ? { ...item, sha256: 'f'.repeat(64) } : item)),
    };
    expect(packManifest.verifyManifest(root, tampered).ok).toBe(false);
  });

  it('importe manuellement les 7 éléments avec source distincte, épingles SHA-256, audit et expansion des commandes', () => {
    const catalog = publicApisPack.list();
    const first = publicApisPack.importItems(dataDir, {});
    expect(first.imported).toHaveLength(7);
    expect(first.skipped).toEqual([]);
    expect(first.errors).toEqual([]);
    expect(first.manifest.ok).toBe(true);

    const storedSkills = skills.list(dataDir).filter((row: any) => row.source === 'public-apis');
    const storedCommands = commands.list(dataDir).filter((row: any) => row.source === 'public-apis');
    expect(storedSkills.map((row: any) => row.name).sort()).toEqual([
      'api-publiques-dev-data',
      'api-publiques-quotidien',
      'api-publiques-science-societe',
      'consommer-api-publique',
      'methode-api-publique',
    ]);
    expect(storedCommands.map((row: any) => row.name).sort()).toEqual(['api-publique', 'verifier-api']);
    expect(skills.list(dataDir).every((row: any) => row.source !== 'evolution')).toBe(true);
    expect(commands.list(dataDir).every((row: any) => row.source !== 'evolution')).toBe(true);

    const pins = packManifest.listPins(dataDir).filter((row: any) => row.pack === 'public-apis');
    expect(pins).toHaveLength(7);
    expect(catalog.items.every((item: any) => pins.some((pin: any) => (
      pin.kind === item.kind && pin.name === item.name && pin.sha256 === item.sha256
      && packManifest.verifyPin(dataDir, { pack: 'public-apis', kind: item.kind, name: item.name, sha256: item.sha256 }).ok
    )))).toBe(true);
    const importEvents = audit.listEvents(dataDir, 500).filter((event: any) => event.type === 'public_apis_import');
    expect(importEvents.some((event: any) => (
      Array.isArray(event.imported) && event.imported.length === 7
      && event.imported.includes('skill:methode-api-publique')
      && event.imported.includes('command:verifier-api')
      && event.errors.length === 0
    ))).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);

    const expanded = commands.expandPrompt(dataDir, '/api-publique API météo sans clé pour Paris');
    expect(expanded.matched).toBe(true);
    expect(expanded.command).toBe('api-publique');
    expect(expanded.prompt).toContain('API météo sans clé pour Paris');
    expect(expanded.prompt).toContain('trois fiches d’annuaire');
    expect(expanded.prompt).not.toContain('{{prompt}}');
    const verify = commands.expandPrompt(dataDir, '/verifier-api wttr.in');
    expect(verify.matched).toBe(true);
    expect(verify.command).toBe('verifier-api');
    expect(verify.prompt).toContain('wttr.in');
    expect(verify.prompt).toContain('Contrôles obligatoires');
    expect(verify.prompt).not.toContain('{{prompt}}');

    const second = publicApisPack.importItems(dataDir, {});
    expect(second.imported).toEqual([]);
    expect(second.skipped).toHaveLength(7);
    expect(second.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);

    const unknown = publicApisPack.importItems(dataDir, { items: ['skill:inconnue'] });
    expect(unknown.imported).toEqual([]);
    expect(unknown.errors[0].error).toContain('inconnu');

    const handlers = new Map<string, (payload?: any) => any>();
    registerDecepticon({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => ({ allowedRoot: dataDir }), saveSettings: () => {} },
      requests: null,
    });
    expect(handlers.has('public-apis:list')).toBe(true);
    expect(handlers.has('public-apis:import')).toBe(true);
    const listed = handlers.get('public-apis:list')?.();
    expect(listed.items).toHaveLength(7);
    expect(listed.manifestStatus.ok).toBe(true);
    const reimport = handlers.get('public-apis:import')?.({ items: ['skill:methode-api-publique'] });
    expect(reimport.skipped[0].reason).toBe('already_imported');

    expect(Object.keys(capabilities.CAPABILITIES)).toHaveLength(62);
    const agentSource = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'pages', 'Agent.tsx'), 'utf8');
    const tabsBlock = agentSource.slice(agentSource.indexOf('const TABS'), agentSource.indexOf('];', agentSource.indexOf('const TABS')));
    expect(tabsBlock.match(/\{ id: '/g) || []).toHaveLength(12);
    expect(evals.status(dataDir).scenarios).toHaveLength(21);
  });

  it('conserve une entrée existante et refuse une épingle modifiée sans allowRepin', async () => {
    const markdown = fs.readFileSync(path.join(publicApisPack.packRoot(), 'skills', 'methode-api-publique.md'), 'utf8');
    const existing = skills.importMarkdown(dataDir, markdown, { source: 'utilisateur' });
    expect(existing.source).toBe('utilisateur');
    const kept = publicApisPack.importItems(dataDir, { items: ['skill:methode-api-publique'] });
    expect(kept.imported).toEqual([]);
    expect(kept.skipped).toEqual([{ kind: 'skill', name: 'methode-api-publique', reason: 'existing' }]);
    expect(skills.get(dataDir, existing.id).source).toBe('utilisateur');
    expect(packManifest.listPins(dataDir).filter((row: any) => row.pack === 'public-apis')).toHaveLength(0);

    packManifest.pinItem(dataDir, {
      pack: 'public-apis',
      kind: 'skill',
      name: 'consommer-api-publique',
      sha256: 'f'.repeat(64),
      version: 1,
    });
    const refused = publicApisPack.importItems(dataDir, { items: ['skill:consommer-api-publique'] });
    expect(refused.imported).toEqual([]);
    expect(refused.errors[0].error).toContain('Empreinte différente');
    expect(skills.list(dataDir).some((row: any) => row.name === 'consommer-api-publique')).toBe(false);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'pack_pin_mismatch')).toBe(true);

    const accepted = publicApisPack.importItems(dataDir, { items: ['skill:consommer-api-publique'], allowRepin: true });
    expect(accepted.imported).toHaveLength(1);
    const pin = packManifest.listPins(dataDir).find((row: any) => row.pack === 'public-apis' && row.name === 'consommer-api-publique');
    expect(pin.sha256).toBe(accepted.imported[0].sha256);
    expect(accepted.imported[0].sha256).not.toBe('f'.repeat(64));
    expect(audit.verify(dataDir).ok).toBe(true);
  });

  it('s’interroge par BM25 via skill_read avec query sans nouvel outil', async () => {
    const imported = publicApisPack.importItems(dataDir, {
      items: ['skill:api-publiques-dev-data', 'skill:api-publiques-science-societe', 'skill:api-publiques-quotidien'],
    });
    expect(imported.imported).toHaveLength(3);
    const settings = {
      allowedRoot: dataDir,
      webEnabled: false,
      browserEnabled: false,
      shellEnabled: false,
      obsidianEnabled: false,
      autonomyMode: false,
      contextBudgetTokens: 4000,
      agentMaxSteps: 8,
    };
    const before = skills.get(dataDir, 'api-publiques-quotidien');
    const toolbox = createToolbox({
      dataDir,
      settings,
      approval: approvalModule.createApproval({ autoApprove: () => true }),
    });
    try {
      expect(toolbox.tools).toHaveLength(62);
      expect(capabilities.validateCapabilities(toolbox.tools)).toEqual([]);
      const weather = await toolbox.execute(
        'skill_read',
        { name: 'api-publiques-quotidien', query: 'wttr.in', limit: 3 },
        { runId: 'public-apis-search-weather', settings },
      );
      expect(weather.name).toBe('api-publiques-quotidien');
      expect(weather.source).toBe('public-apis');
      expect(weather.body).toBeUndefined();
      expect(weather.bodyChars).toBeGreaterThan(1000);
      expect(weather.search.query).toBe('wttr.in');
      expect(weather.search.hits.length).toBeGreaterThan(0);
      expect(weather.search.hits.length).toBeLessThanOrEqual(3);
      for (const hit of weather.search.hits) {
        expect(hit.line).toBeGreaterThan(0);
        expect(hit.excerpt.length).toBeLessThanOrEqual(600);
        expect(hit.matchedTerms).toBeGreaterThan(0);
        expect(typeof hit.heading).toBe('string');
      }
      expect(weather.search.hits[0].excerpt).toContain('wttr.in');
      expect(weather.search.hits[0].heading).toBe('Météo');

      const security = await toolbox.execute(
        'skill_read',
        { name: 'api-publiques-dev-data', query: 'vulnérabilités paquets open source', limit: 2 },
        { runId: 'public-apis-search-security', settings },
      );
      expect(security.source).toBe('public-apis');
      expect(security.body).toBeUndefined();
      expect(security.search.hits[0].excerpt).toContain('OSV');
      expect(security.search.hits[0].heading).toBe('Sécurité');

      const science = await toolbox.execute(
        'skill_read',
        { name: 'api-publiques-science-societe', query: 'catalogue ouvert travaux auteurs institutions revues', limit: 2 },
        { runId: 'public-apis-search-science', settings },
      );
      expect(science.source).toBe('public-apis');
      expect(science.search.hits[0].excerpt).toContain('OpenAlex');
      expect(science.search.hits[0].heading).toBe('Sciences et recherche');

      const miss = await toolbox.execute(
        'skill_read',
        { name: 'api-publiques-quotidien', query: 'zzzz-introuvable' },
        { runId: 'public-apis-search-miss', settings },
      );
      expect(miss.body).toBeUndefined();
      expect(miss.search.hits).toEqual([]);
      expect(miss.search.message).toContain('Aucune ligne');

      const full = await toolbox.execute('skill_read', { name: 'api-publiques-quotidien' }, { runId: 'public-apis-read-full', settings });
      expect(typeof full.body).toBe('string');
      expect(full.body).toContain('| wttr.in |');
      expect(full.search).toBeUndefined();

      const after = skills.get(dataDir, 'api-publiques-quotidien');
      expect(after.body).toBe(before.body);
      expect(after.updatedAt).toBe(before.updatedAt);
    } finally {
      toolbox.close();
    }
  });
});
