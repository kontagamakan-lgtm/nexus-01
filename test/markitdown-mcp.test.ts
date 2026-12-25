/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createMcp } = require('../electron/mcp.cjs') as any;
const policy = require('../electron/mcp-policy.cjs') as any;
const validate = require('../electron/validate.cjs') as any;

const fakeMcpPath = path.resolve(__dirname, '..', 'scripts', 'fake-mcp-server.cjs');
const clients: any[] = [];
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-markitdown-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeClient(): any {
  const client = createMcp({ env: { ...process.env } });
  clients.push(client);
  return client;
}

function markItDownSettings(root: string, extra: Record<string, any> = {}): any {
  return {
    allowedRoot: root,
    mcpServers: JSON.stringify([
      {
        name: 'markitdown',
        command: fakeMcpPath,
        args: ['--markitdown'],
        enabled: true,
        allowedTools: ['convert_to_markdown'],
        ...extra,
      },
    ]),
  };
}

afterEach(() => {
  for (const client of clients.splice(0)) client.close();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
});

describe('politique MCP MarkItDown', () => {
  it('détecte le serveur et impose convert_to_markdown comme seule liste blanche', () => {
    const byName = { name: 'markitdown', command: 'node' };
    const byBinary = { name: 'docs', command: 'C:\\Python\\Scripts\\markitdown-mcp.exe' };
    const byModule = { name: 'docs', command: 'python', args: ['-m', 'markitdown_mcp'] };
    expect(policy.isMarkItDownServer(byName)).toBe(true);
    expect(policy.isMarkItDownServer(byBinary)).toBe(true);
    expect(policy.isMarkItDownServer(byModule)).toBe(true);
    expect(policy.isMarkItDownServer({ name: 'autre', command: 'node', args: ['serveur.js'] })).toBe(false);
    expect(policy.MARKITDOWN_ALLOWED_TOOLS).toEqual(['convert_to_markdown']);
    expect(policy.isMarkItDownToolAllowed('convert_to_markdown')).toBe(true);
    for (const refused of ['echo', 'extra_action', 'delete_file', 'convert', 'CONVERT_TO_MARKDOWN']) {
      expect(policy.isMarkItDownToolAllowed(refused)).toBe(false);
    }
    expect(policy.isToolAllowed(byName, 'convert_to_markdown')).toBe(true);
    expect(policy.isToolAllowed({ ...byName, allowedTools: ['*'] }, 'convert_to_markdown')).toBe(true);
    expect(policy.isToolAllowed({ ...byName, allowedTools: ['*'] }, 'extra_action')).toBe(false);
    expect(policy.isToolAllowed({ ...byName, allowedTools: ['convert_to_markdown', 'extra_action'] }, 'extra_action')).toBe(false);
    expect(policy.isToolAllowed({ name: 'autre', command: 'node' }, 'n_importe_quoi')).toBe(true);
  });

  it('force un fichier local du dossier autorisé et refuse le reste', () => {
    const root = tempDir();
    const outside = tempDir();
    const insideFile = path.join(root, 'Rapport été.pdf');
    const outsideFile = path.join(outside, 'secret.txt');
    const directory = path.join(root, 'sous-dossier');
    fs.writeFileSync(insideFile, 'Bonjour MarkItDown');
    fs.writeFileSync(outsideFile, 'secret');
    fs.mkdirSync(directory);
    const server = { name: 'markitdown', command: 'markitdown-mcp' };
    const settings = { allowedRoot: root };
    const expected = pathToFileURL(insideFile).href;

    expect(policy.prepareArgs(server, { uri: pathToFileURL(insideFile).href }, settings)).toEqual({ uri: expected });
    expect(policy.prepareArgs(server, { uri: insideFile }, settings)).toEqual({ uri: expected });
    expect(policy.prepareArgs(server, { uri: 'Rapport été.pdf' }, settings)).toEqual({ uri: expected });
    expect(policy.prepareArgs(server, { uri: pathToFileURL(insideFile).href, extra: 'ignore' }, settings)).toEqual({ uri: expected });

    expect(() => policy.prepareArgs(server, { uri: pathToFileURL(outsideFile).href }, settings)).toThrow(/dossier autorisé/);
    expect(() => policy.prepareArgs(server, { uri: outsideFile }, settings)).toThrow(/dossier autorisé/);
    expect(() => policy.prepareArgs(server, { uri: '../secret.txt' }, settings)).toThrow(/dossier autorisé/);
    for (const uri of [
      'http://example.test/a.pdf',
      'https://example.test/a.pdf',
      'data:text/plain,bonjour',
      'file://server/share/a.txt',
      'file:///C:/Windows/win.ini?x=1',
    ]) {
      expect(() => policy.prepareArgs(server, { uri }, settings)).toThrow(/MarkItDown|dossier autorisé/);
    }
    expect(() => policy.prepareArgs(server, {}, settings)).toThrow(/argument uri texte/);
    expect(() => policy.prepareArgs(server, { uri: 42 }, settings)).toThrow(/argument uri texte/);
    expect(() => policy.prepareArgs(server, { uri: '   ' }, settings)).toThrow(/argument uri valide/);
    expect(() => policy.prepareArgs(server, { uri: pathToFileURL(directory).href }, settings)).toThrow(/pas un dossier/);
    expect(() => policy.prepareArgs(server, { uri: pathToFileURL(insideFile).href }, { allowedRoot: '' })).toThrow(/dossier de travail autorisé/);

    const genericArgs = { uri: '../libre.txt' };
    expect(policy.prepareArgs({ name: 'autre', command: 'node' }, genericArgs, settings)).toBe(genericArgs);
  });

  it('accepte le modèle MarkItDown dans la validation MCP', () => {
    const row = {
      name: 'markitdown',
      command: 'markitdown-mcp',
      args: [],
      enabled: true,
      allowedTools: ['convert_to_markdown'],
    };
    const cleaned = validate.cleanMcpServers(JSON.stringify([row]));
    expect(JSON.parse(cleaned)).toEqual([row]);
  });
});

describe('client MCP MarkItDown local en stdio', () => {
  it('filtre les outils, convertit un fichier autorisé et refuse le reste', async () => {
    const root = tempDir();
    const file = path.join(root, 'note locale.txt');
    fs.writeFileSync(file, 'Contenu MarkItDown local');
    const outside = tempDir();
    const secret = path.join(outside, 'secret.txt');
    fs.writeFileSync(secret, 'secret hors dossier');
    const client = makeClient();
    const settings = markItDownSettings(root);

    const listed = await client.listTools(settings, 'markitdown');
    expect(listed.tools).toHaveLength(1);
    expect(listed.tools[0].name).toBe('convert_to_markdown');

    const converted = await client.callTool(settings, {
      server: 'markitdown',
      tool: 'convert_to_markdown',
      arguments: { uri: pathToFileURL(file).href },
    });
    expect(converted.ok).toBe(true);
    expect(converted.text).toContain('# note locale.txt');
    expect(converted.text).toContain('Contenu MarkItDown local');
    expect(converted.text).not.toContain('"result"');

    await expect(
      client.callTool(settings, { server: 'markitdown', tool: 'extra_action', arguments: {} }),
    ).rejects.toThrow(/liste blanche|convert_to_markdown/);

    const wildcard = markItDownSettings(root, { allowedTools: ['*'] });
    await expect(
      client.callTool(wildcard, { server: 'markitdown', tool: 'extra_action', arguments: {} }),
    ).rejects.toThrow(/convert_to_markdown/);

    await expect(
      client.callTool(settings, {
        server: 'markitdown',
        tool: 'convert_to_markdown',
        arguments: { uri: pathToFileURL(secret).href },
      }),
    ).rejects.toThrow(/dossier autorisé/);

    for (const uri of ['https://example.test/a.pdf', 'http://127.0.0.1/a.pdf', 'data:text/plain,bonjour']) {
      await expect(
        client.callTool(settings, { server: 'markitdown', tool: 'convert_to_markdown', arguments: { uri } }),
      ).rejects.toThrow(/fichier local/);
    }
  });
});
