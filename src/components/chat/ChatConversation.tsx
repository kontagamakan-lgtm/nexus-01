import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  LoaderCircle,
  Cpu,
  MessagesSquare,
  Paperclip,
  Scale,
  Send,
  Square,
  Trash2,
  TriangleAlert,
  Users,
} from 'lucide-react';
import BrandMark from '../BrandMark';
import { MessageAttachments, PendingAttachments } from '../ChatAttachments';
import GeometricMetrics from '../GeometricMetrics';
import HexDictationButton from '../HexDictationButton'; import VoiceInputButton from '../VoiceInputButton'; import VoiceReadButton from '../VoiceReadButton';
import ModelViewer3D from '../model-viewer/ModelViewer3D';
import { ConfirmDialog } from '../Modal';
import { useToast } from '../toast-context';
import { formatDate } from '../../lib/constants';
import { api, errorMessage } from '../../lib/ipc';
import { newId } from '../../lib/id';
import { scrollToEnd } from '../../lib/scroll';
import type { ChatAttachment, ChatMessage, LiveAnswer, ModelRow, ScultaLibraryEntry, SkillSummary } from '../../lib/types';

function monotonicNow(): number {
  return Date.now();
}

const SUGGESTIONS = [
  'Comment choisis-tu la meilleure réponse ?',
  'Explique-moi le rôle du poids dans la sélection',
  'Écris une fonction qui inverse une chaîne',
];

const MAX_CHAT_ATTACHMENTS = 10;

function mergeAttachmentList(current: ChatAttachment[], incoming: ChatAttachment[]) {
  const next = [...current];
  let skipped = 0;
  for (const item of incoming) {
    if (!item?.id || next.some((row) => row.id === item.id || (item.path && row.path === item.path))) continue;
    if (next.length >= MAX_CHAT_ATTACHMENTS) {
      skipped += 1;
      continue;
    }
    next.push(item);
  }
  return { attachments: next, added: next.length > current.length, skipped };
}

type ChatConversationProps = {
  conversationId?: string;
  onTitle?: (id: string, title: string) => void;
};

export default function ChatConversation({ conversationId = 'main', onTitle }: ChatConversationProps) {
  const { push } = useToast();
  const isMainConversation = conversationId === 'main';
  const domId = (base: string) => (isMainConversation ? base : `${base}-${conversationId}`);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeModels, setActiveModels] = useState(0);
  const [models, setModels] = useState<ModelRow[]>([]);
  const [modelId, setModelId] = useState('');
  const [parallel, setParallel] = useState(4);
  const [scultaEnabled, setScultaEnabled] = useState(false);
  const [scultaUnit, setScultaUnit] = useState('mm');
  const [voiceSttEnabled, setVoiceSttEnabled] = useState(false);
  const [voiceTtsEnabled, setVoiceTtsEnabled] = useState(false);
  const [voiceTtsEngine, setVoiceTtsEngine] = useState<'system' | 'chatterbox'>('system');
  const [voiceChatterboxAutoFallback, setVoiceChatterboxAutoFallback] = useState(true);
  const [comparison3d, setComparison3d] = useState(false);
  const [live, setLive] = useState<LiveAnswer[]>([]);
  const [cadItems, setCadItems] = useState<ScultaLibraryEntry[]>([]);
  const [viewerId, setViewerId] = useState('');
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [skillId, setSkillId] = useState('');
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [attachingKind, setAttachingKind] = useState<'file' | 'folder' | null>(null);
  const [dragging, setDragging] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [stopping, setStopping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<string | null>(null);
  const attachmentsRef = useRef<ChatAttachment[]>([]);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [list, stats, library, skillList] = await Promise.all([
          api.chat.list({ conversationId }),
          api.stats.get(),
          api.sculta.library(3).catch(() => [] as ScultaLibraryEntry[]),
          api.skills.list().catch(() => [] as SkillSummary[]),
        ]);
        if (!alive) return;
        setMessages(list);
        setCadItems(library);
        const activeSkills = skillList.filter((skill) => skill.status === 'active');
        setSkills(activeSkills);
        setSkillId((current) =>
          activeSkills.some((skill) => skill.id === current) ? current : '',
        );
        const selectableModelList = stats.models.filter(
          (m) => m.status === 'active' || m.status === 'inactive',
        );
        const activeModelList = selectableModelList.filter((m) => m.status === 'active');
        setModels(selectableModelList);
        setModelId((current) =>
          selectableModelList.some((model) => model.id === current) ? current : '',
        );
        setActiveModels(activeModelList.length);
        setParallel(stats.settings.maxParallel);
        setScultaEnabled(stats.settings.scultaEnabled === true);
        setScultaUnit(stats.settings.scultaUnit || 'mm');
        setVoiceSttEnabled(stats.settings.voiceSttEnabled === true);
        setVoiceTtsEnabled(stats.settings.voiceTtsEnabled === true);
        setVoiceTtsEngine(stats.settings.voiceTtsEngine === 'chatterbox' ? 'chatterbox' : 'system');
        setVoiceChatterboxAutoFallback(stats.settings.voiceChatterboxAutoFallback !== false);
      } catch (err) {
        if (alive) setError(errorMessage(err));
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, thinking]);

  useEffect(() => {
    const first = messages.find((message) => message.role === 'user' && message.content.trim());
    if (first) onTitle?.(conversationId, first.content.replace(/\s+/g, ' ').trim().slice(0, 40));
  }, [messages, onTitle, conversationId]);

  useEffect(() => {
    return api.stream.onDelta((delta) => {
      if (delta.runId !== runRef.current) return;
      setLive((current) => {
        const index = current.findIndex((item) => item.model_id === delta.model_id);
        if (index === -1) {
          return [
            ...current,
            {
              model_id: delta.model_id,
              name: delta.name,
              color: delta.color,
              text: delta.delta,
            },
          ];
        }
        const next = [...current];
        next[index] = { ...next[index], text: next[index].text + delta.delta };
        return next;
      });
    });
  }, []);

  const toggle = (id: string) => {
    setExpanded((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  };

  const selectedSkill = skills.find((skill) => skill.id === skillId) || null;
  const selectedModel = models.find((model) => model.id === modelId) || null;
  const activeOptions = models.filter((model) => model.status === 'active');
  const inactiveOptions = models.filter((model) => model.status === 'inactive');

  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  const appendAttachments = useCallback((incoming: ChatAttachment[]) => {
    if (!Array.isArray(incoming) || incoming.length === 0) return;
    const { attachments: next, added, skipped } = mergeAttachmentList(attachmentsRef.current, incoming);
    if (added) {
      attachmentsRef.current = next;
      setAttachments(next);
    }
    if (skipped > 0) push('Maximum 10 pièces jointes par message.', 'info');
  }, [push]);

  const clearAttachments = useCallback(() => {
    attachmentsRef.current = [];
    setAttachments([]);
  }, []);

  const removeAttachment = (id: string) => {
    const next = attachmentsRef.current.filter((item) => item.id !== id);
    attachmentsRef.current = next;
    setAttachments(next);
  };

  useEffect(() => {
    return api.chat.onDropAttachments((result) => {
      if (!result || result.canceled || thinking) return;
      if (result.error) {
        push(result.error, 'error');
        return;
      }
      appendAttachments(Array.isArray(result.attachments) ? result.attachments : []);
    });
  }, [appendAttachments, push, thinking]);

  const attach = async (kind: 'file' | 'folder') => {
    if (thinking || attachingKind) return;
    setAttachingKind(kind);
    try {
      const picked = (await api.chat.pickAttachment(kind)) as {
        canceled?: boolean;
        attachments?: ChatAttachment[];
      };
      if (picked?.canceled) return;
      appendAttachments(Array.isArray(picked?.attachments) ? picked.attachments : []);
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setAttachingKind(null);
    }
  };

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    const currentAttachments = attachments;
    if ((!text && currentAttachments.length === 0) || thinking) return;
    const content = text || 'Analyse les éléments joints.';
    const runId = newId();
    const startedAt = monotonicNow();
    runRef.current = runId;
    setLive([]);
    setError(null);
    setInput('');
    setThinking(true);
    try {
      const options: { comparison3d: boolean; skillId?: string; modelId?: string; attachmentIds?: string[]; conversationId?: string } = {
        comparison3d: comparison3d && scultaEnabled && !selectedModel,
      };
      if (!isMainConversation) options.conversationId = conversationId;
      if (selectedSkill) options.skillId = selectedSkill.id;
      if (selectedModel) options.modelId = selectedModel.id;
      if (currentAttachments.length > 0) options.attachmentIds = currentAttachments.map((item) => item.id);
      const result = (await api.chat.send(content, runId, options)) as { stopped?: boolean } | null;
      void api.freefall.markTiming({ runId, ms: monotonicNow() - startedAt }).catch(() => undefined);
      if (result?.stopped) {
        setLive([]);
        clearAttachments();
        try {
          const list = await api.chat.list({ conversationId });
          setMessages(list);
          const last = [...list].reverse().find((message) => message.role === 'agent');
          if (last) setExpanded((current) => [...new Set([...current, last.id])]);
        } catch {
          /* le message est enregistré ; il reviendra au prochain chargement */
        }
        push('Message arrêté : les réponses sont gardées dans l’historique, sans juge.', 'info');
        window.dispatchEvent(new Event('nexus:refresh'));
        return;
      }
      const list = await api.chat.list({ conversationId });
      setLive([]);
      setMessages(list);
      clearAttachments();
      const last = [...list].reverse().find((message) => message.role === 'agent');
      if (last) setExpanded((current) => [...new Set([...current, last.id])]);
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      push(message, 'error');
      setInput(text);
    } finally {
      runRef.current = null;
      setThinking(false);
    }
  };

  const stop = async () => {
    const id = runRef.current;
    if (!id) return;
    setStopping(true);
    try {
      await api.run.cancel(id);
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setStopping(false);
    }
  };

  const clear = async () => {
    setClearing(true);
    try {
      await api.chat.clear({ conversationId });
      setMessages([]);
      clearAttachments();
      setExpanded([]);
      push('Conversation effacée.', 'success');
      setConfirmClear(false);
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setClearing(false);
    }
  };

  const comparisonLimit = Math.min(activeModels, Math.max(2, parallel));
  const sendCount = selectedModel
    ? 1
    : comparison3d && scultaEnabled
      ? Math.max(1, comparisonLimit)
      : Math.max(1, Math.min(activeModels, parallel));

  return (
    <div
      className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-line bg-panel"
      onDragEnter={(event) => {
        if (!Array.from(event.dataTransfer?.types || []).includes('Files') || thinking || attachingKind) return;
        event.preventDefault();
        dragDepthRef.current += 1;
        setDragging(true);
      }}
      onDragOver={(event) => {
        if (!Array.from(event.dataTransfer?.types || []).includes('Files') || thinking || attachingKind) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={(event) => {
        if (!Array.from(event.dataTransfer?.types || []).includes('Files')) return;
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setDragging(false);
      }}
      onDrop={(event) => {
        if (Array.from(event.dataTransfer?.types || []).includes('Files')) event.preventDefault();
        dragDepthRef.current = 0;
        setDragging(false);
      }}
    >
      {dragging && !thinking && (
        <div
          role="region"
          aria-label="Zone de dépôt des pièces jointes"
          className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-neon bg-void/85 p-6 text-center backdrop-blur-sm"
        >
          <div>
            <Paperclip className="mx-auto mb-2 h-7 w-7 text-neon" aria-hidden="true" />
            <p className="font-semibold">Déposez les fichiers ou dossiers ici</p>
            <p className="mt-1 text-xs text-ink-dim">
              Même préparation et même limite de {MAX_CHAT_ATTACHMENTS} pièces jointes.
            </p>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark className="h-9 w-9 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold">NEXUS-01</p>
            <p className="truncate font-mono text-[11px] uppercase tracking-widest text-ink-dim">
              réponses de vos modèles
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={comparison3d}
            aria-label="Comparaison 3D Sculta"
            disabled={!scultaEnabled || thinking}
            onClick={() => {
              const next = !comparison3d;
              setComparison3d(next);
              if (next) setModelId('');
            }}
            title={
              scultaEnabled
                ? `Jusqu’à ${comparisonLimit} modèle(s) actif(s) interrogé(s) (limite maxParallel, au moins 2 si disponibles)`
                : 'Activez « CAO 3D avec Sculta » dans Paramètres'
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              comparison3d
                ? 'border-neon/60 bg-neon/10 text-neon'
                : 'border-line bg-panel-2 text-ink-dim hover:text-ink'
            }`}
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Comparaison 3D</span>
            <span className="sm:hidden">3D</span>
          </button>
          <span className="hidden items-center gap-1.5 rounded-md border border-line bg-panel-2 px-3 py-1 font-mono text-[11px] text-ink-dim sm:inline-flex">
            <Users className="h-3 w-3 text-neon" aria-hidden="true" />{' '}
            {comparison3d && scultaEnabled
              ? `${comparisonLimit} interrogé(s) / ${activeModels} actif(s)`
              : selectedModel
                ? '1 modèle choisi'
                : `${activeModels} actif(s)`}
          </span>
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            disabled={messages.length === 0 || thinking}
            className="rounded-lg border border-line p-2 text-ink-dim transition hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-30"
            aria-label="Effacer la conversation"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6" role="log" aria-label="Conversation">
        {messages.length === 0 && !thinking && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <MessagesSquare className="mb-3 h-9 w-9 text-neon/50" aria-hidden="true" />
            <p className="font-semibold">Démarrez la conversation</p>
            <p className="mt-1 max-w-sm text-sm text-ink-dim">
              Chaque message part vers le modèle choisi, ou vers vos modèles actifs par défaut.
              La meilleure réponse est retenue et affichée ici.
            </p>
            <p className="mt-2 max-w-sm text-xs text-ink-dim">
              Les 10 derniers messages accompagnent chaque question pour garder le fil.
            </p>
          </div>
        )}

        {messages.map((message) => {
          const isAgent = message.role === 'agent';
          const open = expanded.includes(message.id);
          const answered = message.scores?.filter((row) => !row.failed).length ?? 0;
          const failedCount = (message.scores?.length ?? 0) - answered;
          return (
            <div
              key={message.id}
              className={`flex items-start gap-3 ${isAgent ? '' : 'flex-row-reverse'}`}
            >
              {isAgent ? (
                <BrandMark className="mt-0.5 h-8 w-8 shrink-0" />
              ) : (
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-panel-2 font-mono text-[11px] text-ink-dim">
                  VOUS
                </span>
              )}
              <div className={`min-w-0 max-w-[85%] sm:max-w-[75%] ${isAgent ? '' : 'text-right'}`}>
                <div
                  className={`inline-block rounded-2xl px-4 py-3 text-left text-sm leading-relaxed whitespace-pre-wrap ${
                    isAgent
                      ? 'rounded-tl-sm border border-line bg-panel-2'
                      : 'rounded-tr-sm bg-neon/15'
                  }`}
                >
                  {message.content}
                </div>
                {!isAgent && message.attachments && message.attachments.length > 0 && (
                  <MessageAttachments items={message.attachments} />
                )}
                {isAgent && (
                  <div className="mt-1">
                    <VoiceReadButton
                      text={message.content}
                      enabled={voiceTtsEnabled}
                      engine={voiceTtsEngine}
                      fallback={voiceChatterboxAutoFallback}
                    />
                  </div>
                )}

                {isAgent && message.scores && message.scores.length > 0 && (
                  <div className="mt-2 rounded-xl border border-line/70 bg-panel-2/60 px-3 py-2 text-left">
                    <button
                      type="button"
                      onClick={() => toggle(message.id)}
                      aria-expanded={open}
                      className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-neon"
                    >
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {message.comparison_mode === '3d' ? 'Comparaison 3D · ' : ''}
                      {answered} réponse(s), 1 retenue
                      {failedCount > 0 ? ` · ${failedCount} échec(s)` : ''}
                      {open ? (
                        <ChevronUp className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                    {open && message.comparison_mode === '3d' && message.target_dimensions?.length === 3 && (
                      <p className="mt-2 font-mono text-[11px] text-ink-dim">
                        Cible : {message.target_dimensions.join(' × ')} {scultaUnit}
                      </p>
                    )}
                    {open && (
                      <ul className="mt-2 space-y-2">
                        {[...message.scores]
                          .sort((a, b) => b.score - a.score)
                          .map((candidate, index) => {
                            const failed = Boolean(candidate.failed);
                            return (
                              <li
                                key={candidate.model_id}
                                className={`rounded-lg p-2.5 ${
                                  failed
                                    ? 'border border-rose-500/30 bg-rose-500/[0.06]'
                                    : index === 0
                                      ? 'border border-neon-lime/30 bg-neon-lime/[0.06]'
                                      : 'bg-void/50'
                                }`}
                              >
                                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                  <span
                                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: candidate.color }}
                                    aria-hidden="true"
                                  />
                                  <span className="font-semibold text-ink">{candidate.name}</span>
                                  <span className="text-ink-dim">{candidate.provider}</span>
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[11px] uppercase ${
                                      failed
                                        ? 'bg-rose-500/15 text-rose-200'
                                        : index === 0
                                          ? 'bg-neon-lime/15 text-neon-lime'
                                          : 'bg-panel text-ink-dim'
                                    }`}
                                  >
                                    {failed ? 'échec' : index === 0 ? 'retenue' : 'écartée'}
                                  </span>
                                  <span
                                    className="ml-auto"
                                    style={{ color: failed ? '#fb7185' : candidate.color }}
                                  >
                                    {failed ? '-' : `${(candidate.score * 100).toFixed(0)}/100`}
                                  </span>
                                </div>
                                {!failed && candidate.geometric && (
                                  <div className="mt-2">
                                    <GeometricMetrics geometric={candidate.geometric} compact />
                                  </div>
                                )}
                                {failed ? (
                                  <div className="mt-1 space-y-1.5">
                                    {candidate.output && (
                                      <div>
                                        <p className="mb-0.5 font-mono text-[11px] uppercase tracking-wider text-ink-dim">
                                          Texte reçu avant l'échec
                                        </p>
                                        <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-md border border-line bg-panel-2 px-2 py-1.5 text-xs leading-relaxed text-ink-dim">
                                          {candidate.output}
                                        </p>
                                      </div>
                                    )}
                                    <p className="whitespace-pre-wrap rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1.5 text-xs leading-relaxed text-rose-200">
                                      {candidate.error}
                                    </p>
                                  </div>
                                ) : (
                                  <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-ink-dim">
                                    {candidate.output}
                                  </p>
                                )}
                              </li>
                            );
                          })}
                      </ul>
                    )}
                  </div>
                )}

                <p className={`mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-ink-dim ${isAgent ? '' : 'justify-end'}`}>
                  {!isAgent && message.model_name && (
                    <>
                      <span className="rounded bg-neon/10 px-1.5 py-0.5 text-neon">
                        Modèle : {message.model_name}
                      </span>
                      <span>·</span>
                    </>
                  )}
                  {!isAgent && (message.skill_title || message.skill_name) && (
                    <>
                      <span className="rounded bg-neon/10 px-1.5 py-0.5 text-neon">
                        Compétence : {message.skill_title || message.skill_name}
                      </span>
                      <span>·</span>
                    </>
                  )}
                  {isAgent && (
                    <>
                      <span>{message.author || 'NEXUS-01'}</span>
                      {message.comparison_mode === '3d' && (
                        <>
                          <span>·</span>
                          <span className="rounded bg-neon/10 px-1.5 py-0.5 text-neon">3D Sculta</span>
                        </>
                      )}
                      <span>·</span>
                      <span className={message.score_source && message.score_source !== 'heuristique' ? 'text-neon' : ''}>
                        <Scale className="mr-1 inline h-3 w-3" aria-hidden="true" />
                        {message.score_source === 'juge'
                          ? `juge : ${message.judge_model || 'modèle'}`
                          : message.score_source === 'geometrique'
                            ? 'géométrie Sculta'
                            : 'estimation'}
                      </span>
                      <span>·</span>
                    </>
                  )}
                  <span>{formatDate(message.created_at)}</span>
                </p>
              </div>
            </div>
          );
        })}

        {thinking && (
          <div className="flex items-start gap-3">
            <BrandMark className="mt-0.5 h-8 w-8 shrink-0" />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="flex items-center gap-2 font-mono text-[11px] text-ink-dim">
                <LoaderCircle className="h-3.5 w-3.5 animate-spin text-neon" aria-hidden="true" />
                {live.length === 0
                  ? `Envoi à ${sendCount} modèle(s)…`
                  : `${live.length} modèle(s) écrivent…`}
              </p>
              {live.map((answer) => (
                <div
                  key={answer.model_id}
                  className="rounded-2xl rounded-tl-sm border border-line bg-panel-2 px-4 py-3"
                >
                  <div className="mb-1 flex items-center gap-2 font-mono text-[11px] text-ink-dim">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: answer.color }}
                      aria-hidden="true"
                    />
                    {answer.name}
                  </div>
                  <p ref={scrollToEnd} className="stream-text">
                    {answer.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200"
          >
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      {cadItems.length > 0 && (
        <div className="border-t border-line px-3 py-2 sm:px-4">
          <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-dim">
            Créations 3D récentes
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {cadItems.map((item) => {
              const open = viewerId === item.id;
              return (
                <div
                  key={item.id}
                  className="flex min-w-[13rem] max-w-[18rem] flex-col gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 py-2"
                >
                  <div className="flex items-center gap-2">
                    {item.previewDataUrl ? (
                      <img
                        src={item.previewDataUrl}
                        alt={`Aperçu de ${item.title}`}
                        className="h-10 w-10 shrink-0 rounded border border-line bg-void object-contain"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-line bg-void text-neon">
                        <Box className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{item.title}</p>
                      <p className="truncate font-mono text-[10px] text-ink-dim">
                        {item.format.toUpperCase()} · {item.path || 'sans fichier'}{item.brainPath ? ' · Obsidian' : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    id={domId(`chat-viewer-toggle-${item.id}`)}
                    onClick={() => setViewerId((current) => (current === item.id ? '' : item.id))}
                    aria-expanded={open}
                    aria-controls={domId('chat-viewer')}
                    className="rounded-lg border border-line px-2 py-1 text-[11px] font-semibold text-neon transition hover:bg-panel"
                  >
                    {open ? 'Fermer le visualiseur 3D' : 'Ouvrir le visualiseur 3D'}
                  </button>
                </div>
              );
            })}
          </div>
          {cadItems
            .filter((item) => item.id === viewerId)
            .map((item) => (
              <div key={item.id} className="mt-3">
                <ModelViewer3D
                  key={item.id}
                  idPrefix={isMainConversation ? 'chat' : `chat-${conversationId}`}
                  source={null}
                  parts={undefined}
                  unit={scultaUnit}
                  previewDataUrl={item.previewDataUrl}
                  title={`Visualiseur 3D local · ${item.title}`}
                />
                <p className="mt-1 text-[11px] text-ink-dim">
                  La bibliothèque conserve l’aperçu PNG/SVG, pas le maillage. Ouvrez le fichier exporté
                  (.glb, .stl, .obj ou .3mf) pour l’afficher en 3D.
                </p>
              </div>
            ))}
        </div>
      )}

      <div className="border-t border-line p-3 sm:p-4">
        {comparison3d && scultaEnabled && (
          <p className="mb-2 flex items-start gap-2 rounded-lg border border-neon/30 bg-neon/[0.06] px-3 py-1.5 text-[11px] text-ink-dim">
            <Box className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neon" aria-hidden="true" />
            Comparaison 3D : {comparisonLimit} modèle(s) actif(s) interrogé(s) sur {activeModels}
            (limite : maxParallel, au moins 2 si disponibles) ; chacun produit un script Sculta-Pipe
            mesuré par Sculta (étanchéité, dimensions, défauts).
          </p>
        )}
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <label
            htmlFor={domId('chat-model')}
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-dim"
          >
            <Cpu className="h-3.5 w-3.5 text-neon" aria-hidden="true" />
            Modèle
          </label>
          <select
            id={domId('chat-model')}
            aria-label="Modèle pour le chat"
            value={selectedModel ? selectedModel.id : ''}
            onChange={(event) => {
              const next = event.target.value;
              setModelId(next);
              if (next) setComparison3d(false);
            }}
            disabled={thinking || models.length === 0}
            className="max-w-full rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-xs text-ink transition focus:border-neon/60 disabled:cursor-not-allowed disabled:opacity-50 sm:max-w-xs"
          >
            <option value="">
              {models.length === 0
                ? 'Aucun modèle actif'
                : activeModels === 0
                  ? 'Automatique (aucun modèle actif)'
                  : 'Automatique (sélection par défaut)'}
            </option>
            {activeOptions.length > 0 && (
              <optgroup label="Modèles actifs">
                {activeOptions.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name} · {model.provider}
                  </option>
                ))}
              </optgroup>
            )}
            {inactiveOptions.length > 0 && (
              <optgroup label="Modèles inactifs (pour ce message uniquement)">
                {inactiveOptions.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name} · {model.provider} (inactif)
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <span className="text-[11px] text-ink-dim">
            {selectedModel
              ? selectedModel.status === 'inactive'
                ? 'Modèle inactif : utilisé pour ce message uniquement, sans l’activer dans la page Modèles.'
                : 'Les messages partent uniquement vers ce modèle.'
              : activeModels === 0 && models.length > 0
                ? 'Automatique impossible sans modèle actif. Choisissez un modèle inactif pour ce message.'
                : 'Par défaut : NEXUS interroge les modèles actifs et retient la meilleure réponse.'}
          </span>
        </div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <label
            htmlFor={domId('chat-skill')}
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-dim"
          >
            <BookOpen className="h-3.5 w-3.5 text-neon" aria-hidden="true" />
            Compétence
          </label>
          <select
            id={domId('chat-skill')}
            aria-label="Compétence pour le chat"
            value={selectedSkill ? selectedSkill.id : ''}
            onChange={(event) => setSkillId(event.target.value)}
            disabled={thinking || skills.length === 0}
            className="max-w-full rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-xs text-ink transition focus:border-neon/60 disabled:cursor-not-allowed disabled:opacity-50 sm:max-w-xs"
          >
            <option value="">
              {skills.length === 0 ? 'Aucune compétence active' : 'Aucune (réponse normale)'}
            </option>
            {skills.map((skill) => (
              <option key={skill.id} value={skill.id}>
                {skill.title || skill.name}
              </option>
            ))}
          </select>
          {selectedSkill && (
            <span
              className="min-w-0 flex-1 truncate text-[11px] text-ink-dim"
              title={selectedSkill.description}
            >
              {selectedSkill.description}
            </span>
          )}
        </div>
        <div className="mb-2 flex flex-wrap gap-2">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => void send(suggestion)}
              disabled={thinking || Boolean(attachingKind)}
              className="rounded-lg border border-line bg-panel-2 px-3 py-1 text-xs text-ink-dim transition hover:border-neon/40 hover:text-ink disabled:opacity-40"
            >
              {suggestion}
            </button>
          ))}
        </div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-dim">
            <Paperclip className="h-3.5 w-3.5 text-neon" aria-hidden="true" />
            Joindre
          </span>
          <button
            type="button"
            onClick={() => void attach('file')}
            disabled={thinking || Boolean(attachingKind)}
            aria-label="Joindre un fichier ou un logiciel"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-[11px] font-semibold text-ink-dim transition hover:border-neon/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            {attachingKind === 'file' ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Fichier ou logiciel
          </button>
          <button
            type="button"
            onClick={() => void attach('folder')}
            disabled={thinking || Boolean(attachingKind)}
            aria-label="Joindre un dossier"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-[11px] font-semibold text-ink-dim transition hover:border-neon/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            {attachingKind === 'folder' ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Dossier
          </button>
          <span className="text-[11px] text-ink-dim">
            Tous les types, sans filtre. Vous pouvez aussi glisser-déposer ici.
          </span>
        </div>
        <PendingAttachments
          items={attachments}
          disabled={thinking || Boolean(attachingKind)}
          onRemove={removeAttachment}
        />
        <div className="flex items-end gap-2">
          <label htmlFor={domId('chat-input')} className="sr-only">
            Votre message
          </label>
          <textarea
            id={domId('chat-input')}
            rows={1}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            placeholder={
              comparison3d && scultaEnabled
                ? 'Décrivez la pièce 3D (ex. cube 20 × 20 × 20 mm)… (Entrée pour envoyer)'
                : "Écrivez à l'agent… (Entrée pour envoyer)"
            }
            className="max-h-32 flex-1 resize-none rounded-xl border border-line bg-panel-2 px-4 py-3 text-sm transition focus:border-neon/60"
          />
          <HexDictationButton
            onText={(text) => setInput((current) => `${current ? `${current} ` : ''}${text}`)}
          />
          <VoiceInputButton
            enabled={voiceSttEnabled}
            onText={(text) => setInput((current) => `${current ? `${current} ` : ''}${text}`)}
          />
          {thinking ? (
            <button
              type="button"
              onClick={() => void stop()}
              disabled={stopping}
              className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Arrêter la réponse"
            >
              {stopping ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Square className="h-4 w-4" aria-hidden="true" />
              )}
              {stopping ? 'Arrêt…' : 'Arrêter'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void send()}
              disabled={(!input.trim() && attachments.length === 0) || Boolean(attachingKind)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-neon text-void transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Envoyer le message"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Effacer la conversation ?"
        message="Les messages et leurs détails seront supprimés de cet ordinateur. Les statistiques des modèles restent."
        confirmLabel="Effacer"
        busy={clearing}
        onConfirm={() => void clear()}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
