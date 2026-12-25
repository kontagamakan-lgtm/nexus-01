// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import {
  installUiBridge,
  sampleCommandDetail,
  sampleConnection,
  sampleSettings,
  sampleSkillDetail,
  type UiBridge,
} from './helpers/ui-bridge';
import CapabilitiesPanel from '../src/components/agent/CapabilitiesPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fail = (message: string) => vi.fn(async () => ({ ok: false, error: { code: 'TEST', message } }));

let bridge: UiBridge;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  bridge = installUiBridge();
  bridge.install();
});

afterEach(() => {
  if (root && container) {
    act(() => root?.unmount());
    container.remove();
  }
  root = null;
  container = null;
  delete (window as any).nexus;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function mount(element: ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root?.render(createElement(ToastProvider, null, element)));
}

async function flush(ms = 8) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function click(el: Element) {
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush(4);
}

function buttonByText(label: string | RegExp, scope: ParentNode = document): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll('button')).find((item) => {
    const text = (item.textContent || '').trim();
    return typeof label === 'string' ? text === label : label.test(text);
  });
  if (!found) throw new Error(`Bouton introuvable : ${String(label)}`);
  return found as HTMLButtonElement;
}

function buttonByAria(label: string, scope: ParentNode = document): HTMLButtonElement {
  const found = scope.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement | null;
  if (!found) throw new Error(`Bouton aria introuvable : ${label}`);
  return found;
}

function field(label: string): HTMLInputElement {
  const found = document.querySelector(`[aria-label="${label}"]`) as HTMLInputElement | null;
  if (!found) throw new Error(`Champ introuvable : ${label}`);
  return found;
}

async function set(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement
    ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  await act(async () => {
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function liWith(text: string): HTMLLIElement {
  const found = Array.from(document.querySelectorAll('li')).find((li) => (li.textContent || '').includes(text));
  if (!found) throw new Error(`Ligne introuvable : ${text}`);
  return found as HTMLLIElement;
}

const snapshots = () => [
  {
    id: 'snap-1', label: 'Avant écriture', createdAt: '2026-12-18T10:00:00.000Z', files: 2, bytes: 2048, complete: true,
    runId: 'run-1', root: 'C:/travail',
  },
  {
    id: 'snap-2', label: '', createdAt: '2026-12-18T10:00:00.000Z', files: 1, bytes: 0, complete: false,
    runId: '', root: 'C:/travail',
  },
];

const hooks = () => [
  { id: 'hook-1', name: 'Audit hook', event: 'tool_before', command: 'C:/outils/hook.exe', args: ['--strict', 'x'], timeoutMs: 1500, enabled: true },
  { id: 'hook-2', name: 'Fin de tour', event: 'turn_after', command: 'C:/outils/fin.exe', args: [], timeoutMs: 2000, enabled: false },
];

const connections = () => [
  sampleConnection({ id: 'conn-1', name: 'Connexion rapide', providerId: 'p1', model: 'modele-a', enabled: true }),
  sampleConnection({ id: 'conn-2', name: 'Connexion locale', providerId: '', model: '', enabled: false }),
];

describe('CapabilitiesPanel', () => {
  it('gère compétences, commandes, instructions, snapshots, connexions et hooks', async () => {
    const skills = [
      sampleSkillDetail({}),
      sampleSkillDetail({ id: 'skill-2', name: 'archivee', title: 'Archivée', status: 'archived', versions: [] }),
      sampleSkillDetail({ id: 'skill-3', name: 'sans-version', title: 'Sans version', status: 'active', versions: [] }),
    ];
    const commands = [
      sampleCommandDetail({}),
      sampleCommandDetail({ id: 'cmd-2', name: 'archivee', status: 'archived', versions: [] }),
      sampleCommandDetail({ id: 'cmd-3', name: 'sans-version', versions: [] }),
    ];
    let instructionStatus = { allowedRoot: 'C:/travail', trusted: false, fileExists: true, fileName: 'AGENTS.md', chars: 42 };
    bridge.handlers['skills.list'] = vi.fn(async () => ({ ok: true, data: skills }));
    bridge.handlers['commands.list'] = vi.fn(async () => ({ ok: true, data: commands }));
    bridge.handlers['instructions.status'] = vi.fn(async () => ({ ok: true, data: instructionStatus }));
    bridge.handlers['instructions.trust'] = vi.fn(async () => {
      instructionStatus = { ...instructionStatus, trusted: true, fileExists: true, chars: 42 };
      return { ok: true, data: instructionStatus };
    });
    bridge.handlers['instructions.untrust'] = vi.fn(async () => {
      instructionStatus = { ...instructionStatus, trusted: false, fileExists: true };
      return { ok: true, data: instructionStatus };
    });
    bridge.handlers['snapshots.list'] = vi.fn(async () => ({ ok: true, data: snapshots() }));
    bridge.handlers['snapshots.preview'] = vi.fn(async (id: string) => ({
      ok: true, data: { id, entries: [{ path: 'a.txt', bytes: 12 }, { path: 'b/c.txt', bytes: 3 }] },
    }));
    bridge.handlers['snapshots.restore'] = vi.fn(async (id: string) => ({ ok: true, data: { ok: true, id, restored: 2, deleted: 1, complete: true } }));
    bridge.handlers['connections.list'] = vi.fn(async () => ({ ok: true, data: connections() }));
    bridge.handlers['hooks.list'] = vi.fn(async () => ({ ok: true, data: hooks() }));
    bridge.handlers['settings.get'] = vi.fn(async () => ({
      ok: true, data: sampleSettings({ providers: [{ id: 'p1', name: 'Fournisseur A' }, { id: 'p2', name: 'Fournisseur B' }] }),
    }));
    mount(createElement(CapabilitiesPanel));
    await flush(20);
    expect(document.body.textContent).toContain('Vérifier un devis');
    expect(document.body.textContent).toContain('L’agent utilise automatiquement les commandes actives');
    expect(document.body.textContent).toContain('{{prompt}}');
    expect(document.body.textContent).toContain('Archivée');
    expect(document.body.textContent).toContain('Sans version');
    expect(document.body.textContent).toContain('/resume');
    expect(document.body.textContent).toContain('Fichier présent. Confiance : non accordée.');
    expect(document.body.textContent).toContain('Avant écriture');
    expect(document.body.textContent).toContain('2 fichier(s) · 2 Ko · complet');
    expect(document.body.textContent).toContain('Snapshot');
    expect(document.body.textContent).toContain('Exécution ?');
    expect(document.body.textContent).toContain('Connexion rapide');
    expect(document.body.textContent).toContain('Connexion locale');
    expect(document.body.textContent).toContain('désactivée');
    expect(document.body.textContent).toContain('principal · modèle du fournisseur');
    expect(document.body.textContent).toContain('Audit hook');
    expect(document.body.textContent).toContain('actif');
    expect(document.body.textContent).toContain('désactivé');

    // Compétences : création, lecture, versions, archivage/restauration, import
    await set(field('Titre de la compétence'), '  Nouvelle compétence  ');
    await set(field('Nom de la compétence'), 'nouvelle');
    await set(field('Description de la compétence'), '  Description  ');
    await set(field('Corps de la compétence'), '  Procédure  ');
    const skillSection = field('Titre de la compétence').closest('section') as HTMLElement;
    await click(buttonByText('Créer', skillSection));
    expect(bridge.handlers['skills.create']).toHaveBeenCalledWith({
      title: 'Nouvelle compétence', name: 'nouvelle', description: 'Description', body: 'Procédure',
    });
    expect(document.body.textContent).toContain('Compétence enregistrée.');
    await click(buttonByText('Importer SKILL.md', skillSection));
    expect(bridge.handlers['skills.importFile']).toHaveBeenCalled();
    bridge.handlers['skills.importFile'] = vi.fn(async () => ({ ok: true, data: { canceled: true } }));
    await click(buttonByText('Importer SKILL.md', skillSection));
    await click(buttonByText('Lire', liWith('Vérifier un devis')));
    expect(bridge.handlers['skills.get']).toHaveBeenCalledWith('skill-1', undefined);
    expect(document.body.textContent).toContain('Compétence verifier-devis affichée dans sa fiche.');
    expect(document.body.textContent).toContain('Version actuelle : v2');
    expect(document.body.textContent).toContain('Restaurer v1');
    await click(buttonByText('Restaurer v1', liWith('Vérifier un devis')));
    let dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Annuler', dialog));
    await click(buttonByText('Restaurer v1', liWith('Vérifier un devis')));
    dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Restaurer la version', dialog));
    await flush(10);
    expect(bridge.handlers['skills.restoreVersion']).toHaveBeenCalledWith('skill-1', 1);
    expect(document.body.textContent).toContain('Version 1 de la compétence restaurée.');
    await click(buttonByText('Archiver', liWith('Vérifier un devis')));
    expect(bridge.handlers['skills.archive']).toHaveBeenCalledWith('skill-1');
    await click(buttonByText('Restaurer', liWith('Archivée')));
    expect(bridge.handlers['skills.restore']).toHaveBeenCalledWith('skill-2');
    await click(buttonByAria('Fermer le détail', liWith('Vérifier un devis')));
    expect(document.body.textContent).not.toContain('Compétence verifier-devis affichée dans sa fiche.');
    // Fermeture après relecture pour couvrir le détail sans versions.
    bridge.handlers['skills.get'] = vi.fn(async (id: string) => ({
      ok: true,
      data: sampleSkillDetail({ id, versions: id === 'skill-3' ? [] : sampleSkillDetail().versions }),
    }));
    await click(buttonByText('Lire', liWith('Sans version')));
    expect(document.body.textContent).not.toContain('Restaurer v1');

    // Commandes
    await set(field('Nom de la commande'), 'nouvelle-cmd');
    await set(field('Description de la commande'), 'Description cmd');
    await set(field('Modèle de commande'), 'Modèle $ARGUMENTS');
    const commandSection = field('Nom de la commande').closest('section') as HTMLElement;
    await click(buttonByText('Créer', commandSection));
    expect(bridge.handlers['commands.create']).toHaveBeenCalledWith({
      name: 'nouvelle-cmd', description: 'Description cmd', template: 'Modèle $ARGUMENTS',
    });
    expect(document.body.textContent).toContain('Commande enregistrée.');
    await click(buttonByText('Importer un fichier', commandSection));
    expect(bridge.handlers['commands.importFile']).toHaveBeenCalled();
    bridge.handlers['commands.importFile'] = vi.fn(async () => ({ ok: true, data: { canceled: true } }));
    await click(buttonByText('Importer un fichier', commandSection));
    await click(buttonByText('Voir', liWith('/resume')));
    expect(bridge.handlers['commands.get']).toHaveBeenCalledWith('cmd-1');
    expect(document.body.textContent).toContain('Version actuelle : v2');
    await click(buttonByText('Restaurer v1', liWith('/resume')));
    dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Restaurer la version', dialog));
    await flush(10);
    expect(bridge.handlers['commands.restoreVersion']).toHaveBeenCalledWith('cmd-1', 1);
    expect(document.body.textContent).toContain('Version 1 de la commande restaurée.');
    await click(buttonByText('Archiver', liWith('/resume')));
    expect(bridge.handlers['commands.archive']).toHaveBeenCalledWith('cmd-1');
    await click(buttonByText('Restaurer', liWith('/archivee')));
    expect(bridge.handlers['commands.restore']).toHaveBeenCalledWith('cmd-2');
    bridge.handlers['commands.get'] = vi.fn(async (id: string) => ({
      ok: true,
      data: sampleCommandDetail({ id, versions: id === 'cmd-3' ? [] : sampleCommandDetail().versions }),
    }));
    await click(buttonByText('Voir', liWith('/sans-version')));
    await click(buttonByAria('Supprimer la commande resume', liWith('/resume')));
    expect(bridge.handlers['commands.remove']).toHaveBeenCalledWith('cmd-1');
    expect(document.body.textContent).toContain('Commande supprimée.');

    // Instructions
    await click(buttonByText('Faire confiance à ce dossier'));
    expect(bridge.handlers['instructions.trust']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Confiance accordée pour ce dossier.');
    expect(document.body.textContent).toContain('Fichier présent (42 caractères). Confiance : accordée.');
    await click(buttonByText('Retirer la confiance'));
    expect(bridge.handlers['instructions.untrust']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Confiance retirée.');

    // Snapshots
    await click(buttonByText('Aperçu', liWith('Avant écriture')));
    expect(bridge.handlers['snapshots.preview']).toHaveBeenCalledWith('snap-1');
    expect(document.body.textContent).toContain('a.txt · 12 o');
    expect(document.body.textContent).toContain('b/c.txt · 3 o');
    await click(buttonByText('Restaurer', liWith('Avant écriture')));
    dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Annuler', dialog));
    await click(buttonByText('Restaurer', liWith('Avant écriture')));
    dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Restaurer le snapshot', dialog));
    await flush(10);
    expect(bridge.handlers['snapshots.restore']).toHaveBeenCalledWith('snap-1');
    expect(document.body.textContent).toContain('Snapshot restauré : 2 fichier(s) restauré(s), 1 supprimé(s).');

    // Connexions
    await set(field('Nom de la connexion'), 'Nouvelle connexion');
    await set(field('Fournisseur de la connexion'), 'p2');
    await set(field('Modèle de la connexion'), 'modele-b');
    await set(field('Étapes max de la connexion'), '12');
    await set(field('Température de la connexion'), '0.6');
    const connectionSection = field('Nom de la connexion').closest('section') as HTMLElement;
    await click(buttonByText('Créer la connexion', connectionSection));
    expect(bridge.handlers['connections.create']).toHaveBeenCalledWith({
      name: 'Nouvelle connexion', providerId: 'p2', model: 'modele-b', maxSteps: 12, temperature: 0.6,
    });
    expect(document.body.textContent).toContain('Connexion enregistrée.');
    await click(buttonByText('Désactiver', liWith('Connexion rapide')));
    expect(bridge.handlers['connections.update']).toHaveBeenCalledWith('conn-1', { enabled: false });
    await click(buttonByText('Activer', liWith('Connexion locale')));
    expect(bridge.handlers['connections.update']).toHaveBeenCalledWith('conn-2', { enabled: true });
    await click(buttonByAria('Supprimer la connexion Connexion rapide', liWith('Connexion rapide')));
    expect(bridge.handlers['connections.remove']).toHaveBeenCalledWith('conn-1');
    expect(document.body.textContent).toContain('Connexion supprimée.');

    // Hooks
    await set(field('Nom du hook'), 'Nouveau hook');
    await set(field('Événement du hook'), 'tool_after');
    await set(field('Chemin absolu du hook'), 'C:/outils/nouveau.exe');
    await set(field('Arguments du hook'), ' --a   --b ');
    const check = connectionSection.parentElement?.querySelector('input[type="checkbox"]') as HTMLInputElement || document.querySelector('input[type="checkbox"]') as HTMLInputElement;
    await click(check);
    const hookSection = field('Nom du hook').closest('section') as HTMLElement;
    await click(buttonByText('Ajouter le hook', hookSection));
    expect(bridge.handlers['hooks.create']).toHaveBeenCalledWith({
      name: 'Nouveau hook', event: 'tool_after', command: 'C:/outils/nouveau.exe', args: ['--a', '--b'], timeoutMs: 1500, enabled: true,
    });
    expect(document.body.textContent).toContain('Hook enregistré.');
    await set(field('Délai du hook Audit hook en millisecondes'), '200');
    await click(buttonByText('Enregistrer', liWith('Audit hook')));
    expect(document.body.textContent).toContain('Le délai du hook doit être entre 500 et 10000 ms.');
    await set(field('Délai du hook Audit hook en millisecondes'), '2500');
    await click(buttonByText('Enregistrer', liWith('Audit hook')));
    expect(bridge.handlers['hooks.update']).toHaveBeenCalledWith('hook-1', { timeoutMs: 2500 });
    expect(document.body.textContent).toContain('Délai du hook enregistré.');
    await click(buttonByText('Désactiver', liWith('Audit hook')));
    expect(bridge.handlers['hooks.toggle']).toHaveBeenCalledWith('hook-1', false);
    await click(buttonByText('Activer', liWith('Fin de tour')));
    expect(bridge.handlers['hooks.toggle']).toHaveBeenCalledWith('hook-2', true);
    await click(buttonByAria('Supprimer le hook Audit hook', liWith('Audit hook')));
    expect(bridge.handlers['hooks.remove']).toHaveBeenCalledWith('hook-1');
    expect(document.body.textContent).toContain('Hook supprimé.');
  });

  it('affiche les états vides et remonte les erreurs de toutes les sections', async () => {
    bridge.handlers['skills.list'] = fail('Compétences HS');
    bridge.handlers['commands.list'] = fail('Commandes HS');
    bridge.handlers['instructions.status'] = fail('Instructions HS');
    bridge.handlers['snapshots.list'] = fail('Snapshots HS');
    bridge.handlers['connections.list'] = fail('Connexions HS');
    bridge.handlers['hooks.list'] = fail('Hooks HS');
    mount(createElement(CapabilitiesPanel));
    await flush(20);
    expect(document.body.textContent).toContain('Aucune compétence enregistrée.');
    expect(document.body.textContent).toContain('Aucune commande enregistrée.');
    expect(document.body.textContent).toContain('État des instructions indisponible.');
    expect(document.body.textContent).toContain('Aucun snapshot.');
    expect(document.body.textContent).toContain('Aucune connexion nommée.');
    expect(document.body.textContent).toContain('Aucun hook configuré.');

    const skill = sampleSkillDetail({});
    const command = sampleCommandDetail({});
    const snapshot = snapshots()[0];
    const connection = sampleConnection({});
    const hook = hooks()[0];
    bridge.handlers['skills.list'] = vi.fn(async () => ({ ok: true, data: [skill] }));
    bridge.handlers['commands.list'] = vi.fn(async () => ({ ok: true, data: [command] }));
    bridge.handlers['snapshots.list'] = vi.fn(async () => ({ ok: true, data: [snapshot] }));
    bridge.handlers['connections.list'] = vi.fn(async () => ({ ok: true, data: [connection] }));
    bridge.handlers['hooks.list'] = vi.fn(async () => ({ ok: true, data: [hook] }));
    bridge.handlers['instructions.status'] = vi.fn(async () => ({
      ok: true, data: { allowedRoot: 'C:/travail', trusted: false, fileExists: false, fileName: '', chars: 0 },
    }));
    await click(buttonByText('Actualiser'));
    await flush(15);
    expect(document.body.textContent).toContain('Aucun fichier AGENTS.md dans ce dossier.');
    expect(document.body.textContent).toContain('AGENTS.md');
    await click(buttonByText('Lire', liWith('Vérifier un devis')));
    await click(buttonByText('Lire', liWith('Vérifier un devis')));
    await click(buttonByText('Archiver', liWith('Vérifier un devis')));
    // Remplacer les handlers par des échecs après le montage.
    bridge.handlers['skills.get'] = fail('Lecture compétence HS');
    bridge.handlers['skills.archive'] = fail('Archivage compétence HS');
    bridge.handlers['skills.importFile'] = fail('Import compétence HS');
    bridge.handlers['skills.create'] = fail('Création compétence HS');
    await click(buttonByText('Lire', liWith('Vérifier un devis')));
    expect(document.body.textContent).toContain('Lecture compétence HS');
    await click(buttonByText('Archiver', liWith('Vérifier un devis')));
    expect(document.body.textContent).toContain('Archivage compétence HS');
    const skillSection = document.querySelector('[aria-label="Titre de la compétence"]')!.closest('section') as HTMLElement;
    await click(buttonByText('Importer SKILL.md', skillSection));
    expect(document.body.textContent).toContain('Import compétence HS');
    await set(field('Titre de la compétence'), 'Titre');
    await set(field('Corps de la compétence'), 'Corps');
    await click(buttonByText('Créer', skillSection));
    expect(document.body.textContent).toContain('Création compétence HS');

    bridge.handlers['commands.get'] = fail('Lecture commande HS');
    bridge.handlers['commands.archive'] = fail('Archivage commande HS');
    bridge.handlers['commands.remove'] = fail('Suppression commande HS');
    bridge.handlers['commands.importFile'] = fail('Import commande HS');
    bridge.handlers['commands.create'] = fail('Création commande HS');
    await click(buttonByText('Voir', liWith('/resume')));
    expect(document.body.textContent).toContain('Lecture commande HS');
    await click(buttonByText('Archiver', liWith('/resume')));
    expect(document.body.textContent).toContain('Archivage commande HS');
    await click(buttonByAria('Supprimer la commande resume', liWith('/resume')));
    expect(document.body.textContent).toContain('Suppression commande HS');
    const commandSection = document.querySelector('[aria-label="Nom de la commande"]')!.closest('section') as HTMLElement;
    await click(buttonByText('Importer un fichier', commandSection));
    expect(document.body.textContent).toContain('Import commande HS');
    await set(field('Nom de la commande'), 'test');
    await set(field('Modèle de commande'), 'modele');
    await click(buttonByText('Créer', commandSection));
    expect(document.body.textContent).toContain('Création commande HS');

    bridge.handlers['instructions.status'] = vi.fn(async () => ({
      ok: true, data: { allowedRoot: 'C:/travail', trusted: false, fileExists: true, fileName: 'AGENTS.md', chars: 10 },
    }));
    bridge.handlers['instructions.trust'] = fail('Confiance HS');
    await click(buttonByText('Actualiser'));
    await flush(15);
    await click(buttonByText('Faire confiance à ce dossier'));
    expect(document.body.textContent).toContain('Confiance HS');

    bridge.handlers['snapshots.preview'] = fail('Aperçu HS');
    bridge.handlers['snapshots.restore'] = fail('Restauration HS');
    await click(buttonByText('Aperçu', liWith('Avant écriture')));
    expect(document.body.textContent).toContain('Aperçu HS');
    await click(buttonByText('Restaurer', liWith('Avant écriture')));
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Restaurer le snapshot', dialog));
    await flush(10);
    expect(document.body.textContent).toContain('Restauration HS');

    bridge.handlers['connections.create'] = fail('Création connexion HS');
    bridge.handlers['connections.update'] = fail('Mise à jour connexion HS');
    bridge.handlers['connections.remove'] = fail('Suppression connexion HS');
    const connectionSection = document.querySelector('[aria-label="Nom de la connexion"]')!.closest('section') as HTMLElement;
    await set(field('Nom de la connexion'), 'Test connexion');
    await set(field('Modèle de la connexion'), 'modele');
    await click(buttonByText('Créer la connexion', connectionSection));
    expect(document.body.textContent).toContain('Création connexion HS');
    await click(buttonByText('Désactiver', liWith('Connexion rapide')));
    expect(document.body.textContent).toContain('Mise à jour connexion HS');
    await click(buttonByAria('Supprimer la connexion Connexion rapide', liWith('Connexion rapide')));
    expect(document.body.textContent).toContain('Suppression connexion HS');

    bridge.handlers['hooks.create'] = fail('Création hook HS');
    bridge.handlers['hooks.update'] = fail('Délai hook HS');
    bridge.handlers['hooks.toggle'] = fail('Bascule hook HS');
    bridge.handlers['hooks.remove'] = fail('Suppression hook HS');
    const hookSection = document.querySelector('[aria-label="Nom du hook"]')!.closest('section') as HTMLElement;
    await set(field('Nom du hook'), 'Test hook');
    await set(field('Chemin absolu du hook'), 'C:/hook.exe');
    await click(buttonByText('Ajouter le hook', hookSection));
    expect(document.body.textContent).toContain('Création hook HS');
    await set(field('Délai du hook Audit hook en millisecondes'), '1500');
    // Le délai initial vaut 1500 : on force 1600 pour activer le bouton.
    await set(field('Délai du hook Audit hook en millisecondes'), '1600');
    await click(buttonByText('Enregistrer', liWith('Audit hook')));
    expect(document.body.textContent).toContain('Délai hook HS');
    await click(buttonByText('Désactiver', liWith('Audit hook')));
    expect(document.body.textContent).toContain('Bascule hook HS');
    await click(buttonByAria('Supprimer le hook Audit hook', liWith('Audit hook')));
    expect(document.body.textContent).toContain('Suppression hook HS');
  });
});
