const { ValidationError } = require('./errors.cjs');
const { settingsPatch } = require('./validate.cjs');
const hitlPolicy = require('./hitl-policy.cjs');
const scopeGuard = require('./scope-guard.cjs');
const storeDefaults = require('./store-defaults.cjs');
const audit = require('./audit.cjs');

const HITL_KEYS = new Set(['hitlRules', 'hitlPolicy']);
const DEFAULT_SETTINGS = storeDefaults.defaults().settings;

function validateSetting(key, value) {
  const name = String(key || '').trim();
  if (!name) throw new ValidationError('Clé de réglage manquante.');
  if (HITL_KEYS.has(name)) return hitlPolicy.normalizeRules(value);
  if (name === 'scopePolicy') return scopeGuard.normalizePolicy(value);
  const patch = settingsPatch({ [name]: value });
  if (!Object.prototype.hasOwnProperty.call(patch, name)) {
    throw new ValidationError(`Réglage inconnu pour l’auto-évolution : ${name.slice(0, 60)}.`);
  }
  return patch[name];
}

/** Applique réellement un réglage, y compris HITL, périmètre et signature HMAC. */
async function applySetting(dataDir, key, value) {
  const name = String(key || '').trim();
  const clean = validateSetting(name, value);
  if (HITL_KEYS.has(name)) {
    const rules = hitlPolicy.replaceRules(dataDir, clean);
    return { key: name, value: rules };
  }
  if (name === 'scopePolicy') {
    const policy = scopeGuard.save(dataDir, clean);
    return { key: name, value: policy };
  }
  const patch = settingsPatch({ [name]: clean });
  const store = require('./store.cjs');
  store.saveSettings(patch);
  if (name === 'auditHmacEnabled') {
    if (clean) audit.enableHmac(dataDir);
    else audit.disableHmac(dataDir);
  }
  return { key: name, value: clean };
}

module.exports = {
  HITL_KEYS,
  DEFAULT_SETTINGS,
  validateSetting,
  applySetting,
};
