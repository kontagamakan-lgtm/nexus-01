const { ValidationError } = require('./errors.cjs');

function typeOk(value, type) {
  if (type === 'object') return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  if (type === 'array') return Array.isArray(value);
  if (type === 'integer') return Number.isInteger(value);
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (type === 'string') return typeof value === 'string';
  if (type === 'boolean') return typeof value === 'boolean';
  return true;
}

/** Validation simple d'un objet d'arguments contre un schéma JSON réduit. */
function validateArgs(schema, args) {
  const value = args === undefined || args === null ? {} : args;
  if (!typeOk(value, 'object')) throw new ValidationError('Les arguments doivent être un objet JSON.');
  const properties = schema?.properties || {};
  const required = Array.isArray(schema?.required) ? schema.required : [];
  for (const key of required) {
    if (!(key in value) || value[key] === undefined) {
      throw new ValidationError(`Argument obligatoire manquant : ${key}.`);
    }
  }
  if (schema?.additionalProperties === false) {
    for (const key of Object.keys(value)) {
      if (!(key in properties)) throw new ValidationError(`Argument inconnu : ${key}.`);
    }
  }
  for (const [key, prop] of Object.entries(properties)) {
    if (!(key in value) || value[key] === undefined) continue;
    const current = value[key];
    if (prop.type && !typeOk(current, prop.type)) {
      throw new ValidationError(`Argument ${key} : type attendu ${prop.type}.`);
    }
    if (prop.enum && !prop.enum.includes(current)) {
      throw new ValidationError(`Argument ${key} : valeur non autorisée.`);
    }
    if (typeof current === 'number') {
      if (typeof prop.minimum === 'number' && current < prop.minimum) {
        throw new ValidationError(`Argument ${key} : valeur trop petite.`);
      }
      if (typeof prop.maximum === 'number' && current > prop.maximum) {
        throw new ValidationError(`Argument ${key} : valeur trop grande.`);
      }
    }
    if (typeof current === 'string' && typeof prop.maxLength === 'number' && current.length > prop.maxLength) {
      throw new ValidationError(`Argument ${key} : texte trop long (${prop.maxLength} caractères maximum).`);
    }
    if (Array.isArray(current) && typeof prop.maxItems === 'number' && current.length > prop.maxItems) {
      throw new ValidationError(`Argument ${key} : trop d’éléments.`);
    }
  }
  return value;
}

module.exports = { validateArgs };
