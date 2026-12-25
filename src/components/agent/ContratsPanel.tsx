import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';

interface HitlRule {
  id: string;
  tool: string;
  decision: string;
  reason: string;
  redirectTool: string;
  enabled: boolean;
}

interface HitlStatus {
  count: number;
  rules: HitlRule[];
}

interface ScopeStatus {
  mode: string;
  policy: { allowedDomains: string[]; allowedHours: string; note: string };
}

interface HmacStatus {
  enabled: boolean;
  createdAt: string;
  verify: { ok: boolean; entries: number; signed: number; problem: string };
}

interface InjectStatus {
  injections: { ts?: string; source?: string; severity?: string; codes?: string[] }[];
  counts: Record<string, number>;
}

interface ProfileRow {
  id: string;
  label: string;
  available: boolean;
  model: string;
  route: { provider: string; local: boolean } | null;
}

interface EnqueteCatalog {
  items: { id: string; title: string; kind: string; valid: boolean }[];
  manifestStatus: { ok: boolean; problems: string[] };
  attribution: string;
}

interface CorpusReport {
  message: string;
  counts: { duplicates: number; deadReferences: number; unused: number };
}

interface VerifierResult {
  verified: boolean;
  score: number;
  message: string;
  unsupported: string[];
}

interface EvidenceRow {
  id: string;
  runId: string;
  claim: string;
  source: string;
  status: string;
  createdAt: string;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

export default function ContratsPanel() {
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState('');
  const [hitl, setHitl] = useState<HitlStatus>({ count: 0, rules: [] });
  const [scope, setScope] = useState<ScopeStatus>({ mode: 'observe', policy: { allowedDomains: [], allowedHours: '', note: '' } });
  const [hmac, setHmac] = useState<HmacStatus | null>(null);
  const [inject, setInject] = useState<InjectStatus | null>(null);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [enquete, setEnquete] = useState<EnqueteCatalog | null>(null);
  const [pins, setPins] = useState(0);
  const [skillSummary, setSkillSummary] = useState('');
  const [knowledgeSummary, setKnowledgeSummary] = useState('');
  const [corpus, setCorpus] = useState<CorpusReport | null>(null);
  const [incidents, setIncidents] = useState<{ key: string; count: number; label?: string; proposalType?: string; scenario?: { name: string } }[]>([]);
  const [settingsState, setSettingsState] = useState<{ scopeGuardMode: 'off' | 'observe' | 'enforce'; vaccineLoopEnabled: boolean; conclusionVerifierEnabled: boolean; skillGraphEnabled: boolean; modelProfile: '' | 'eco' | 'max' | 'test' }>({ scopeGuardMode: 'observe', vaccineLoopEnabled: true, conclusionVerifierEnabled: false, skillGraphEnabled: true, modelProfile: '' });

  const [ruleTool, setRuleTool] = useState('shell_*');
  const [ruleDecision, setRuleDecision] = useState('deny');
  const [ruleRedirect, setRuleRedirect] = useState('fs_list');
  const [ruleReason, setRuleReason] = useState('');
  const [domains, setDomains] = useState('');
  const [hours, setHours] = useState('');
  const [verifyText, setVerifyText] = useState('');
  const [verifyEvidence, setVerifyEvidence] = useState('');
  const [verifier, setVerifier] = useState<VerifierResult | null>(null);
  const [packMsg, setPackMsg] = useState('');
  const [evidenceRows, setEvidenceRows] = useState<EvidenceRow[]>([]);
  const [evidenceRun, setEvidenceRun] = useState('');
  const [evidenceClaim, setEvidenceClaim] = useState('');
  const [evidenceSource, setEvidenceSource] = useState('');

  const refresh = async () => {
    const [settingsRaw, hitlRaw, scopeRaw, hmacRaw, injectRaw, profilesRaw, enqueteRaw, pinsRaw, skillsRaw, knowledgeRaw, vaccineRaw, evidenceRaw] = await Promise.all([
      api.settings.get(),
      api.hitl.status(),
      api.scope.status(),
      api.auditHmac.status(),
      api.security.injectionStatus(),
      api.modelProfiles.list(),
      api.enquete.list(),
      api.packs.pins(),
      api.skillsGraph.graph(),
      api.knowledge.graph(),
      api.vaccine.status(),
      api.evidence.list({ limit: 20, includeRevoked: true }),
    ]);
    setEvidenceRows((Array.isArray(evidenceRaw) ? evidenceRaw : []) as unknown as EvidenceRow[]);
    const settingsObj = asRecord(settingsRaw);
    const scopeMode = ['off', 'observe', 'enforce'].includes(String(settingsObj.scopeGuardMode)) ? (String(settingsObj.scopeGuardMode) as 'off' | 'observe' | 'enforce') : 'observe';
    const profileId = ['eco', 'max', 'test'].includes(String(settingsObj.modelProfile)) ? (String(settingsObj.modelProfile) as 'eco' | 'max' | 'test') : '';
    setSettingsState({
      scopeGuardMode: scopeMode,
      vaccineLoopEnabled: settingsObj.vaccineLoopEnabled !== false,
      conclusionVerifierEnabled: settingsObj.conclusionVerifierEnabled === true,
      skillGraphEnabled: settingsObj.skillGraphEnabled !== false,
      modelProfile: profileId,
    });
    const hitlObj = asRecord(hitlRaw) as unknown as HitlStatus;
    setHitl({ count: Number(hitlObj.count) || 0, rules: Array.isArray(hitlObj.rules) ? hitlObj.rules : [] });
    const scopeObj = asRecord(scopeRaw);
    const policy = asRecord(scopeObj.policy);
    setScope({
      mode: String(scopeObj.mode || 'observe'),
      policy: {
        allowedDomains: Array.isArray(policy.allowedDomains) ? policy.allowedDomains.map(String) : [],
        allowedHours: String(policy.allowedHours || ''),
        note: String(policy.note || ''),
      },
    });
    setDomains((Array.isArray(policy.allowedDomains) ? policy.allowedDomains.map(String) : []).join(', '));
    setHours(String(policy.allowedHours || ''));
    setHmac(asRecord(hmacRaw) as unknown as HmacStatus);
    setInject(asRecord(injectRaw) as unknown as InjectStatus);
    setProfiles((Array.isArray(asRecord(profilesRaw).profiles) ? asRecord(profilesRaw).profiles : []) as ProfileRow[]);
    setEnquete(asRecord(enqueteRaw) as unknown as EnqueteCatalog);
    setPins(Array.isArray(pinsRaw) ? pinsRaw.length : 0);
    setSkillSummary(String(asRecord(skillsRaw).summary || ''));
    setKnowledgeSummary(String(asRecord(knowledgeRaw).summary || ''));
    const vaccineObj = asRecord(vaccineRaw);
    setIncidents(Array.isArray(vaccineObj.incidents) ? (vaccineObj.incidents as { key: string; count: number; label?: string; proposalType?: string; scenario?: { name: string } }[]) : []);
    setLoaded(true);
  };

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try {
      await fn();
      await refresh();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const openPanel = async () => {
    setOpen((value) => !value);
    if (!loaded) {
      setBusy('load');
      try {
        await refresh();
      } catch (err) {
        push(errorMessage(err), 'error');
      } finally {
        setBusy('');
      }
    }
  };

  const saveScopeMode = (mode: 'off' | 'observe' | 'enforce') => run('scope', async () => {
    await api.settings.save({ scopeGuardMode: mode, vaccineLoopEnabled: settingsState.vaccineLoopEnabled, conclusionVerifierEnabled: settingsState.conclusionVerifierEnabled, skillGraphEnabled: settingsState.skillGraphEnabled, modelProfile: settingsState.modelProfile });
    push('Réglage de sécurité enregistré.', 'success');
  });

  const saveScopePolicy = () => run('scope-policy', async () => {
    await api.scope.save({ allowedDomains: domains, allowedHours: hours });
    push('Contrat de périmètre enregistré.', 'success');
  });

  const addRule = () => run('hitl-add', async () => {
    await api.hitl.save({ tool: ruleTool, decision: ruleDecision, redirectTool: ruleDecision === 'redirect' ? ruleRedirect : '', reason: ruleReason, enabled: true });
    setRuleReason('');
    push('Règle HITL enregistrée.', 'success');
  });

  const toggleHmac = (enable: boolean) => run('hmac', async () => {
    if (enable) await api.auditHmac.enable();
    else await api.auditHmac.disable();
    push(enable ? 'Signature HMAC activée.' : 'Signature HMAC désactivée.', 'success');
  });

  const saveBool = (patch: Record<string, boolean>) => run('settings', async () => {
    const next = { ...settingsState, ...patch };
    setSettingsState(next);
    await api.settings.save(next);
    push('Réglage enregistré.', 'success');
  });

  const importPack = () => run('pack', async () => {
    const out = asRecord(await api.enquete.importItems(undefined, false));
    const imported = Array.isArray(out.imported) ? out.imported.length : 0;
    const skipped = Array.isArray(out.skipped) ? out.skipped.length : 0;
    const errors = Array.isArray(out.errors) ? out.errors.length : 0;
    setPackMsg(`${imported} importé(s), ${skipped} ignoré(s), ${errors} erreur(s).`);
  });

  const runCorpus = () => run('corpus', async () => {
    setCorpus(asRecord(await api.skillReview.corpus()) as unknown as CorpusReport);
  });

  const addEvidence = () => run('evidence-add', async () => {
    await api.evidence.add({ runId: evidenceRun || 'direct', claim: evidenceClaim, source: evidenceSource });
    setEvidenceClaim('');
    setEvidenceSource('');
    push('Preuve enregistrée.', 'success');
  });

  const revokeEvidence = (id: string) => run('evidence-revoke', async () => {
    await api.evidence.revoke(id, 'Retirée depuis les contrats');
    push('Preuve retirée : le fait passe au statut révoqué.', 'success');
  });

  const runVerifier = () => run('verifier', async () => {
    const result = asRecord(await api.verifier.run({
      text: verifyText,
      evidence: verifyEvidence.trim() ? [{ source: 'saisie', excerpt: verifyEvidence }] : [],
      useModel: false,
    }));
    setVerifier(result as unknown as VerifierResult);
  });

  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <ShieldCheck className="h-4 w-4 text-neon" aria-hidden="true" /> Contrats de sécurité, preuves et évolution
        </h3>
        <button type="button" onClick={() => void openPanel()} disabled={busy === 'load'} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-panel-2 disabled:opacity-40">
          {open ? 'Masquer les contrats' : 'Ouvrir les contrats de sécurité'}
        </button>
      </div>
      {open && (
        <div className="mt-4 space-y-4 text-xs">
          {!loaded && busy === 'load' && <p className="text-ink-dim">Chargement des contrats…</p>}
          {loaded && (
            <>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-line bg-panel-2 p-3">
                  <h4 className="font-semibold text-ink">Politique HITL ({hitl.count})</h4>
                  <p className="mt-1 text-ink-dim">Refus par défaut. Une règle « redirect » vise un outil de lecture seule.</p>
                  <div className="mt-2 grid gap-2">
                    <input aria-label="Motif d’outil HITL" value={ruleTool} onChange={(event) => setRuleTool(event.target.value)} placeholder="shell_*" className="rounded-lg border border-line bg-panel px-2 py-1.5" />
                    <select aria-label="Décision HITL" value={ruleDecision} onChange={(event) => setRuleDecision(event.target.value)} className="rounded-lg border border-line bg-panel px-2 py-1.5">
                      <option value="deny">refuser (deny)</option>
                      <option value="allow">autoriser (allow)</option>
                      <option value="redirect">rediriger (redirect)</option>
                    </select>
                    {ruleDecision === 'redirect' && (
                      <input aria-label="Outil de redirection HITL" value={ruleRedirect} onChange={(event) => setRuleRedirect(event.target.value)} placeholder="fs_list" className="rounded-lg border border-line bg-panel px-2 py-1.5" />
                    )}
                    <input aria-label="Raison de la règle HITL" value={ruleReason} onChange={(event) => setRuleReason(event.target.value)} placeholder="Raison courte" className="rounded-lg border border-line bg-panel px-2 py-1.5" />
                    <button type="button" onClick={() => void addRule()} disabled={Boolean(busy)} className="rounded-lg border border-neon/40 px-2 py-1.5 font-semibold text-neon disabled:opacity-40">Ajouter la règle HITL</button>
                  </div>
                  <ul className="mt-2 space-y-1">
                    {hitl.rules.map((rule) => (
                      <li key={rule.id} className="flex items-center justify-between gap-2 rounded border border-line bg-panel px-2 py-1">
                        <span>{rule.tool} → {rule.decision}{rule.redirectTool ? ` (${rule.redirectTool})` : ''}</span>
                        <button type="button" onClick={() => void run('hitl-del', async () => { await api.hitl.remove(rule.id); })} disabled={Boolean(busy)} className="text-rose-200 underline disabled:opacity-40">Retirer {rule.tool}</button>
                      </li>
                    ))}
                    {hitl.rules.length === 0 && <li className="text-ink-dim">Aucune règle : les confirmations habituelles s’appliquent.</li>}
                  </ul>
                </div>

                <div className="rounded-lg border border-line bg-panel-2 p-3">
                  <h4 className="font-semibold text-ink">Contrat de périmètre ({scope.mode})</h4>
                  <p className="mt-1 text-ink-dim">Mode observation : journalise seulement. Mode enforce : refuse hors périmètre.</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <select aria-label="Mode du contrat de périmètre" value={settingsState.scopeGuardMode} onChange={(event) => setSettingsState((row) => ({ ...row, scopeGuardMode: event.target.value as 'off' | 'observe' | 'enforce' }))} className="rounded-lg border border-line bg-panel px-2 py-1.5">
                      <option value="off">off</option>
                      <option value="observe">observe</option>
                      <option value="enforce">enforce (fail-closed)</option>
                    </select>
                    <button type="button" onClick={() => void saveScopeMode(settingsState.scopeGuardMode)} disabled={Boolean(busy)} className="rounded-lg border border-line px-2 py-1.5 font-semibold text-neon disabled:opacity-40">Appliquer le mode</button>
                  </div>
                  <div className="mt-2 grid gap-2">
                    <input aria-label="Domaines autorisés du périmètre" value={domains} onChange={(event) => setDomains(event.target.value)} placeholder="exemple.fr, docs.exemple.fr" className="rounded-lg border border-line bg-panel px-2 py-1.5" />
                    <input aria-label="Fenêtre horaire du périmètre" value={hours} onChange={(event) => setHours(event.target.value)} placeholder="08:00-20:00" className="rounded-lg border border-line bg-panel px-2 py-1.5" />
                    <button type="button" onClick={() => void saveScopePolicy()} disabled={Boolean(busy)} className="rounded-lg border border-line px-2 py-1.5 text-ink hover:bg-panel disabled:opacity-40">Enregistrer domaines et horaires</button>
                    <p className="text-ink-dim">Domaines : {scope.policy.allowedDomains.length} · Horaires : {scope.policy.allowedHours || 'aucun'}</p>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-line bg-panel-2 p-3">
                  <h4 className="font-semibold text-ink">Audit renforcé ({hmac?.enabled ? 'HMAC actif' : 'SHA-256 seul'})</h4>
                  <p className="mt-1 text-ink-dim">{hmac?.verify.ok ? `Chaîne valide : ${hmac.verify.entries} entrée(s), ${hmac.verify.signed} signée(s).` : hmac?.verify.problem || 'Vérification indisponible.'}</p>
                  <button type="button" onClick={() => void toggleHmac(!hmac?.enabled)} disabled={Boolean(busy)} className="mt-2 rounded-lg border border-line px-2 py-1.5 text-ink hover:bg-panel disabled:opacity-40">{hmac?.enabled ? 'Désactiver la signature HMAC' : 'Activer la signature HMAC'}</button>
                  <p className="mt-2 text-ink-dim">Injections détectées : {inject?.counts.injections || 0} · Refus HITL : {inject?.counts.hitlDenied || 0} · Refus de périmètre : {inject?.counts.scopeDenied || 0}</p>
                </div>

                <div className="rounded-lg border border-line bg-panel-2 p-3">
                  <h4 className="font-semibold text-ink">Boucle vaccin ({incidents.length})</h4>
                  <p className="mt-1 text-ink-dim">Chaque refus, injection détectée ou erreur répétée crée une proposition d’évaluation ou d’instinct à valider dans l’onglet Propositions. Aucune application silencieuse.</p>
                  <ul className="mt-2 space-y-1">
                    {incidents.map((row) => <li key={row.key}>• {row.label || row.scenario?.name} ({row.count}) : {row.proposalType === 'instinct' ? 'instinct proposé' : 'scénario d’évaluation proposé'}</li>)}
                    {incidents.length === 0 && <li className="text-ink-dim">Aucun incident récent.</li>}
                  </ul>
                  <div className="mt-2 flex flex-wrap gap-3">
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={settingsState.vaccineLoopEnabled} onChange={(event) => void saveBool({ vaccineLoopEnabled: event.target.checked })} className="accent-cyan-400" /> Activer le vaccin</label>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={settingsState.conclusionVerifierEnabled} onChange={(event) => void saveBool({ conclusionVerifierEnabled: event.target.checked })} className="accent-cyan-400" /> Vérifier les conclusions</label>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={settingsState.skillGraphEnabled} onChange={(event) => void saveBool({ skillGraphEnabled: event.target.checked })} className="accent-cyan-400" /> Graphe de compétences</label>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-line bg-panel-2 p-3">
                  <h4 className="font-semibold text-ink">Profils de modèles</h4>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <select aria-label="Profil de modèle par défaut" value={settingsState.modelProfile} onChange={(event) => setSettingsState((row) => ({ ...row, modelProfile: event.target.value as '' | 'eco' | 'max' | 'test' }))} className="rounded-lg border border-line bg-panel px-2 py-1.5">
                      <option value="">Automatique</option>
                      <option value="eco">Économe (eco)</option>
                      <option value="max">Qualité maximale (max)</option>
                      <option value="test">Test local (test)</option>
                    </select>
                    <button type="button" onClick={() => void saveScopeMode(settingsState.scopeGuardMode)} disabled={Boolean(busy)} className="rounded-lg border border-line px-2 py-1.5 text-ink hover:bg-panel disabled:opacity-40">Enregistrer le profil</button>
                  </div>
                  <ul className="mt-2 space-y-1">
                    {profiles.map((profile) => <li key={profile.id}>{profile.label} : {profile.available ? `${profile.model} (${profile.route?.provider || 'route'})` : 'indisponible'}</li>)}
                    {profiles.length === 0 && <li className="text-ink-dim">Aucune route configurée.</li>}
                  </ul>
                </div>

                <div className="rounded-lg border border-line bg-panel-2 p-3">
                  <h4 className="font-semibold text-ink">Pack Enquête et rapport</h4>
                  <p className="mt-1 text-ink-dim">{enquete?.items.length || 0} élément(s) · manifeste {enquete?.manifestStatus.ok ? 'vérifié' : 'à contrôler'} · {pins} épingle(s) de packs. Le pack est aussi dans le catalogue d’import en haut de l’onglet Revue, avec ECC et AAS.</p>
                  <button type="button" onClick={() => void importPack()} disabled={Boolean(busy)} className="mt-2 rounded-lg border border-neon/40 px-2 py-1.5 font-semibold text-neon disabled:opacity-40">Importer le pack Enquête et rapport</button>
                  {packMsg && <p role="status" className="mt-2 text-neon">{packMsg}</p>}
                  <p className="mt-2 text-ink-dim">Graphe : {skillSummary || 'non chargé'}</p>
                  <button type="button" onClick={() => void runCorpus()} disabled={Boolean(busy)} className="mt-2 rounded-lg border border-line px-2 py-1.5 text-ink hover:bg-panel disabled:opacity-40">Auditer le corpus de compétences</button>
                  {corpus && <p role="status" className="mt-2 text-ink-dim">{corpus.message} ({corpus.counts.duplicates} doublon(s), {corpus.counts.deadReferences} référence(s) morte(s), {corpus.counts.unused} inutilisé(s).)</p>}
                  <p className="mt-2 text-ink-dim">Cerveau : {knowledgeSummary}</p>
                </div>
              </div>

              <div className="rounded-lg border border-line bg-panel-2 p-3">
                <h4 className="font-semibold text-ink">Registre de preuves ({evidenceRows.filter((row) => row.status === 'active').length} active(s))</h4>
                <p className="mt-1 text-ink-dim">Un fait retiré reste dans le registre avec le statut « revoked ».</p>
                <div className="mt-2 grid gap-2 md:grid-cols-3">
                  <input aria-label="Exécution liée à la preuve" value={evidenceRun} onChange={(event) => setEvidenceRun(event.target.value)} placeholder="runId (optionnel)" className="rounded-lg border border-line bg-panel px-2 py-1.5" />
                  <input aria-label="Fait ou preuve à enregistrer" value={evidenceClaim} onChange={(event) => setEvidenceClaim(event.target.value)} placeholder="Fait observé" className="rounded-lg border border-line bg-panel px-2 py-1.5 md:col-span-2" />
                  <input aria-label="Source de la preuve" value={evidenceSource} onChange={(event) => setEvidenceSource(event.target.value)} placeholder="Source (fichier, outil, page)" className="rounded-lg border border-line bg-panel px-2 py-1.5 md:col-span-2" />
                  <button type="button" onClick={() => void addEvidence()} disabled={Boolean(busy) || !evidenceClaim.trim()} className="rounded-lg border border-neon/40 px-2 py-1.5 font-semibold text-neon disabled:opacity-40">Ajouter la preuve</button>
                </div>
                <ul className="mt-2 space-y-1">
                  {evidenceRows.map((row) => (
                    <li key={row.id} className="flex items-center justify-between gap-2 rounded border border-line bg-panel px-2 py-1">
                      <span>{row.claim} <span className="text-ink-dim">({row.status}{row.source ? ` · ${row.source}` : ''})</span></span>
                      {row.status === 'active' && <button type="button" onClick={() => void revokeEvidence(row.id)} disabled={Boolean(busy)} className="text-rose-200 underline disabled:opacity-40">Retirer ce fait</button>}
                    </li>
                  ))}
                  {evidenceRows.length === 0 && <li className="text-ink-dim">Aucune preuve enregistrée.</li>}
                </ul>
              </div>

              <div className="rounded-lg border border-line bg-panel-2 p-3">
                <h4 className="font-semibold text-ink">Vérificateur de conclusions</h4>
                <p className="mt-1 text-ink-dim">Contrôle déterministe, sans coût : chaque affirmation doit trouver une preuve.</p>
                <textarea aria-label="Texte à vérifier" value={verifyText} onChange={(event) => setVerifyText(event.target.value)} rows={3} placeholder="Texte à vérifier" className="mt-2 w-full rounded-lg border border-line bg-panel px-2 py-1.5" />
                <textarea aria-label="Preuves pour le vérificateur" value={verifyEvidence} onChange={(event) => setVerifyEvidence(event.target.value)} rows={2} placeholder="Extraits de preuves" className="mt-2 w-full rounded-lg border border-line bg-panel px-2 py-1.5" />
                <button type="button" onClick={() => void runVerifier()} disabled={Boolean(busy) || verifyText.trim().length === 0} className="mt-2 rounded-lg border border-line px-2 py-1.5 text-ink hover:bg-panel disabled:opacity-40">Vérifier les conclusions</button>
                {verifier && (
                  <div role="status" className="mt-2 rounded border border-line bg-panel p-2">
                    <p className={verifier.verified ? 'text-neon' : 'text-amber-200'}>{verifier.message} Score : {verifier.score} %.</p>
                    {verifier.unsupported.length > 0 && <ul className="mt-1 list-disc pl-4 text-ink-dim">{verifier.unsupported.slice(0, 5).map((row, index) => <li key={index}>{row}</li>)}</ul>}
                  </div>
                )}
              </div>
              <p className="text-ink-dim">Dernier contrôle : {formatDate(new Date().toISOString())}. L’auto-évolution peut modifier tous les réglages, y compris les règles HITL, le périmètre, la signature HMAC et les réglages de sécurité.</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
