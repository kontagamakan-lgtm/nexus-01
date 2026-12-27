import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const validate = require('../electron/validate.cjs') as {
  clampNumber: (value: unknown, min: number, max: number, fallback: number) => number;
  cleanString: (value: unknown, maxLength: number) => string;
  createModelInput: (input: Record<string, unknown>) => Record<string, unknown>;
  updateModelInput: (input: Record<string, unknown>) => Record<string, unknown>;
  assertUrl: (value: string) => string;
  assertPrompt: (value: string, label?: string) => string;
  assertSpecialty: (value: string) => string;
  assertStatus: (value: unknown) => string | undefined;
  assertApiKey: (value: unknown) => string;
  settingsPatch: (input: Record<string, unknown>) => Record<string, unknown>;
  providersPatch: (input: unknown) => Array<Record<string, unknown>>;
  cleanMcpServers: (input: unknown) => string;
};

describe('clampNumber', () => {
  it('borne les valeurs hors limites', () => {
    expect(validate.clampNumber(9, 0.1, 3, 1)).toBe(3);
    expect(validate.clampNumber(-4, 0.1, 3, 1)).toBe(0.1);
  });

  it('revient à la valeur par défaut si la valeur est illisible', () => {
    expect(validate.clampNumber('abc', 0.1, 3, 1)).toBe(1);
    expect(validate.clampNumber(undefined, 0.1, 3, 0.7)).toBe(0.7);
  });

  it('arrondit au centième', () => {
    expect(validate.clampNumber(0.123456, 0.1, 3, 1)).toBe(0.12);
  });
});

describe('createModelInput', () => {
  it('nettoie les textes et applique les valeurs par défaut', () => {
    const model = validate.createModelInput({
      name: '  GPT   test ',
      provider: ' OpenAI ',
      api_model: 'gpt-4o-mini',
    });
    expect(model.name).toBe('GPT test');
    expect(model.provider).toBe('OpenAI');
    expect(model.specialty).toBe('general');
    expect(model.temperature).toBe(0.7);
  });

  it('borne la température', () => {
    const model = validate.createModelInput({
      name: 'A',
      provider: 'B',
      api_model: 'c',
      temperature: 9,
    });
    expect(model.temperature).toBe(1.5);
  });

  it('refuse un nom vide', () => {
    expect(() =>
      validate.createModelInput({ name: '   ', provider: 'B', api_model: 'c' }),
    ).toThrow(/obligatoire/);
  });

  it('refuse un identifiant de modèle vide', () => {
    expect(() => validate.createModelInput({ name: 'A', provider: 'B' })).toThrow(/obligatoire/);
  });
});

describe('updateModelInput', () => {
  it('ignore les champs inconnus et borne le poids', () => {
    const patch = validate.updateModelInput({
      weight: 99,
      tasks_completed: 500,
      id: 'pirate',
      status: 'active',
    });
    expect(patch.weight).toBe(3);
    expect(patch).not.toHaveProperty('tasks_completed');
    expect(patch).not.toHaveProperty('id');
    expect(patch.status).toBe('active');
  });

  it('refuse un statut inconnu', () => {
    expect(() => validate.updateModelInput({ status: 'pirate' })).toThrow(/Statut/);
  });
});

describe('assertUrl', () => {
  it('accepte HTTPS et retire la barre finale', () => {
    expect(validate.assertUrl('https://api.openai.com/v1/')).toBe('https://api.openai.com/v1');
  });

  it('accepte HTTP seulement en local', () => {
    expect(validate.assertUrl('http://127.0.0.1:11434/v1')).toBe('http://127.0.0.1:11434/v1');
    expect(validate.assertUrl('http://[::1]:11434/v1/')).toBe('http://[::1]:11434/v1');
    expect(() => validate.assertUrl('http://exemple.com/v1')).toThrow(/localhost/);
    expect(() => validate.assertUrl('http://[::2]:11434/v1')).toThrow(/localhost/);
  });

  it('refuse les schémas dangereux', () => {
    expect(() => validate.assertUrl('file:///c:/secret')).toThrow(/https/);
  });
});

describe('assertPrompt', () => {
  it('refuse un texte vide', () => {
    expect(() => validate.assertPrompt('   ')).toThrow(/obligatoire/);
  });

  it('refuse un texte trop long', () => {
    expect(() => validate.assertPrompt('a'.repeat(8001))).toThrow(/dépasse/);
  });

  it('nettoie les espaces autour', () => {
    expect(validate.assertPrompt('  bonjour  ')).toBe('bonjour');
    expect(() => validate.assertPrompt(42 as unknown as string)).toThrow(/obligatoire/);
  });
});

describe('settingsPatch', () => {
  it('accepte une taille de cerveau valide', () => {
    expect(validate.settingsPatch({ brainLimitMb: 1024 }).brainLimitMb).toBe(1024);
    expect(validate.settingsPatch({ brainLimitMb: '500' }).brainLimitMb).toBe(500);
  });

  it('refuse une taille de cerveau invalide', () => {
    expect(() => validate.settingsPatch({ brainLimitMb: 0 })).toThrow(/cerveau/);
    expect(() => validate.settingsPatch({ brainLimitMb: 2000000 })).toThrow(/cerveau/);
    expect(() => validate.settingsPatch({ brainLimitMb: 'abc' })).toThrow(/cerveau/);
  });

  it('nettoie les champs texte, booléens et numériques', () => {
    const patch = validate.settingsPatch({
      baseUrl: 'https://exemple.test/v1/',
      apiKey: '  cle-test  ',
      judgeModel: 'juge-modele',
      judgePassThreshold: '65',
      autoJudge: 1,
      maxParallel: 99,
      timeoutMs: 1,
      dailyCallLimit: -5,
      dailyTokenLimit: 999999999,
      expertMode: true,
      obsidianEnabled: true,
      obsidianVault: '  C:\\vault-test  ',
      obsidianPrompted: 1,
      brainLimitMb: 512.4,
      webEnabled: true,
      browserEnabled: false,
      shellEnabled: true,
      evolutionEnabled: true,
      notifyDesktop: true,
      autonomyMode: true,
      autonomyAllowDangerous: true,
      magnitudeAutoStart: false,
      scultaEnabled: true,
      scultaPrintEnabled: true,
      contextControlEnabled: true,
      suggestionsEnabled: false,
      scultaUnit: ' MM ',
      scultaPrinter: ' Bambu_X1 ',
      scultaMaterial: 'PLA ',
      magnitudeBaseUrl: '',
      magnitudeRemoteKey: ' cle-distante ',
      clearMagnitudeKey: true,
      magnitudePinnedVersion: 'v1.2.3+build ok!',
      agentModel: '  modele-agent  ',
      agentMaxSteps: 12,
      contextBudgetTokens: 4000,
      evolutionMaxCyclesPerDay: 2,
      autonomyMaxCyclesPerDay: 7,
      weeklyBudgetUsd: 12.34567,
      monthlyBudgetUsd: 100,
      priceInputPerM: 1.5,
      priceOutputPerM: 3,
    });
    expect(patch).toMatchObject({
      baseUrl: 'https://exemple.test/v1',
      apiKey: 'cle-test',
      judgeModel: 'juge-modele',
      judgePassThreshold: 65,
      autoJudge: true,
      maxParallel: 6,
      timeoutMs: 5000,
      dailyCallLimit: 0,
      dailyTokenLimit: 50000000,
      expertMode: true,
      obsidianEnabled: true,
      obsidianVault: 'C:\\vault-test',
      obsidianPrompted: true,
      brainLimitMb: 512,
      webEnabled: true,
      browserEnabled: false,
      shellEnabled: true,
      evolutionEnabled: true,
      notifyDesktop: true,
      autonomyMode: true,
      autonomyAllowDangerous: true,
      magnitudeAutoStart: false,
      scultaEnabled: true,
      scultaPrintEnabled: true,
      contextControlEnabled: true,
      suggestionsEnabled: false,
      scultaUnit: 'mm',
      scultaPrinter: 'Bambu_X1',
      scultaMaterial: 'PLA',
      magnitudeBaseUrl: 'http://127.0.0.1:10100/inference/v1',
      magnitudeRemoteKey: 'cle-distante',
      clearMagnitudeKey: true,
      magnitudePinnedVersion: 'v1.2.3+buildok',
      agentModel: 'modele-agent',
      agentMaxSteps: 12,
      contextBudgetTokens: 4000,
      evolutionMaxCyclesPerDay: 2,
      autonomyMaxCyclesPerDay: 7,
      weeklyBudgetUsd: 12.3457,
      monthlyBudgetUsd: 100,
      priceInputPerM: 1.5,
      priceOutputPerM: 3,
    });
    expect(validate.settingsPatch({ maxParallel: 'abc', timeoutMs: 'x' })).toMatchObject({
      maxParallel: 3,
      timeoutMs: 60000,
    });
    expect(validate.settingsPatch({ scultaPrinter: '', scultaMaterial: 5 })).toMatchObject({
      scultaPrinter: '',
      scultaMaterial: '',
    });
  });

  it('normalise les champs spéciaux et refuse les valeurs invalides', () => {
    expect(validate.settingsPatch({ judgeModel: 42 })).toEqual({ judgeModel: '' });
    expect(validate.settingsPatch({ obsidianVault: 'relatif/vault' })).toEqual({ obsidianVault: '' });
    expect(validate.settingsPatch({ obsidianVault: 42 })).toEqual({ obsidianVault: '' });
    expect(validate.settingsPatch({ magnitudeBaseUrl: 'https://mag.test/inference/v1/' })).toEqual({
      magnitudeBaseUrl: 'https://mag.test/inference/v1',
    });
    expect(validate.settingsPatch({ magnitudeRemoteKey: '' })).toEqual({
      magnitudeRemoteKey: '',
      clearMagnitudeKey: false,
    });
    expect(validate.settingsPatch({ magnitudePinnedVersion: 42 })).toEqual({ magnitudePinnedVersion: '' });
    expect(validate.settingsPatch({ agentModel: 42 })).toEqual({ agentModel: '' });
    expect(validate.settingsPatch({ allowedRoot: '' })).toEqual({ allowedRoot: '' });
    expect(() => validate.settingsPatch({ allowedRoot: path.parse(process.cwd()).root })).toThrow(/invalide/);
    expect(() => validate.settingsPatch({ allowedRoot: 'x:y' })).toThrow();
    expect(() => validate.settingsPatch({ scultaUnit: 'km' })).toThrow(/Unité/);
    expect(() => validate.settingsPatch({ scultaUnit: 42 })).toThrow(/Unité/);
    expect(() => validate.settingsPatch({ scultaPrinter: 'bad/name' })).toThrow(/Profil/);
    expect(() => validate.settingsPatch({ judgePassThreshold: -1 })).toThrow(/seuil/);
    expect(() => validate.settingsPatch({ judgePassThreshold: 101 })).toThrow(/seuil/);
    expect(() => validate.settingsPatch({ judgePassThreshold: 50.5 })).toThrow(/seuil/);
    expect(() => validate.settingsPatch({ judgePassThreshold: 'abc' })).toThrow(/seuil/);
    expect(validate.settingsPatch({ judgePassThreshold: 0 }).judgePassThreshold).toBe(0);
    expect(validate.settingsPatch({ judgePassThreshold: 100 }).judgePassThreshold).toBe(100);
    expect(() => validate.settingsPatch({ agentMaxSteps: 1 })).toThrow(/entier/);
    expect(() => validate.settingsPatch({ agentMaxSteps: 2.5 })).toThrow(/entier/);
    expect(() => validate.settingsPatch({ agentMaxSteps: 'abc' })).toThrow(/entier/);
    expect(() => validate.settingsPatch({ contextBudgetTokens: 999999 })).toThrow(/entier/);
    expect(validate.settingsPatch({ autonomyMaxCyclesPerDay: 1000 }).autonomyMaxCyclesPerDay).toBe(1000);
    expect(validate.settingsPatch({ evolutionMaxCyclesPerDay: 1000 }).evolutionMaxCyclesPerDay).toBe(1000);
    expect(() => validate.settingsPatch({ autonomyMaxCyclesPerDay: 1001 })).toThrow(/entier/);
    expect(() => validate.settingsPatch({ evolutionMaxCyclesPerDay: 1001 })).toThrow(/entier/);
    expect(() => validate.settingsPatch({ weeklyBudgetUsd: -1 })).toThrow(/nombre/);
    expect(() => validate.settingsPatch({ priceOutputPerM: 'abc' })).toThrow(/nombre/);
  });

  it('valide le dossier autorisé avec le système de fichiers', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-validate-'));
    try {
      const file = path.join(dir, 'fichier.txt');
      fs.writeFileSync(file, 'x');
      expect(validate.settingsPatch({ allowedRoot: `  ${dir}  ` }).allowedRoot).toBe(path.resolve(dir));
      expect(() => validate.settingsPatch({ allowedRoot: path.join(dir, 'absent') })).toThrow(/introuvable/);
      expect(() => validate.settingsPatch({ allowedRoot: file })).toThrow(/pas un dossier/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('déduplique et valide les domaines navigateur', () => {
    const patch = validate.settingsPatch({
      browserAllowedDomains: ['HTTPS://Exemple.test/path', '*.exemple.test', ' autre.test. ', '', 'exemple.test'],
    });
    expect(patch.browserAllowedDomains).toBe('exemple.test,autre.test');
    expect(
      validate.settingsPatch({ browserAllowedDomains: `a.test, b.test;c.test\n*.d.test` }).browserAllowedDomains,
    ).toBe('a.test,b.test,c.test,d.test');
    expect(validate.settingsPatch({ browserAllowedDomains: ['*'] }).browserAllowedDomains).toBe('*');
    expect(validate.settingsPatch({ browserAllowedDomains: '*, exemple.test' }).browserAllowedDomains).toBe('*,exemple.test');
    expect(() => validate.settingsPatch({ browserAllowedDomains: ['bad domain'] })).toThrow(/Domaine/);
    expect(() => validate.settingsPatch({ browserAllowedDomains: ['a..b'] })).toThrow(/Domaine/);
    const many = Array.from({ length: 40 }, (_, index) => `d${index}.test`);
    expect(String(validate.settingsPatch({ browserAllowedDomains: many }).browserAllowedDomains).split(',')).toHaveLength(30);
  });
});

describe('clés, modèles et fournisseurs', () => {
  it('nettoie les chaînes et valide les clés API', () => {
    expect(validate.cleanString(42, 10)).toBe('');
    expect(validate.cleanString('  a   b  ', 3)).toBe('a b');
    expect(validate.assertApiKey('')).toBe('');
    expect(validate.assertApiKey('  cle  ')).toBe('cle');
    expect(() => validate.assertApiKey(42)).toThrow(/invalide/);
    expect(() => validate.assertApiKey('a'.repeat(401))).toThrow(/longue/);
    expect(() => validate.assertApiKey('a b')).toThrow(/espace/);
  });

  it('valide les spécialités, statuts et mises à jour de modèle', () => {
    expect(validate.assertSpecialty('inconnue')).toBe('general');
    expect(validate.assertSpecialty('code')).toBe('code');
    expect(validate.assertStatus(undefined)).toBeUndefined();
    expect(validate.assertStatus('inactive')).toBe('inactive');
    const patch = validate.updateModelInput({
      name: ' Nom ',
      provider: ' Fournisseur ',
      api_model: ' modele ',
      specialty: 'math',
      status: 'quarantine',
      weight: 'x',
      temperature: 9,
    });
    expect(patch).toEqual({
      name: 'Nom',
      provider: 'Fournisseur',
      api_model: 'modele',
      specialty: 'math',
      status: 'quarantine',
      weight: 1,
      temperature: 1.5,
    });
    expect(validate.updateModelInput({})).toEqual({});
    expect(() => validate.updateModelInput({ name: ' ' })).toThrow(/obligatoire/);
    expect(() => validate.updateModelInput({ provider: '' })).toThrow(/obligatoire/);
    expect(() => validate.updateModelInput({ api_model: '' })).toThrow(/obligatoire/);
    expect(validate.createModelInput({
      name: 'A', provider: 'B', api_model: 'c', specialty: 'analyse', temperature: 'abc',
    })).toMatchObject({ specialty: 'analyse', temperature: 0.7 });
    expect(() => validate.createModelInput({ name: 'A', api_model: 'c' })).toThrow(/fournisseur/);
  });

  it('refuse les URL invalides et accepte les variantes locales', () => {
    expect(() => validate.assertUrl('')).toThrow(/obligatoire/);
    expect(() => validate.assertUrl('pas une url')).toThrow(/invalide/);
    expect(() => validate.assertUrl(42 as unknown as string)).toThrow(/obligatoire/);
    expect(validate.assertUrl('http://localhost:11434/v1')).toBe('http://localhost:11434/v1');
    expect(validate.assertUrl('http://exemple.test/inference/v1')).toBe('http://exemple.test/inference/v1');
    expect(validate.assertUrl('http://127.0.0.1/inference/v1')).toBe('http://127.0.0.1/inference/v1');
  });

  it('normalise les fournisseurs de secours', () => {
    expect(validate.providersPatch([
      { id: 'ok-1', name: '  Un  ', baseUrl: 'https://a.test/', model: 'm1', priceInputPerM: '1.5', priceOutputPerM: 2, apiKey: ' k ', local: true, clearKey: true, enabled: false },
      { id: 'id interdit', baseUrl: '', priceInputPerM: '', priceOutputPerM: null },
    ])).toEqual([
      { id: 'ok-1', name: 'Un', baseUrl: 'https://a.test', model: 'm1', enabled: false, local: true, priceInputPerM: 1.5, priceOutputPerM: 2, apiKey: 'k', clearKey: true },
      { id: '', name: 'Fournisseur 2', baseUrl: '', model: '', enabled: true, clearKey: false },
    ]);
    const many = Array.from({ length: 10 }, (_, index) => ({ name: `F${index}` }));
    expect(validate.providersPatch(many)).toHaveLength(8);
    expect(() => validate.providersPatch('non')).toThrow(/Liste/);
    expect(() => validate.providersPatch([null])).toThrow(/Fournisseur/);
    expect(() => validate.providersPatch([[]])).toThrow(/Fournisseur/);
    expect(() => validate.providersPatch([{ baseUrl: 'ftp://x' }])).toThrow(/https/);
    expect(() => validate.providersPatch([{ priceInputPerM: -1 }])).toThrow(/nombre/);
    expect(() => validate.providersPatch([{ priceOutputPerM: 5000 }])).toThrow(/nombre/);
  });

  it('valide la configuration des serveurs MCP', () => {
    expect(validate.cleanMcpServers('   ')).toBe('[]');
    expect(() => validate.cleanMcpServers('x'.repeat(8001))).toThrow(/longue/);
    expect(() => validate.cleanMcpServers('{bad')).toThrow(/JSON/);
    expect(() => validate.cleanMcpServers({})).toThrow(/liste/);
    expect(() => validate.cleanMcpServers(Array.from({ length: 6 }, () => ({})))).toThrow(/5 serveurs/);
    expect(() => validate.cleanMcpServers([null])).toThrow(/serveur invalide/);
    expect(() => validate.cleanMcpServers([{ name: 'a', command: 'node', extra: 1 }])).toThrow(/champ inconnu/);
    expect(() => validate.cleanMcpServers([{ name: 'BAD NAME', command: 'node' }])).toThrow(/nom de serveur/);
    expect(() => validate.cleanMcpServers([{ name: 'a', command: 'node' }, { name: 'A', command: 'node' }])).toThrow(/double/);
    expect(() => validate.cleanMcpServers([{ name: 'a', command: '' }])).toThrow(/commande/);
    expect(() => validate.cleanMcpServers([{ name: 'a', command: 'x'.repeat(301) }])).toThrow(/commande/);
    expect(() => validate.cleanMcpServers([{ name: 'a', command: 'node\narg' }])).toThrow(/commande/);
    if (process.platform === 'win32') {
      expect(() => validate.cleanMcpServers([{ name: 'a', command: 'outil.CMD' }])).toThrow(/cmd/);
      expect(() => validate.cleanMcpServers([{ name: 'a', command: 'outil.bat' }])).toThrow(/cmd/);
    }
    expect(() => validate.cleanMcpServers([{ name: 'a', command: 'node', args: 'x' }])).toThrow(/arguments/);
    expect(() => validate.cleanMcpServers([{ name: 'a', command: 'node', args: Array.from({ length: 21 }, () => 'x') }])).toThrow(/arguments/);
    expect(() => validate.cleanMcpServers([{ name: 'a', command: 'node', args: [42] }])).toThrow(/argument/);
    expect(() => validate.cleanMcpServers([{ name: 'a', command: 'node', args: ['x'.repeat(301)] }])).toThrow(/argument/);
    expect(() => validate.cleanMcpServers([{ name: 'a', command: 'node', args: ['x\n'] }])).toThrow(/argument/);
    const parsed = JSON.parse(
      validate.cleanMcpServers('[{"name":"  Mon-Serveur ","command":" node ","args":["--flag"],"enabled":false}]'),
    ); 
    expect(parsed).toEqual([{ name: 'mon-serveur', command: 'node', args: ['--flag'], enabled: false }]);
    expect(JSON.parse(validate.cleanMcpServers([{ name: 'simple', command: 'node.exe' }]))).toEqual([
      { name: 'simple', command: 'node.exe', args: [], enabled: true },
    ]);
  });
});
