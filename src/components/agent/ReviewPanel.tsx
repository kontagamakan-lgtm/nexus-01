import { useCallback, useEffect, useState } from 'react';
import { BookOpenCheck, Download, RefreshCw, Sparkles } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type { EccCatalog, EccImportResult, SkillReviewReport } from '../../lib/types';
import type { FreefallPackCatalog } from '../../lib/types-freefall';
import ContratsPanel from './ContratsPanel';
import DesignPassportsPanel from './DesignPassportsPanel';
import GoalsRolesPanel from './GoalsRolesPanel';

type PackId = 'ecc' | 'enquete' | 'aas' | 'design-dna' | 'stickman-video' | 'ui-ux-pro-max' | 'playwright-mcp' | 'public-apis' | 'infisical' | 'affine' | 'yt-dlp' | 'humanizer' | 'superpowers' | 'paperclip' | 'open-seo' | 'artex' | 'umami' | 'mailflare' | 'autohedge' | 'vibe-trading' | 'unslop-anything' | 'freefall' | 'open-llm-vtuber' | 'rag-anything';
type PackEntry = EccCatalog['items'][number] & { pack: PackId; key: string; rawId: string };
type PackImportPart = Pick<EccImportResult, 'imported' | 'skipped' | 'errors'>;

function packDisplayName(kind: string | undefined, name: string | undefined) {
  const clean = String(name || '').trim();
  if (!clean) return '';
  return kind === 'command' && !clean.startsWith('/') ? `/${clean}` : clean;
}

const RECOMMENDATION_LABELS: Record<string, string> = {
  keep: 'garder',
  improve: 'améliorer',
  merge: 'fusionner',
  archive: 'archiver',
};

export default function ReviewPanel() {
  const { push } = useToast();
  const [report, setReport] = useState<SkillReviewReport | null>(null);
  const [llm, setLlm] = useState<{ model: string; costUsd: number; at: string; message: string; suggestions: { kind: string; id: string; recommendation: string; reason: string }[] } | null>(null);
  const [catalog, setCatalog] = useState<EccCatalog | null>(null);
  const [enqueteCatalog, setEnqueteCatalog] = useState<EccCatalog | null>(null);
  const [aasCatalog, setAasCatalog] = useState<EccCatalog | null>(null);
  const [designCatalog, setDesignCatalog] = useState<EccCatalog | null>(null);
  const [stickmanCatalog, setStickmanCatalog] = useState<EccCatalog | null>(null);
  const [uiuxCatalog, setUiuxCatalog] = useState<EccCatalog | null>(null);
  const [playwrightCatalog, setPlaywrightCatalog] = useState<EccCatalog | null>(null);
  const [publicApisCatalog, setPublicApisCatalog] = useState<EccCatalog | null>(null);
  const [infisicalCatalog, setInfisicalCatalog] = useState<EccCatalog | null>(null);
  const [affineCatalog, setAffineCatalog] = useState<EccCatalog | null>(null);
  const [ytdlpCatalog, setYtdlpCatalog] = useState<EccCatalog | null>(null);
  const [humanizerCatalog, setHumanizerCatalog] = useState<EccCatalog | null>(null);
  const [superpowersCatalog, setSuperpowersCatalog] = useState<EccCatalog | null>(null);
  const [paperclipCatalog, setPaperclipCatalog] = useState<EccCatalog | null>(null);
  const [openseoCatalog, setOpenseoCatalog] = useState<EccCatalog | null>(null);
  const [artexCatalog, setArtexCatalog] = useState<EccCatalog | null>(null);
  const [umamiCatalog, setUmamiCatalog] = useState<EccCatalog | null>(null);
  const [mailflareCatalog, setMailflareCatalog] = useState<EccCatalog | null>(null);
  const [autohedgeCatalog, setAutohedgeCatalog] = useState<EccCatalog | null>(null);
  const [vibeCatalog, setVibeCatalog] = useState<EccCatalog | null>(null);
  const [unslopCatalog, setUnslopCatalog] = useState<EccCatalog | null>(null);
  const [freefallCatalog, setFreefallCatalog] = useState<FreefallPackCatalog | null>(null);
  const [openLlmVtuberCatalog, setOpenLlmVtuberCatalog] = useState<EccCatalog | null>(null);
  const [ragAnythingCatalog, setRagAnythingCatalog] = useState<EccCatalog | null>(null);
  const [busy, setBusy] = useState('');
  const [catalogReady, setCatalogReady] = useState(false);
  const [imported, setImported] = useState('');
  const [selectedPack, setSelectedPack] = useState<string[]>([]);
  const [itemMsg, setItemMsg] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    try {
      const [analysis, pack, enquete, aas, design, stickman, uiux, playwright, publicApis, infisical, affine, ytdlp, humanizer, superpowers, paperclip, openseo, artex, umami, mailflare, autohedge, vibeTrading, unslop, freefall, openLlmVtuber, ragAnything] = await Promise.all([
        api.skillReview.analyze(),
        api.ecc.list(),
        api.enquete.list().catch(() => null),
        api.aas.list().catch(() => null),
        api.design.list().catch(() => null),
        api.stickman.list().catch(() => null),
        api.uiux.list().catch(() => null),
        api.playwrightPack.list().catch(() => null),
        api.publicApis.list().catch(() => null),
        api.infisicalPack.list().catch(() => null),
        api.affinePack.list().catch(() => null),
        api.ytdlpPack.list().catch(() => null),
        api.humanizerPack.list().catch(() => null),
        api.superpowersPack.list().catch(() => null),
        api.paperclipPack.list().catch(() => null),
        api.openseoPack.list().catch(() => null),
        api.artexPack.list().catch(() => null),
        api.umamiPack.list().catch(() => null),
        api.mailflarePack.list().catch(() => null),
        api.autohedgePack.list().catch(() => null),
        api.vibeTradingPack.list().catch(() => null),
        api.unslopPack.list().catch(() => null),
        api.freefall.list().catch(() => null),
        api.openLlmVtuberPack.list().catch(() => null),
        api.ragAnythingPack.list().catch(() => null),
      ]);
      setReport(analysis);
      setCatalog(pack);
      setEnqueteCatalog(enquete);
      setAasCatalog(aas);
      setDesignCatalog(design);
      setStickmanCatalog(stickman);
      setUiuxCatalog(uiux);
      setPlaywrightCatalog(playwright);
      setPublicApisCatalog(publicApis);
      setInfisicalCatalog(infisical);
      setAffineCatalog(affine);
      setYtdlpCatalog(ytdlp);
      setHumanizerCatalog(humanizer);
      setSuperpowersCatalog(superpowers);
      setPaperclipCatalog(paperclip);
      setOpenseoCatalog(openseo);
      setArtexCatalog(artex);
      setUmamiCatalog(umami);
      setMailflareCatalog(mailflare);
      setAutohedgeCatalog(autohedge);
      setVibeCatalog(vibeTrading);
      setUnslopCatalog(unslop);
      setFreefallCatalog(freefall);
      setOpenLlmVtuberCatalog(openLlmVtuber);
      setRagAnythingCatalog(ragAnything);
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setCatalogReady(true);
    }
  }, [push]);

  useEffect(() => {
    let alive = true;
    Promise.all([api.skillReview.analyze(), api.ecc.list(), api.enquete.list().catch(() => null), api.aas.list().catch(() => null), api.design.list().catch(() => null), api.stickman.list().catch(() => null), api.uiux.list().catch(() => null), api.playwrightPack.list().catch(() => null), api.publicApis.list().catch(() => null), api.infisicalPack.list().catch(() => null), api.affinePack.list().catch(() => null), api.ytdlpPack.list().catch(() => null), api.humanizerPack.list().catch(() => null), api.superpowersPack.list().catch(() => null), api.paperclipPack.list().catch(() => null), api.openseoPack.list().catch(() => null), api.artexPack.list().catch(() => null), api.umamiPack.list().catch(() => null), api.mailflarePack.list().catch(() => null), api.autohedgePack.list().catch(() => null), api.vibeTradingPack.list().catch(() => null), api.unslopPack.list().catch(() => null), api.freefall.list().catch(() => null), api.openLlmVtuberPack.list().catch(() => null), api.ragAnythingPack.list().catch(() => null)])
      .then(([analysis, pack, enquete, aas, design, stickman, uiux, playwright, publicApis, infisical, affine, ytdlp, humanizer, superpowers, paperclip, openseo, artex, umami, mailflare, autohedge, vibeTrading, unslop, freefall, openLlmVtuber, ragAnything]) => {
        if (!alive) return;
        setReport(analysis);
        setCatalog(pack);
        setEnqueteCatalog(enquete);
        setAasCatalog(aas);
        setDesignCatalog(design);
        setStickmanCatalog(stickman);
        setUiuxCatalog(uiux);
        setPlaywrightCatalog(playwright);
        setPublicApisCatalog(publicApis);
        setInfisicalCatalog(infisical);
        setAffineCatalog(affine);
        setYtdlpCatalog(ytdlp);
        setHumanizerCatalog(humanizer);
        setSuperpowersCatalog(superpowers);
        setPaperclipCatalog(paperclip);
        setOpenseoCatalog(openseo);
        setArtexCatalog(artex);
        setUmamiCatalog(umami);
        setMailflareCatalog(mailflare);
      setAutohedgeCatalog(autohedge);
        setVibeCatalog(vibeTrading);
        setUnslopCatalog(unslop);
        setFreefallCatalog(freefall);
        setOpenLlmVtuberCatalog(openLlmVtuber);
        setRagAnythingCatalog(ragAnything);
        setCatalogReady(true);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setCatalogReady(true);
        push(errorMessage(err), 'error');
      });
    return () => {
      alive = false;
    };
  }, [push]);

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

  const togglePack = (id: string) => {
    setSelectedPack((current) => (current.includes(id) ? current.filter((row) => row !== id) : [...current, id]));
  };

  const packEntries: PackEntry[] = [
    ...((catalog?.items || []).map((item) => ({ ...item, pack: 'ecc' as const, key: `ecc:${item.id}`, rawId: item.id }))),
    ...((enqueteCatalog?.items || []).map((item) => ({ ...item, pack: 'enquete' as const, key: `enquete:${item.id}`, rawId: item.id }))),
    ...((aasCatalog?.items || []).map((item) => ({ ...item, pack: 'aas' as const, key: `aas:${item.id}`, rawId: item.id }))),
    ...((designCatalog?.items || []).map((item) => ({ ...item, pack: 'design-dna' as const, key: `design-dna:${item.id}`, rawId: item.id }))),
    ...((stickmanCatalog?.items || []).map((item) => ({ ...item, pack: 'stickman-video' as const, key: `stickman-video:${item.id}`, rawId: item.id }))),
    ...((uiuxCatalog?.items || []).map((item) => ({ ...item, pack: 'ui-ux-pro-max' as const, key: `ui-ux-pro-max:${item.id}`, rawId: item.id }))),
    ...((playwrightCatalog?.items || []).map((item) => ({ ...item, pack: 'playwright-mcp' as const, key: `playwright-mcp:${item.id}`, rawId: item.id }))),
    ...((publicApisCatalog?.items || []).map((item) => ({ ...item, pack: 'public-apis' as const, key: `public-apis:${item.id}`, rawId: item.id }))),
    ...((infisicalCatalog?.items || []).map((item) => ({ ...item, pack: 'infisical' as const, key: `infisical:${item.id}`, rawId: item.id }))),
    ...((affineCatalog?.items || []).map((item) => ({ ...item, pack: 'affine' as const, key: `affine:${item.id}`, rawId: item.id }))),
    ...((ytdlpCatalog?.items || []).map((item) => ({ ...item, pack: 'yt-dlp' as const, key: `yt-dlp:${item.id}`, rawId: item.id }))),
    ...((humanizerCatalog?.items || []).map((item) => ({ ...item, pack: 'humanizer' as const, key: `humanizer:${item.id}`, rawId: item.id }))),
    ...((superpowersCatalog?.items || []).map((item) => ({ ...item, pack: 'superpowers' as const, key: `superpowers:${item.id}`, rawId: item.id }))),
    ...((paperclipCatalog?.items || []).map((item) => ({ ...item, pack: 'paperclip' as const, key: `paperclip:${item.id}`, rawId: item.id }))),
    ...((openseoCatalog?.items || []).map((item) => ({ ...item, pack: 'open-seo' as const, key: `open-seo:${item.id}`, rawId: item.id }))),
    ...((artexCatalog?.items || []).map((item) => ({ ...item, pack: 'artex' as const, key: `artex:${item.id}`, rawId: item.id }))),
    ...((umamiCatalog?.items || []).map((item) => ({ ...item, pack: 'umami' as const, key: `umami:${item.id}`, rawId: item.id }))),
    ...((mailflareCatalog?.items || []).map((item) => ({ ...item, pack: 'mailflare' as const, key: `mailflare:${item.id}`, rawId: item.id }))),
    ...((autohedgeCatalog?.items || []).map((item) => ({ ...item, pack: 'autohedge' as const, key: `autohedge:${item.id}`, rawId: item.id }))),
    ...((vibeCatalog?.items || []).map((item) => ({ ...item, pack: 'vibe-trading' as const, key: `vibe-trading:${item.id}`, rawId: item.id }))),
    ...((unslopCatalog?.items || []).map((item) => ({ ...item, pack: 'unslop-anything' as const, key: `unslop-anything:${item.id}`, rawId: item.id }))),
    ...((freefallCatalog?.items || []).map((item) => ({ ...item, kind: (item.kind === 'command' ? 'command' : 'skill') as 'skill' | 'command', pack: 'freefall' as const, key: `freefall:${item.id}`, rawId: item.id }))),
    ...((openLlmVtuberCatalog?.items || []).map((item) => ({ ...item, pack: 'open-llm-vtuber' as const, key: `open-llm-vtuber:${item.id}`, rawId: item.id }))),
    ...((ragAnythingCatalog?.items || []).map((item) => ({ ...item, pack: 'rag-anything' as const, key: `rag-anything:${item.id}`, rawId: item.id }))),
  ];

  const importSelection = (keys: string[]) => run('import', async () => {
    if (keys.length === 0) return;
    const chosen = packEntries.filter((item) => keys.includes(item.key));
    const eccIds = chosen.filter((item) => item.pack === 'ecc').map((item) => item.rawId);
    const enqueteIds = chosen.filter((item) => item.pack === 'enquete').map((item) => item.rawId);
    const aasIds = chosen.filter((item) => item.pack === 'aas').map((item) => item.rawId);
    const designIds = chosen.filter((item) => item.pack === 'design-dna').map((item) => item.rawId);
    const stickmanIds = chosen.filter((item) => item.pack === 'stickman-video').map((item) => item.rawId);
    const uiuxIds = chosen.filter((item) => item.pack === 'ui-ux-pro-max').map((item) => item.rawId);
    const playwrightIds = chosen.filter((item) => item.pack === 'playwright-mcp').map((item) => item.rawId);
    const publicApisIds = chosen.filter((item) => item.pack === 'public-apis').map((item) => item.rawId);
    const infisicalIds = chosen.filter((item) => item.pack === 'infisical').map((item) => item.rawId);
    const affineIds = chosen.filter((item) => item.pack === 'affine').map((item) => item.rawId);
    const ytdlpIds = chosen.filter((item) => item.pack === 'yt-dlp').map((item) => item.rawId);
    const humanizerIds = chosen.filter((item) => item.pack === 'humanizer').map((item) => item.rawId);
    const superpowersIds = chosen.filter((item) => item.pack === 'superpowers').map((item) => item.rawId);
    const paperclipIds = chosen.filter((item) => item.pack === 'paperclip').map((item) => item.rawId);
    const openseoIds = chosen.filter((item) => item.pack === 'open-seo').map((item) => item.rawId);
    const artexIds = chosen.filter((item) => item.pack === 'artex').map((item) => item.rawId);
    const umamiIds = chosen.filter((item) => item.pack === 'umami').map((item) => item.rawId);
    const mailflareIds = chosen.filter((item) => item.pack === 'mailflare').map((item) => item.rawId);
    const autohedgeIds = chosen.filter((item) => item.pack === 'autohedge').map((item) => item.rawId);
    const vibeIds = chosen.filter((item) => item.pack === 'vibe-trading').map((item) => item.rawId);
    const unslopIds = chosen.filter((item) => item.pack === 'unslop-anything').map((item) => item.rawId);
    const freefallIds = chosen.filter((item) => item.pack === 'freefall').map((item) => item.rawId);
    const openLlmVtuberIds = chosen.filter((item) => item.pack === 'open-llm-vtuber').map((item) => item.rawId);
    const ragAnythingIds = chosen.filter((item) => item.pack === 'rag-anything').map((item) => item.rawId);
    const parts: PackImportPart[] = [];
    if (eccIds.length > 0) parts.push(await api.ecc.importItems(eccIds));
    if (enqueteIds.length > 0) parts.push(await api.enquete.importItems(enqueteIds));
    if (aasIds.length > 0) parts.push(await api.aas.importItems(aasIds));
    if (designIds.length > 0) parts.push(await api.design.importItems(designIds));
    if (stickmanIds.length > 0) parts.push(await api.stickman.importItems(stickmanIds));
    if (uiuxIds.length > 0) parts.push(await api.uiux.importItems(uiuxIds));
    if (playwrightIds.length > 0) parts.push(await api.playwrightPack.importItems(playwrightIds));
    if (publicApisIds.length > 0) parts.push(await api.publicApis.importItems(publicApisIds));
    if (infisicalIds.length > 0) parts.push(await api.infisicalPack.importItems(infisicalIds));
    if (affineIds.length > 0) parts.push(await api.affinePack.importItems(affineIds));
    if (ytdlpIds.length > 0) parts.push(await api.ytdlpPack.importItems(ytdlpIds));
    if (humanizerIds.length > 0) parts.push(await api.humanizerPack.importItems(humanizerIds));
    if (superpowersIds.length > 0) parts.push(await api.superpowersPack.importItems(superpowersIds));
    if (paperclipIds.length > 0) parts.push(await api.paperclipPack.importItems(paperclipIds));
    if (openseoIds.length > 0) parts.push(await api.openseoPack.importItems(openseoIds));
    if (artexIds.length > 0) parts.push(await api.artexPack.importItems(artexIds));
    if (umamiIds.length > 0) parts.push(await api.umamiPack.importItems(umamiIds));
    if (mailflareIds.length > 0) parts.push(await api.mailflarePack.importItems(mailflareIds));
    if (autohedgeIds.length > 0) parts.push(await api.autohedgePack.importItems(autohedgeIds));
    if (vibeIds.length > 0) parts.push(await api.vibeTradingPack.importItems(vibeIds));
    if (unslopIds.length > 0) parts.push(await api.unslopPack.importItems(unslopIds));
    if (openLlmVtuberIds.length > 0) parts.push(await api.openLlmVtuberPack.importItems(openLlmVtuberIds));
    if (ragAnythingIds.length > 0) parts.push(await api.ragAnythingPack.importItems(ragAnythingIds));
    if (freefallIds.length > 0) parts.push((await api.freefall.importItems(freefallIds)) as unknown as PackImportPart);
    const out: PackImportPart = {
      imported: parts.flatMap((part) => part.imported || []),
      skipped: parts.flatMap((part) => part.skipped || []),
      errors: parts.flatMap((part) => part.errors || []),
    };
    const kindOf = (row: { kind?: string; id?: string; name?: string }) => {
      if (row.kind) return row.kind;
      const byId = row.id ? packEntries.find((item) => item.rawId === row.id) : undefined;
      if (byId) return byId.kind;
      const byName = row.name ? packEntries.find((item) => item.name === row.name) : undefined;
      return byName?.kind;
    };
    const lines = [
      ...out.imported.map((row) => `${packDisplayName(kindOf(row), row.name)} : importé`),
      ...out.skipped.map((row) => `${packDisplayName(kindOf(row), row.name)} : ${row.reason === 'limit' ? 'limite atteinte' : row.reason === 'already_imported' ? 'déjà importé' : 'entrée existante conservée'}`),
      ...out.errors.map((row) => `${packDisplayName(kindOf(row), row.name) || row.id} : ${row.error}`),
    ];
    setImported(`${out.imported.length} importé(s), ${out.skipped.length} ignoré(s), ${out.errors.length} erreur(s).`);
    setItemMsg((current) => {
      const next = { ...current };
      for (const key of keys) {
        const entry = packEntries.find((item) => item.key === key);
        const name = entry ? packDisplayName(entry.kind, entry.name) : key;
        next[key] = lines.find((line) => line.startsWith(`${name} :`)) || '';
      }
      return next;
    });
    if (out.imported.length > 0) setSelectedPack((current) => current.filter((key) => !keys.includes(key)));
    push(out.imported.length > 0 ? 'Import des packs terminé.' : 'Aucun élément importé.', out.imported.length > 0 ? 'success' : 'info');
  });

  const apply = (item: NonNullable<SkillReviewReport['items']>[number], action: 'archive' | 'merge') => run(`apply-${item.id}`, async () => {
    if (action === 'merge' && !item.mergeInto) return;
    await api.skillReview.apply({ action, kind: item.kind, id: item.id, ...(action === 'merge' && item.mergeInto ? { targetId: item.mergeInto.id } : {}) });
    push(action === 'merge' ? 'Fusion appliquée et source archivée.' : 'Élément archivé.', 'success');
  });

  const packCount = (value: { items?: unknown[] } | null | undefined) => (
    catalogReady ? String(value?.items?.length ?? 0) : '…'
  );

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-line bg-panel p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <BookOpenCheck className="h-4 w-4 text-neon" aria-hidden="true" /> Revue des compétences et commandes
        </div>
        <p className="mt-2 text-sm text-ink-dim">
          Doublons, textes trop longs, références mortes et méthodes inutilisées. « Non mesuré » ne vaut pas zéro. Revue LLM optionnelle. Archivage ou fusion après votre clic uniquement ; aucune suppression définitive, aucun script.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void run('analyze', async () => { setReport(await api.skillReview.analyze()); })} disabled={Boolean(busy)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs text-ink hover:bg-panel-2 disabled:opacity-40">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Analyser
          </button>
          <button type="button" onClick={() => void run('llm', async () => { const out = await api.skillReview.llm(); setReport(out); setLlm(out.llm); push(out.llm.message, 'info'); })} disabled={Boolean(busy)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs text-ink hover:bg-panel-2 disabled:opacity-40">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Revue LLM optionnelle
          </button>
        </div>
        {report && <p className="mt-2 text-xs text-ink-dim">{report.summary} Dernière analyse : {formatDate(report.generatedAt)}.</p>}
        {llm && <p role="status" className="mt-1 text-xs text-neon">{llm.message} {llm.model ? `Modèle : ${llm.model}.` : ''} {llm.costUsd ? `Coût : ${llm.costUsd.toFixed(4)} $.` : ''}</p>}
      </div>

      <div className="space-y-2">
        {(report?.items || []).map((item) => (
          <article key={`${item.kind}:${item.id}`} className="rounded-xl border border-line bg-panel p-3 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-ink">{item.title} <span className="text-xs font-normal text-ink-dim">({item.kind === 'skill' ? 'compétence' : 'commande'}) · {item.status} · {item.version} version(s)</span></p>
                <p className="text-xs text-ink-dim">{item.description}</p>
                <p className="mt-1 text-xs text-ink-dim">
                  {item.chars}/{item.maxChars} caractères · usage : {item.measured ? `${item.usage.count} utilisation(s)` : 'non mesuré'}
                </p>
                {item.findings.length > 0 && (
                  <ul className="mt-1 list-disc pl-4 text-xs text-ink-dim">
                    {item.findings.map((finding) => <li key={`${finding.code}-${finding.message}`}>{finding.message}</li>)}
                  </ul>
                )}
                {item.llm && <p className="mt-1 text-xs text-neon">Avis LLM : {RECOMMENDATION_LABELS[item.llm.recommendation] || item.llm.recommendation} : {item.llm.reason}</p>}
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className="rounded border border-line px-2 py-0.5 text-xs text-ink">{item.summary}</span>
                <div className="flex flex-wrap justify-end gap-2">
                  {item.status === 'active' && item.mergeInto && (
                    <button type="button" onClick={() => void apply(item, 'merge')} disabled={Boolean(busy)} className="rounded-lg border border-line px-2 py-1 text-xs text-ink hover:bg-panel-2 disabled:opacity-40">
                      Fusionner dans {item.mergeInto.name}
                    </button>
                  )}
                  {item.status === 'active' && (
                    <button type="button" onClick={() => void apply(item, 'archive')} disabled={Boolean(busy)} className="rounded-lg border border-line px-2 py-1 text-xs text-ink-dim hover:bg-panel-2 disabled:opacity-40">
                      Archiver
                    </button>
                  )}
                </div>
              </div>
            </div>
          </article>
        ))}
        {report && report.items.length === 0 && <p className="text-sm text-ink-dim">Aucune compétence ou commande à relire.</p>}
      </div>

      <div className="rounded-xl border border-line bg-panel p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 text-sm font-semibold text-ink">Catalogue des packs (synchronisés automatiquement au démarrage ; import manuel disponible) · ECC ({packCount(catalog)}) · Enquête et rapport ({packCount(enqueteCatalog)}) · Pack AAS ({packCount(aasCatalog)}) · Pack Design DNA ({packCount(designCatalog)}) · Pack Stickman ({packCount(stickmanCatalog)}) · Pack UI UX Pro Max ({packCount(uiuxCatalog)}) · Pack Playwright MCP ({packCount(playwrightCatalog)}) · Pack API publiques ({packCount(publicApisCatalog)}) · Pack Infisical ({packCount(infisicalCatalog)}) · Pack AFFiNE ({packCount(affineCatalog)}) · Pack yt-dlp ({packCount(ytdlpCatalog)}) · Pack Humanizer ({packCount(humanizerCatalog)}) · Pack Superpowers ({packCount(superpowersCatalog)}) · Pack Paperclip ({packCount(paperclipCatalog)}) · Pack OpenSEO ({packCount(openseoCatalog)}) · Pack ARTEX ({packCount(artexCatalog)}) · Pack Umami ({packCount(umamiCatalog)}) · Pack Mailflare ({packCount(mailflareCatalog)}) · Pack AutoHedge ({packCount(autohedgeCatalog)}) · Pack Vibe-Trading ({packCount(vibeCatalog)}) · Pack Unslop Anything ({packCount(unslopCatalog)}) · Pack Freefall ({packCount(freefallCatalog)}) · Pack Open-LLM-VTuber ({packCount(openLlmVtuberCatalog)}) · Pack RAG-Anything ({packCount(ragAnythingCatalog)})</h3>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" onClick={() => void importSelection(selectedPack)} disabled={Boolean(busy) || selectedPack.length === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-neon/50 bg-neon/10 px-3 py-2 text-xs font-semibold text-neon disabled:opacity-40">
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Importer la sélection ({selectedPack.length})
            </button>
            <button type="button" onClick={() => void importSelection(packEntries.map((item) => item.key))} disabled={Boolean(busy) || packEntries.length === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs text-ink hover:bg-panel-2 disabled:opacity-40">
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Tout importer
            </button>
          </div>
        </div>
        {catalog ? (
          <p className="mt-2 text-xs text-ink-dim">
            {catalog.attribution} Licence {catalog.license}. Les packs locaux sont synchronisés automatiquement au démarrage : aucun import manuel n’est nécessaire. Le catalogue et l’import manuel restent disponibles pour consulter, réimporter ou réparer un élément, avec audit avant import et sans jamais écraser une entrée existante. Si deux packs ont le même nom, le premier garde son nom et le second reçoit un alias suffixé par sa source (par exemple gouvernance-et-limites-autohedge ou redaction-competences-superpowers) ; si le nom est déjà pris par l’auto-évolution, l’entrée existante est conservée et le pack reçoit un alias suffixé par sa source (par exemple methode-autohedge-autohedge). Les deux versions restent lisibles.{' '}
            {catalog.limits.maxSkills === Number.MAX_SAFE_INTEGER ? 'Sans plafond de compétences' : `Limites : ${catalog.limits.maxSkills} compétences`},{' '}
            {catalog.limits.maxSkillChars} caractères par compétence, {catalog.limits.maxCommandChars} par commande.
          </p>
        ) : (
          <p className="mt-2 text-xs text-ink-dim">
            {catalogReady ? 'Catalogue ECC indisponible.' : 'Chargement du catalogue ECC…'}
          </p>
        )}
        {enqueteCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Enquête et rapport : {enqueteCatalog.attribution} Licence {enqueteCatalog.license}. Markdown seul, sans script ni hook.</p>}
        {aasCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack AAS adapté : {aasCatalog.attribution} {aasCatalog.license}. Markdown seul, sans script ni hook.</p>}
        {designCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Design DNA adapté : {designCatalog.attribution} {designCatalog.license}. Markdown seul, sans script ni hook.</p>}
        {stickmanCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Stickman Vidéo adapté : {stickmanCatalog.attribution} {stickmanCatalog.license}. Markdown seul, sans script ni hook.</p>}
        {uiuxCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack UI UX Pro Max adapté : {uiuxCatalog.attribution} {uiuxCatalog.license}. Markdown seul, sans script ni asset.</p>}
        {playwrightCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Playwright MCP : {playwrightCatalog.attribution} {playwrightCatalog.license}. Markdown seul, sans script ni asset, source distincte de l’auto-évolution.</p>}
        {publicApisCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack API publiques : {publicApisCatalog.attribution} {publicApisCatalog.license}. Markdown seul, sans script ni asset, source distincte de l’auto-évolution.</p>}
        {infisicalCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Infisical : {infisicalCatalog.attribution} {infisicalCatalog.license}. Markdown seul, sans script ni asset, source distincte de l’auto-évolution ; les commandes sont des checklists sans droit supplémentaire.</p>}
        {affineCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack AFFiNE : {affineCatalog.attribution} {affineCatalog.license}. Markdown seul, sans script ni asset, source distincte de l’auto-évolution ; méthodes et modèles sans droit supplémentaire.</p>}
        {ytdlpCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack yt-dlp : {ytdlpCatalog.attribution} {ytdlpCatalog.license}. Markdown seul, sans script ni asset, source distincte de l’auto-évolution ; l’outil yt-dlp reste externe et optionnel.</p>}
        {humanizerCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Humanizer : {humanizerCatalog.attribution} {humanizerCatalog.license}. Markdown seul, sans script ni asset, source distincte de l’auto-évolution ; la méthode ne donne aucun droit nouveau et ne contourne aucun détecteur d’IA.</p>}
        {superpowersCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Superpowers : {superpowersCatalog.attribution} Sans script ni asset ; aucun agent externe ni git automatique.</p>}
        {paperclipCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Paperclip : {paperclipCatalog.attribution} Sans serveur, démon ni agent externe.</p>}
        {openseoCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack OpenSEO : {openseoCatalog.attribution} Sans serveur MCP ni API DataForSEO.</p>}
        {artexCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack ARTEX : {artexCatalog.attribution} Sans scanner ni serveur.</p>}
        {umamiCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Umami : {umamiCatalog.attribution}</p>}
        {mailflareCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Mailflare : {mailflareCatalog.attribution}</p>}
        {autohedgeCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack AutoHedge : {autohedgeCatalog.attribution}</p>}
        {vibeCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Vibe-Trading : {vibeCatalog.attribution}</p>}
        {unslopCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Unslop Anything : {unslopCatalog.attribution} {unslopCatalog.license}. Markdown seul, sans script ni asset, source distincte de l’auto-évolution ; méthodes, style et rapport sans droit supplémentaire.</p>}
        {freefallCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Freefall : {freefallCatalog.attribution} {freefallCatalog.license}. Markdown seul, sans script ni asset, source `freefall` distincte de l’auto-évolution ; aucun outil ni droit nouveau, aucun 63e outil.</p>}
        {openLlmVtuberCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack Open-LLM-VTuber : {openLlmVtuberCatalog.attribution} {openLlmVtuberCatalog.license}. Markdown seul, sans Live2D ni cloud, source distincte de l’auto-évolution ; aucun outil ni droit nouveau, aucun 63e outil.</p>}
        {ragAnythingCatalog?.items && <p className="mt-1 text-xs text-ink-dim">Pack RAG-Anything : {ragAnythingCatalog.attribution} {ragAnythingCatalog.license}. Markdown seul, sans Python ni LightRAG ni cloud, source distincte de l’auto-évolution ; aucun outil ni droit nouveau, aucun 63e outil.</p>}
        {imported && <p role="status" className="mt-2 text-xs text-neon">{imported}</p>}
        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {packEntries.map((item) => (
            <li key={item.key} className={`rounded-lg border p-2 text-xs ${item.valid ? 'border-line bg-panel-2' : 'border-rose-400/40 bg-panel-2'}`}>
              <div className="flex items-start justify-between gap-2">
                <label className="flex min-w-0 items-start gap-2">
                  <input type="checkbox" checked={selectedPack.includes(item.key)} onChange={() => togglePack(item.key)} disabled={!item.valid} aria-label={`Sélectionner ${item.title}`} className="mt-0.5 h-3.5 w-3.5 accent-cyan-400" />
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">{item.title} <span className="font-normal text-ink-dim">({item.pack === 'enquete' ? 'Enquête · ' : item.pack === 'aas' ? 'Pack AAS · ' : item.pack === 'design-dna' ? 'Pack Design DNA · ' : item.pack === 'stickman-video' ? 'Pack Stickman · ' : item.pack === 'ui-ux-pro-max' ? 'Pack UI UX Pro Max · ' : item.pack === 'playwright-mcp' ? 'Pack Playwright MCP · ' : item.pack === 'public-apis' ? 'Pack API publiques · ' : item.pack === 'infisical' ? 'Pack Infisical · ' : item.pack === 'affine' ? 'Pack AFFiNE · ' : item.pack === 'yt-dlp' ? 'Pack yt-dlp · ' : item.pack === 'humanizer' ? 'Pack Humanizer · ' : item.pack === 'superpowers' ? 'Pack Superpowers · ' : item.pack === 'paperclip' ? 'Pack Paperclip · ' : item.pack === 'open-seo' ? 'Pack OpenSEO · ' : item.pack === 'artex' ? 'Pack ARTEX · ' : item.pack === 'umami' ? 'Pack Umami · ' : item.pack === 'mailflare' ? 'Pack Mailflare · ' : item.pack === 'autohedge' ? 'Pack AutoHedge · ' : item.pack === 'vibe-trading' ? 'Pack Vibe-Trading · ' : item.pack === 'unslop-anything' ? 'Pack Unslop Anything · ' : item.pack === 'freefall' ? 'Pack Freefall · ' : item.pack === 'open-llm-vtuber' ? 'Pack Open-LLM-VTuber · ' : item.pack === 'rag-anything' ? 'Pack RAG-Anything · ' : ''}{item.kind === 'skill' ? 'compétence' : 'commande'} · {item.chars}/{item.maxChars} car.)</span></span>
                    <span className="block text-ink-dim">{item.description}</span>
                    {!item.valid && <span className="mt-1 block text-rose-200">{item.error}</span>}
                    {itemMsg[item.key] && <span className="mt-1 block text-neon">{itemMsg[item.key]}</span>}
                  </span>
                </label>
                <button type="button" onClick={() => void importSelection([item.key])} disabled={Boolean(busy) || !item.valid} className="shrink-0 rounded-lg border border-line px-2 py-1 text-[11px] text-ink hover:bg-panel disabled:opacity-40">
                  Importer
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <DesignPassportsPanel />
      <GoalsRolesPanel />
      <ContratsPanel />
    </section>
  );
}
