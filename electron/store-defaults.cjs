const { BRAIN_LIMIT } = require('./validate.cjs');

const DB_VERSION = 1;
const CAPS = { tasks: 300, chat: 400, events: 600, generations: 300 };
const PALETTE = [
  '#22d3ee', '#2dd4bf', '#a3e635', '#fb7185', '#fbbf24',
  '#34d399', '#60a5fa', '#f472b6', '#2dd4bf',
];
const DEFAULT_GENOME = {
  mutation_rate: 0.2,
  crossover_rate: 0.15,
  selection: 'tournament',
  exploration: 0.1,
};

function defaults() {
  const now = new Date().toISOString();
  return {
    version: DB_VERSION,
    agent: {
      name: 'NEXUS-01',
      generation: 1,
      fitness: 50,
      tasks_processed: 0,
      genome: { ...DEFAULT_GENOME },
      updated_at: now,
    },
    models: [],
    tasks: [],
    chat: [],
    generations: [],
    events: [],
    settings: {
      baseUrl: 'https://api.openai.com/v1',
      apiKey: '',
      apiKeyCipher: '',
      judgeModel: '',
      autoJudge: true,
      maxParallel: 3,
      timeoutMs: 60000,
      dailyCallLimit: 300,
      dailyTokenLimit: 2000000,
      expertMode: true,
      obsidianEnabled: false,
      obsidianVault: '',
      obsidianPrompted: false,
      brainLimitMb: BRAIN_LIMIT.default,
      allowedRoot: '',
      webEnabled: false,
      browserEnabled: false,
      browserAllowedDomains: '',
      shellEnabled: false,
      agentModel: '',
      agentMaxSteps: 8,
      contextBudgetTokens: 6000,
      contextControlEnabled: false,
      suggestionsEnabled: false,
      weeklyBudgetUsd: 0,
      monthlyBudgetUsd: 0,
      priceInputPerM: 0,
      priceOutputPerM: 0,
      evolutionEnabled: false,
      evolutionMaxCyclesPerDay: 3,
      notifyDesktop: true,
      autonomyMode: false,
      autonomyAllowDangerous: false,
      autonomyMaxCyclesPerDay: 5,
      providers: [],
      magnitudeBaseUrl: 'http://127.0.0.1:10100/inference/v1',
      magnitudeAutoStart: true,
      magnitudeRemoteKey: '',
      magnitudeRemoteKeyCipher: '',
      magnitudePinnedVersion: '',
      scultaEnabled: false,
      scultaPrintEnabled: false,
      scultaUnit: 'mm',
      scultaPrinter: '',
      scultaMaterial: '',
      mcpServers: '[]',
      onboardingDone: false,
      windowBounds: null,
    },
    usage: { date: '', calls: 0, tokens: 0 },
  };
}

module.exports = { DB_VERSION, CAPS, PALETTE, DEFAULT_GENOME, defaults };
