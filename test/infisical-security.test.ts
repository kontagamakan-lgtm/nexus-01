/* eslint-disable @typescript-eslint/no-explicit-any */
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const security = require('../electron/security.cjs') as any;
const extensionAudit = require('../electron/extension-audit.cjs') as any;

describe('masquage des jetons Infisical', () => {
  it('masque les jetons st.<id>.<secret> dans le texte', () => {
    const token = 'st.7f3a9c2e1b.supersecretvalue123';
    const masked = security.redactText(`Échec avec ${token} dans la réponse.`);
    expect(masked).not.toContain('supersecretvalue123');
    expect(masked).not.toContain(token);
    expect(masked).toContain('[MASQUÉ:jeton Infisical]');
  });

  it('masque les en-têtes Bearer et les variables INFISICAL_*', () => {
    const bearer = security.redactText('Authorization: Bearer abcdefghijklmnop1234');
    expect(bearer).not.toContain('abcdefghijklmnop1234');
    expect(bearer).toContain('Bearer [MASQUÉ:jeton]');

    const bearerInfisical = security.redactText('Authorization: Bearer st.abc123.defghijkl');
    expect(bearerInfisical).not.toContain('defghijkl');
    expect(bearerInfisical).not.toContain('st.abc123');

    for (const sample of [
      'INFISICAL_TOKEN=abcdef123456',
      'INFISICAL_CLIENT_SECRET="valeur-tres-longue"',
      'INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET=auth-secret-9999',
      'INFISICAL_CLIENT_ID=client-id-123456',
      '"INFISICAL_TOKEN": "json-secret-123456"',
    ]) {
      const masked = security.redactText(sample);
      expect(masked).toContain('[MASQUÉ:secret]');
      expect(masked).not.toMatch(/abcdef123456|valeur-tres-longue|auth-secret-9999|client-id-123456|json-secret-123456/);
    }
    expect(security.redactText('INFISICAL_ENABLED_TOOLS=list-projects,list-folders')).toContain('[MASQUÉ:secret]');
  });

  it('masque les clés et valeurs Infisical dans les objets sans altérer les autres champs', () => {
    expect(security.isSecretKey('INFISICAL_CLIENT_SECRET')).toBe(true);
    expect(security.isSecretKey('INFISICAL_TOKEN')).toBe(true);
    expect(security.isSecretKey('infisical_client_id')).toBe(true);
    const out = security.redactValue({
      ok: true,
      note: 'Bearer abcdefghijklmnop',
      INFISICAL_TOKEN: 'abcdef123456',
      nested: { header: 'st.abc123.defghijkl', count: 2 },
    });
    expect(out.ok).toBe(true);
    expect(out.INFISICAL_TOKEN).toBe(security.MASK);
    expect(out.note).not.toContain('abcdefghijklmnop');
    expect(out.nested.header).not.toContain('defghijkl');
    expect(out.nested.count).toBe(2);
    expect(JSON.stringify(security.redactValue({ a: 'st.abc123.defghijkl' }))).not.toContain('defghijkl');
  });

  it('l’audit d’extension détecte les jetons et variables Infisical comme secrets bloquants', () => {
    const token = extensionAudit.auditText('Exemple avec st.abc123.defghijkl dans le corps.');
    expect(token.blocked).toBe(true);
    expect(token.findings.some((row: any) => row.code === 'secret.infisical_token' && row.severity === 'high')).toBe(true);

    const env = extensionAudit.auditText('INFISICAL_CLIENT_SECRET=valeur-interdite-1234');
    expect(env.blocked).toBe(true);
    expect(env.findings.some((row: any) => row.code === 'secret.infisical_env' || row.code === 'secret.assignment')).toBe(true);

    const bearer = extensionAudit.auditText('Header Authorization: Bearer abcdefghijklmnop');
    expect(bearer.blocked).toBe(true);
    expect(bearer.findings.some((row: any) => row.code === 'secret.bearer')).toBe(true);

    for (const safe of [
      'st.<id>.<secret>',
      'INFISICAL_ENABLED_TOOLS=list-projects,list-folders,list-secrets',
      'INFISICAL_MASK_SECRET_VALUES=true',
      'INFISICAL_HOST_URL=https://infisical.example.test',
      'Bearer <jeton>',
    ]) {
      const result = extensionAudit.auditText(safe);
      expect(result.findings.filter((row: any) => row.code.startsWith('secret.'))).toEqual([]);
    }
  });
});
