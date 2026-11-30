import { memo, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Command,
  Cpu,
  Eye,
  FileCode2,
  FileJson,
  FileText,
  FileUp,
  FolderGit2,
  GitBranch,
  Layers,
  Maximize2,
  Menu,
  Minimize2,
  MonitorDown,
  MonitorSmartphone,
  MoreVertical,
  Palette,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  Settings,
  Sparkles,
  Square,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { ResolvedContextConfig } from '@/lib/importer';
import { estimateCostNumber, THINKING_LEVEL_META, type ModelInfo } from '@/lib/models';
import { useActiveStream, useIsStreamingActive } from '@/lib/streamStore';
import { cn } from '@/lib/utils';
import type {
  Conversation,
  KeyPoolSummary,
  ThemeSkin,
  ThinkingLevel,
} from '@/types/chat';

export interface StudioHeaderProps {
  zenMode: boolean;
  onToggleZenMode: () => void;
  onOpenMobileSidebar: () => void;

  // Model & Reasoning info (untuk status card & telemetry)
  currentModelInfo: ModelInfo;
  thinkingEnabled: boolean;
  effectiveThinkingLevel: ThinkingLevel;

  // Active Conversation / Session
  activeConversation: Conversation | null;
  onRenameConversation: (id: string, title: string) => void;
  onTogglePinConversation: (id: string) => void;
  onExportConversation: (format: 'md' | 'json') => void;
  onStopStream: () => void;

  // Context & Telemetry
  contextTokenEstimate: number;
  contextUsagePct: number;
  isContextOverFreeTier: boolean;
  activeContextConfig: ResolvedContextConfig;
  onOpenContextDialog: () => void;

  // Workspace, Device, GitHub, Artifacts
  devicePanelOpen: boolean;
  hasActiveDeviceFrame: boolean;
  onToggleDevicePanel: () => void;
  workspaceOpen: boolean;
  onToggleWorkspace: () => void;
  conversationArtifactsCount: number;
  hasActiveArtifact: boolean;
  onOpenLatestArtifact: () => void;
  onOpenGithubDialog: () => void;
  onOpenImportDialog: () => void;

  // System, Key Pool, Skin, PWA, Settings
  isOnline: boolean;
  demoMode: boolean;
  skin: ThemeSkin;
  onCycleSkin: () => void;
  keyPoolSummary: KeyPoolSummary | null;
  activeKeyPoolCount: number;
  onOpenSettings: () => void;
  onOpenCommandPalette: () => void;
  isStandalone: boolean;
  onInstallApp: () => void;
  needRefresh: boolean;
  pwaChecking: boolean;
  pwaApplying: boolean;
  onCheckPwaUpdate: () => void;
  onApplyPwaUpdate: () => void;
}

const SKIN_LABELS: Record<ThemeSkin, string> = {
  obsidian: 'Obsidian',
  claude: 'Claude Warm',
  aurora: 'Aurora Neon',
  paper: 'Paper Light',
};

const SKIN_SWATCH: Record<ThemeSkin, string> = {
  obsidian: 'bg-blue-500',
  claude: 'bg-orange-500',
  aurora: 'bg-cyan-400',
  paper: 'bg-indigo-600',
};

function HeaderStreamTelemetry({ onStopStream }: { onStopStream: () => void }) {
  const stream = useActiveStream();
  if (!stream) return null;

  const statusLabel = stream.statusText
    ? 'Rotating...'
    : stream.tps > 0
      ? `${stream.tps} tok/s`
      : 'Thinking...';

  return (
    <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/35 bg-primary/10 py-0.5 pl-2 pr-0.5 text-[11px] font-medium text-primary sm:gap-1.5 sm:pl-2.5 sm:pr-1">
      <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
        <span
          className="studio-eq-bar h-2.5 w-[2px] rounded-full bg-primary"
          style={{ animationDelay: '0ms' }}
        />
        <span
          className="studio-eq-bar h-3 w-[2px] rounded-full bg-primary"
          style={{ animationDelay: '180ms' }}
        />
        <span
          className="studio-eq-bar h-2 w-[2px] rounded-full bg-primary"
          style={{ animationDelay: '340ms' }}
        />
      </span>
      <span className="hidden font-mono tabular-nums sm:inline">{statusLabel}</span>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onStopStream}
            className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-primary transition-colors hover:bg-destructive hover:text-destructive-foreground"
            aria-label="Hentikan generasi AI"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
          </button>
        </TooltipTrigger>
        <TooltipContent>Stop generasi ({statusLabel})</TooltipContent>
      </Tooltip>
    </div>
  );
}

function HeaderStreamProgressLine() {
  const isStreaming = useIsStreamingActive();
  if (!isStreaming) return null;
  return (
    <div
      className="studio-header-stream-bar pointer-events-none h-[2px]"
      aria-hidden="true"
    />
  );
}

function CircularContextRing({
  pct,
  warning,
  compacted,
}: {
  pct: number;
  warning: boolean;
  compacted: boolean;
}) {
  const radius = 6;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(4, Math.min(100, pct));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <svg viewBox="0 0 16 16" className="h-4 w-4 -rotate-90 shrink-0" aria-hidden="true">
      <circle
        cx="8"
        cy="8"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className="opacity-20"
      />
      <circle
        cx="8"
        cy="8"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className={cn(
          'transition-all duration-300',
          warning ? 'text-amber-400' : compacted ? 'text-emerald-400' : 'text-primary'
        )}
      />
    </svg>
  );
}

export const StudioHeader = memo(function StudioHeader({
  zenMode,
  onToggleZenMode,
  onOpenMobileSidebar,
  currentModelInfo,
  thinkingEnabled,
  effectiveThinkingLevel,
  activeConversation,
  onRenameConversation,
  onTogglePinConversation,
  onExportConversation,
  onStopStream,
  contextTokenEstimate,
  contextUsagePct,
  isContextOverFreeTier,
  activeContextConfig,
  onOpenContextDialog,
  devicePanelOpen,
  hasActiveDeviceFrame,
  onToggleDevicePanel,
  workspaceOpen,
  onToggleWorkspace,
  conversationArtifactsCount,
  hasActiveArtifact,
  onOpenLatestArtifact,
  onOpenGithubDialog,
  onOpenImportDialog,
  isOnline,
  demoMode,
  skin,
  onCycleSkin,
  keyPoolSummary,
  activeKeyPoolCount,
  onOpenSettings,
  onOpenCommandPalette,
  isStandalone,
  onInstallApp,
  needRefresh,
  pwaChecking,
  pwaApplying,
  onCheckPwaUpdate,
  onApplyPwaUpdate,
}: StudioHeaderProps) {
  const [sessionPopoverOpen, setSessionPopoverOpen] = useState(false);
  const [contextPopoverOpen, setContextPopoverOpen] = useState(false);
  const [studioMenuOpen, setStudioMenuOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');

  const runMenuAction = (action: () => void) => {
    setStudioMenuOpen(false);
    action();
  };

  useEffect(() => {
    setEditingTitle(false);
    setDraftTitle(activeConversation?.title || '');
  }, [activeConversation?.id, activeConversation?.title]);

  const workspaceFileCount = Object.keys(activeConversation?.workspace?.files || {}).length;
  const vmTotalFiles = activeConversation?.workspace?.vmTotalFiles;
  const isVmBacked = Boolean(activeConversation?.workspace?.vmBacked);
  const githubProject = activeConversation?.githubProject;
  const isSplitPaneOpen = workspaceOpen || devicePanelOpen || hasActiveArtifact;

  const sessionStats = useMemo(() => {
    if (!activeConversation) return null;
    let totalCost = 0;
    let totalPrompt = 0;
    let totalCompletion = 0;
    for (const msg of activeConversation.messages) {
      if (msg.usage) {
        totalPrompt += msg.usage.promptTokenCount ?? 0;
        totalCompletion += msg.usage.candidatesTokenCount ?? 0;
        totalCost += estimateCostNumber(msg.model || activeConversation.model, msg.usage);
      }
    }
    return {
      messageCount: activeConversation.messages.length,
      totalCost,
      totalTokens: totalPrompt + totalCompletion,
    };
  }, [activeConversation]);

  const handleSaveRename = () => {
    if (!activeConversation) return;
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== activeConversation.title) {
      onRenameConversation(activeConversation.id, trimmed);
    }
    setEditingTitle(false);
  };

  const hasPoolIssues =
    !demoMode &&
    Boolean(
      keyPoolSummary &&
        keyPoolSummary.total > 0 &&
        (keyPoolSummary.cooldown > 0 || keyPoolSummary.invalid > 0)
    );
  const hasInvalidKeys = Boolean(keyPoolSummary && keyPoolSummary.invalid > 0);

  const sseLabel = demoMode
    ? 'Demo SSE'
    : hasPoolIssues && keyPoolSummary
      ? `${keyPoolSummary.ready}/${keyPoolSummary.total} Keys`
      : activeKeyPoolCount > 1
        ? `${activeKeyPoolCount} Keys`
        : 'Live SSE';

  const contextModeLabel =
    activeContextConfig.contextMode === 'smart-rolling'
      ? `Smart Rolling (${activeContextConfig.recentMessages})`
      : activeContextConfig.contextMode === 'sliding-window'
        ? `Sliding Window (${activeContextConfig.recentMessages})`
        : 'Full History';

  return (
    <header className="studio-header-shell z-20 grid h-[52px] shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 overflow-hidden border-b border-border/70 px-2.5 sm:h-[56px] sm:gap-3 sm:px-3.5">
      {/* LEFT COLUMN (strictly bounded by grid 1fr): Mobile Menu + Active Session Title / Brand + Live Telemetry */}
      <div className="flex min-w-0 items-center gap-1.5 overflow-hidden sm:gap-2">
        {!zenMode && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onOpenMobileSidebar}
            className="studio-header-pill h-8 w-8 shrink-0 rounded-xl border border-border/60 md:hidden"
            aria-label="Buka menu navigasi"
          >
            <Menu className="h-[17px] w-[17px]" />
          </Button>
        )}

        {activeConversation ? (
          <Popover open={sessionPopoverOpen} onOpenChange={setSessionPopoverOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="studio-header-capsule group flex h-8 min-w-0 max-w-full items-center gap-1.5 overflow-hidden rounded-full border border-border/55 px-2.5 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent/70 sm:px-3"
                title={`${activeConversation.title} — klik untuk detail & aksi sesi`}
              >
                {activeConversation.pinned ? (
                  <Pin className="h-3 w-3 shrink-0 text-amber-400" />
                ) : (
                  <Sparkles className="h-3 w-3 shrink-0 text-primary/80" />
                )}
                <span className="min-w-0 truncate font-medium">{activeConversation.title}</span>
                {activeConversation.builderMode === 'emergent' && (
                  <Badge
                    variant="secondary"
                    className="hidden h-4 shrink-0 rounded border border-emerald-500/25 bg-emerald-500/10 px-1 text-[9px] font-semibold text-emerald-400 sm:inline-flex"
                  >
                    IDE
                  </Badge>
                )}
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-80 p-3.5">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Active Session
                    </p>
                    {editingTitle ? (
                      <div className="mt-1 flex items-center gap-1">
                        <Input
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveRename();
                            if (e.key === 'Escape') {
                              setDraftTitle(activeConversation.title);
                              setEditingTitle(false);
                            }
                          }}
                          autoFocus
                          className="h-7 text-xs"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="secondary"
                          onClick={handleSaveRename}
                          className="h-7 w-7 shrink-0"
                          aria-label="Simpan judul"
                        >
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            setDraftTitle(activeConversation.title);
                            setEditingTitle(false);
                          }}
                          className="h-7 w-7 shrink-0"
                          aria-label="Batal"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <h4 className="truncate text-sm font-semibold text-foreground">
                          {activeConversation.title}
                        </h4>
                        <button
                          type="button"
                          onClick={() => {
                            setDraftTitle(activeConversation.title);
                            setEditingTitle(true);
                          }}
                          className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                          aria-label="Ubah judul sesi"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant={activeConversation.pinned ? 'secondary' : 'ghost'}
                    onClick={() => onTogglePinConversation(activeConversation.id)}
                    className="h-7 w-7 shrink-0"
                    title={activeConversation.pinned ? 'Lepas pin' : 'Sematkan sesi'}
                  >
                    {activeConversation.pinned ? (
                      <PinOff className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <Pin className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>

                {sessionStats && (
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl border bg-muted/35 p-2 text-center">
                    <div>
                      <p className="text-[10px] text-muted-foreground">Pesan</p>
                      <p className="font-mono text-xs font-semibold">
                        {sessionStats.messageCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Total Tok</p>
                      <p className="font-mono text-xs font-semibold">
                        {sessionStats.totalTokens > 0
                          ? `${(sessionStats.totalTokens / 1000).toFixed(1)}k`
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Est. Biaya</p>
                      <p className="font-mono text-xs font-semibold text-emerald-400">
                        {sessionStats.totalCost > 0
                          ? sessionStats.totalCost < 0.0001
                            ? '<$0.0001'
                            : `$${sessionStats.totalCost.toFixed(4)}`
                          : '$0.00'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSessionPopoverOpen(false);
                      onExportConversation('md');
                    }}
                    className="h-7 flex-1 gap-1.5 text-xs"
                  >
                    <FileText className="h-3 w-3" />
                    Export .md
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSessionPopoverOpen(false);
                      onExportConversation('json');
                    }}
                    className="h-7 flex-1 gap-1.5 text-xs"
                  >
                    <FileJson className="h-3 w-3" />
                    Export .json
                  </Button>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        ) : (
          <div className="studio-header-capsule inline-flex h-8 min-w-0 items-center gap-2 rounded-full border border-border/55 px-3 text-xs font-semibold text-foreground">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="truncate">Adam Studio</span>
          </div>
        )}

        <HeaderStreamTelemetry onStopStream={onStopStream} />
      </div>

      {/* RIGHT COLUMN (auto, never overlaps left): Clean Grouped Dock + System Controls */}
      <div className="flex shrink-0 items-center gap-1.5">
        {!isOnline && (
          <Badge variant="destructive" className="h-7 shrink-0 gap-1 rounded-full px-2 text-[10px]">
            <WifiOff className="h-3 w-3" />
            <span className="hidden md:inline">Offline</span>
          </Badge>
        )}

        {/* DOCK 1: Workspace, Device, GitHub, Canvas, Context */}
        <div className="studio-header-dock flex shrink-0 items-center gap-0.5 rounded-full border border-border/60 p-0.5">
          {/* Device Control Center */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggleDevicePanel}
                className={cn(
                  'hidden h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-medium transition-colors sm:inline-flex',
                  devicePanelOpen
                    ? 'bg-primary/15 text-primary ring-1 ring-primary/35'
                    : 'text-muted-foreground hover:bg-accent/70 hover:text-foreground'
                )}
                aria-label="Device Control Center"
              >
                <span className="relative flex items-center">
                  <MonitorSmartphone className="h-3.5 w-3.5 text-primary" />
                  {hasActiveDeviceFrame && (
                    <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400 ring-1 ring-background" />
                  )}
                </span>
                {!isSplitPaneOpen && <span className="hidden xl:inline">Device</span>}
              </button>
            </TooltipTrigger>
            <TooltipContent>Device Control Center (Desktop & Android)</TooltipContent>
          </Tooltip>

          {/* Emergent Multi-File IDE */}
          {workspaceFileCount > 0 && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onToggleWorkspace}
                  className={cn(
                    'flex h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2 font-mono text-[11px] font-semibold transition-colors sm:px-2.5',
                    workspaceOpen
                      ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/40'
                      : 'text-emerald-400 hover:bg-emerald-500/10'
                  )}
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isVmBacked && vmTotalFiles ? vmTotalFiles : workspaceFileCount}
                  </span>
                  {isVmBacked && !isSplitPaneOpen && (
                    <span className="hidden rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] leading-none lg:inline">
                      VM
                    </span>
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent>
                {isVmBacked
                  ? `Emergent IDE + Daytona VM (${vmTotalFiles ?? workspaceFileCount} total files)`
                  : `Buka Emergent Multi-File IDE (${workspaceFileCount} files)`}
              </TooltipContent>
            </Tooltip>
          )}

          {/* GitHub Repository Trigger */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onOpenGithubDialog}
                className={cn(
                  'hidden h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-medium transition-colors sm:inline-flex',
                  githubProject
                    ? 'bg-primary/15 text-primary ring-1 ring-primary/30'
                    : 'text-muted-foreground hover:bg-accent/70 hover:text-foreground'
                )}
                aria-label="GitHub Repository"
              >
                <span className="relative flex items-center">
                  <FolderGit2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                  {githubProject && (
                    <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-primary ring-1 ring-background" />
                  )}
                </span>
                <span
                  className={cn(
                    'hidden truncate lg:inline',
                    isSplitPaneOpen ? 'max-w-[78px]' : 'max-w-[110px]'
                  )}
                >
                  {githubProject ? githubProject.repo : 'GitHub'}
                </span>
                {githubProject?.branch && !isSplitPaneOpen && (
                  <span className="hidden items-center gap-0.5 rounded bg-background/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground xl:inline-flex">
                    <GitBranch className="h-2.5 w-2.5 shrink-0" />
                    <span className="max-w-[54px] truncate">{githubProject.branch}</span>
                  </span>
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {githubProject
                ? `Terhubung: ${githubProject.owner}/${githubProject.repo} (${githubProject.branch})`
                : 'Hubungkan Repository GitHub ke Sesi Ini'}
            </TooltipContent>
          </Tooltip>

          {/* Canvas Artifacts Trigger */}
          {conversationArtifactsCount > 0 && !hasActiveArtifact && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onOpenLatestArtifact}
                  className="hidden h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent/80 md:inline-flex"
                >
                  <Layers className="h-3.5 w-3.5 text-primary" />
                  {!isSplitPaneOpen && <span className="hidden lg:inline">Canvas</span>}
                  <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-primary">
                    {conversationArtifactsCount}
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent>Buka Artifact Live Preview ({conversationArtifactsCount})</TooltipContent>
            </Tooltip>
          )}

          {/* Import Chat (hanya muncul di desktop lebar saat split-pane tidak terbuka) */}
          {!isSplitPaneOpen && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onOpenImportDialog}
                  className="hidden h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground xl:inline-flex"
                >
                  <FileUp className="h-3.5 w-3.5 text-primary" />
                  <span>Import</span>
                </button>
              </TooltipTrigger>
              <TooltipContent>Impor history chat (.json / .md) sebagai konteks sesi</TooltipContent>
            </Tooltip>
          )}

          {/* Context & Telemetry Gauge Popover */}
          {activeConversation && (
            <Popover open={contextPopoverOpen} onOpenChange={setContextPopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    'flex h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2 text-[11px] font-medium transition-colors sm:px-2.5',
                    isContextOverFreeTier
                      ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/45 hover:bg-amber-500/25'
                      : activeConversation.compactedContext
                        ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/35 hover:bg-emerald-500/20'
                        : 'text-muted-foreground hover:bg-accent/70 hover:text-foreground'
                  )}
                  title="Telemetry Context Window"
                >
                  <CircularContextRing
                    pct={contextUsagePct}
                    warning={isContextOverFreeTier}
                    compacted={Boolean(activeConversation.compactedContext)}
                  />
                  <span className="font-mono tabular-nums">
                    {(contextTokenEstimate / 1000).toFixed(1)}k
                    {!isSplitPaneOpen && <span className="hidden lg:inline"> ctx</span>}
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-3.5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
                        <Cpu className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="text-xs font-semibold">Context Telemetry</p>
                        <p className="text-[11px] text-muted-foreground">{contextModeLabel}</p>
                      </div>
                    </div>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {contextUsagePct}%
                    </Badge>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-muted-foreground">Estimasi payload aktif</span>
                      <span className="font-mono font-semibold text-foreground">
                        {contextTokenEstimate.toLocaleString()} /{' '}
                        {currentModelInfo.contextLimit.toLocaleString()} tok
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          isContextOverFreeTier
                            ? 'bg-amber-400'
                            : activeConversation.compactedContext
                              ? 'bg-emerald-400'
                              : 'bg-primary'
                        )}
                        style={{ width: `${contextUsagePct}%` }}
                      />
                    </div>
                  </div>

                  {isContextOverFreeTier && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Melebihi batas Free Tier 250k TPM. Aktifkan Smart Rolling atau ringkas
                        konteks untuk menjaga kecepatan respons.
                      </span>
                    </div>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setContextPopoverOpen(false);
                      onOpenContextDialog();
                    }}
                    className="h-8 w-full gap-1.5 rounded-xl text-xs"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Buka Context Window Manager
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
          )}
        </div>

        {/* DOCK 2: Key Pool Health, Zen Mode, Universal Studio Menu (Quick & Skin dihilangkan dari bar desktop) */}
        <div className="flex shrink-0 items-center gap-1">
          {/* Live SSE / Key Pool Health Pill (static GPU-friendly glow, zero idle animation) */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onOpenSettings}
                className={cn(
                  'studio-header-pill hidden h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors sm:inline-flex',
                  hasInvalidKeys
                    ? 'border-rose-500/45 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                    : hasPoolIssues
                      ? 'border-amber-500/45 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                      : 'border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground'
                )}
                aria-label={`Status koneksi: ${sseLabel}`}
              >
                <span
                  className={cn(
                    'h-2 w-2 shrink-0 rounded-full',
                    demoMode
                      ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.7)]'
                      : hasInvalidKeys
                        ? 'bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.7)]'
                        : hasPoolIssues
                          ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.7)]'
                          : 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]'
                  )}
                />
                <span
                  className={cn(
                    'hidden whitespace-nowrap md:inline',
                    hasPoolIssues && 'font-mono text-[11px] font-semibold'
                  )}
                >
                  {sseLabel}
                </span>
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {demoMode
                ? 'Mode simulasi SSE lokal aktif — klik untuk ubah'
                : hasPoolIssues && keyPoolSummary
                  ? `${keyPoolSummary.ready} Ready • ${keyPoolSummary.cooldown} Cooldown • ${keyPoolSummary.invalid} Invalid — Kelola Key Pool`
                  : activeKeyPoolCount > 1
                    ? `Auto-Rotation Pool aktif (${activeKeyPoolCount} API keys)`
                    : 'Streaming SSE ke /api/chat'}
            </TooltipContent>
          </Tooltip>

          {/* Zen Focus Mode Toggle */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant={zenMode ? 'secondary' : 'ghost'}
                size="icon"
                onClick={onToggleZenMode}
                className={cn(
                  'hidden h-8 w-8 shrink-0 rounded-full sm:inline-flex',
                  zenMode && 'border border-primary/40 bg-primary/15 text-primary'
                )}
                aria-label="Zen Focus Mode"
              >
                {zenMode ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Zen Focus Mode (Ctrl+\)</TooltipContent>
          </Tooltip>

          {/* Rich Categorized Studio Command Hub (Compact & Scrollable) */}
          <Popover open={studioMenuOpen} onOpenChange={setStudioMenuOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn(
                  'studio-header-pill relative h-8 w-8 shrink-0 rounded-full border border-border/60 transition-colors',
                  studioMenuOpen && 'border-primary/50 bg-primary/10 text-primary',
                  needRefresh && !studioMenuOpen && 'border-emerald-500/50 text-emerald-400'
                )}
                aria-label="Menu studio"
              >
                <MoreVertical className="h-4 w-4" />
                {needRefresh && (
                  <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              sideOffset={8}
              collisionPadding={10}
              className="studio-menu-surface z-[90] w-[min(92vw,340px)] overflow-hidden rounded-2xl border border-border/75 p-0"
            >
              {/* Pinned Hero Status Card */}
              <div className="studio-menu-hero px-3.5 pb-3 pt-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/25">
                        <Sparkles className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {currentModelInfo.name}
                        </p>
                        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                          <span className="font-mono">{sseLabel}</span>
                          {thinkingEnabled && (
                            <>
                              <span>•</span>
                              <span className="font-medium text-primary">
                                Think: {THINKING_LEVEL_META[effectiveThinkingLevel]?.label}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onCycleSkin}
                    className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border border-border/70 bg-background/70 px-2 text-[10px] font-medium text-foreground transition-colors hover:border-primary/45 hover:bg-accent"
                    title="Ganti tema visual"
                  >
                    <span className={cn('h-2 w-2 rounded-full', SKIN_SWATCH[skin])} />
                    <span>{SKIN_LABELS[skin]}</span>
                  </button>
                </div>

                {activeConversation && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-background/80 ring-1 ring-border/40">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          isContextOverFreeTier
                            ? 'bg-amber-400'
                            : activeConversation.compactedContext
                              ? 'bg-emerald-400'
                              : 'bg-primary'
                        )}
                        style={{ width: `${Math.max(4, contextUsagePct)}%` }}
                      />
                    </div>
                    <span
                      className={cn(
                        'shrink-0 font-mono text-[10px] font-medium tabular-nums',
                        isContextOverFreeTier ? 'text-amber-400' : 'text-muted-foreground'
                      )}
                    >
                      {(contextTokenEstimate / 1000).toFixed(1)}k ({contextUsagePct}%)
                    </span>
                  </div>
                )}
              </div>

              {/* Scrollable Body (bounded height, smooth scroll) */}
              <div className="studio-menu-scroll max-h-[min(52dvh,292px)] overflow-y-auto px-3 py-2.5">
                <div className="space-y-3">
                  {/* Section 1: Workspace & Tools Bento Grid */}
                  <div>
                    <p className="mb-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Workspace & Tools
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => runMenuAction(onToggleDevicePanel)}
                        className={cn(
                          'studio-menu-tile group flex items-center gap-2 rounded-xl border border-border/60 p-2 text-left transition-all',
                          devicePanelOpen && 'border-primary/50 ring-1 ring-primary/30'
                        )}
                      >
                        <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                          <MonitorSmartphone className="h-3.5 w-3.5" />
                          {hasActiveDeviceFrame && (
                            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-card" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] font-semibold text-foreground">
                            Device
                          </p>
                          <p className="truncate text-[10px] text-muted-foreground">
                            {hasActiveDeviceFrame ? 'Live Frame' : 'Desktop & HP'}
                          </p>
                        </div>
                      </button>

                      {workspaceFileCount > 0 && (
                        <button
                          type="button"
                          onClick={() => runMenuAction(onToggleWorkspace)}
                          className={cn(
                            'studio-menu-tile group flex items-center gap-2 rounded-xl border border-border/60 p-2 text-left transition-all',
                            workspaceOpen && 'border-emerald-500/50 ring-1 ring-emerald-500/30'
                          )}
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                            <FileCode2 className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11.5px] font-semibold text-foreground">
                              Emergent IDE
                            </p>
                            <p className="truncate font-mono text-[10px] text-emerald-400/90">
                              {isVmBacked && vmTotalFiles
                                ? `${vmTotalFiles} VM files`
                                : `${workspaceFileCount} files`}
                            </p>
                          </div>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => runMenuAction(onOpenGithubDialog)}
                        className={cn(
                          'studio-menu-tile group flex items-center gap-2 rounded-xl border border-border/60 p-2 text-left transition-all',
                          githubProject && 'border-primary/40'
                        )}
                      >
                        <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                          <FolderGit2 className="h-3.5 w-3.5" />
                          {githubProject && (
                            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-primary ring-2 ring-card" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] font-semibold text-foreground">
                            GitHub
                          </p>
                          <p className="truncate text-[10px] text-muted-foreground">
                            {githubProject ? githubProject.repo : 'Hubungkan Repo'}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => runMenuAction(onOpenImportDialog)}
                        className="studio-menu-tile group flex items-center gap-2 rounded-xl border border-border/60 p-2 text-left transition-all"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                          <FileUp className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] font-semibold text-foreground">
                            Import
                          </p>
                          <p className="truncate text-[10px] text-muted-foreground">
                            .json / .md
                          </p>
                        </div>
                      </button>

                      {activeConversation && (
                        <button
                          type="button"
                          onClick={() => runMenuAction(onOpenContextDialog)}
                          className={cn(
                            'studio-menu-tile group flex items-center gap-2 rounded-xl border border-border/60 p-2 text-left transition-all',
                            isContextOverFreeTier && 'border-amber-500/45'
                          )}
                        >
                          <span
                            className={cn(
                              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                              isContextOverFreeTier
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-primary/15 text-primary'
                            )}
                          >
                            <Cpu className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11.5px] font-semibold text-foreground">
                              Context
                            </p>
                            <p className="truncate font-mono text-[10px] text-muted-foreground">
                              {(contextTokenEstimate / 1000).toFixed(1)}k • {contextUsagePct}%
                            </p>
                          </div>
                        </button>
                      )}

                      {conversationArtifactsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => runMenuAction(onOpenLatestArtifact)}
                          className="studio-menu-tile group flex items-center gap-2 rounded-xl border border-border/60 p-2 text-left transition-all"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                            <Eye className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11.5px] font-semibold text-foreground">
                              Canvas
                            </p>
                            <p className="truncate text-[10px] text-muted-foreground">
                              {conversationArtifactsCount} artifacts
                            </p>
                          </div>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Section 2: View, Shortcuts & Export */}
                  <div>
                    <p className="mb-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Tampilan & Aksi Cepat
                    </p>
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => runMenuAction(onOpenCommandPalette)}
                        className="flex w-full items-center justify-between rounded-xl border border-border/55 bg-muted/25 px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-accent/75"
                      >
                        <span className="flex items-center gap-2">
                          <Command className="h-3.5 w-3.5 text-primary" />
                          <span>Command Palette</span>
                        </span>
                        <kbd className="rounded border border-border/70 bg-background/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                          Ctrl+K
                        </kbd>
                      </button>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={onCycleSkin}
                          className="flex items-center justify-between rounded-xl border border-border/55 bg-muted/25 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent/75"
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <Palette className="h-3.5 w-3.5 shrink-0 text-primary" />
                            <span className="truncate">{SKIN_LABELS[skin]}</span>
                          </span>
                          <span
                            className={cn('h-2 w-2 shrink-0 rounded-full', SKIN_SWATCH[skin])}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => runMenuAction(onToggleZenMode)}
                          className={cn(
                            'flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors',
                            zenMode
                              ? 'border-primary/45 bg-primary/15 text-primary'
                              : 'border-border/55 bg-muted/25 text-foreground hover:bg-accent/75'
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            {zenMode ? (
                              <Minimize2 className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <Maximize2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            )}
                            <span className="truncate">{zenMode ? 'Exit Zen' : 'Zen Mode'}</span>
                          </span>
                          <span className="font-mono text-[9px] text-muted-foreground">
                            Ctrl+\
                          </span>
                        </button>
                      </div>

                      {activeConversation && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-border/55 bg-muted/25 px-2.5 py-1.5">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            Export Chat
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => runMenuAction(() => onExportConversation('md'))}
                              className="inline-flex h-6 items-center gap-1 rounded-lg border border-border/60 bg-background/70 px-2 font-mono text-[10.5px] font-medium text-foreground transition-colors hover:border-primary/45 hover:bg-accent"
                            >
                              <FileText className="h-3 w-3 text-primary" />
                              .md
                            </button>
                            <button
                              type="button"
                              onClick={() => runMenuAction(() => onExportConversation('json'))}
                              className="inline-flex h-6 items-center gap-1 rounded-lg border border-border/60 bg-background/70 px-2 font-mono text-[10.5px] font-medium text-foreground transition-colors hover:border-primary/45 hover:bg-accent"
                            >
                              <FileJson className="h-3 w-3 text-primary" />
                              .json
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section 3: PWA & App */}
                  <div>
                    {needRefresh ? (
                      <button
                        type="button"
                        onClick={() => runMenuAction(onApplyPwaUpdate)}
                        className="flex w-full items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-2 text-xs font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/20"
                      >
                        <span className="flex items-center gap-2">
                          <RefreshCw
                            className={cn('h-3.5 w-3.5', pwaApplying && 'animate-spin')}
                          />
                          <span>Update PWA Tersedia — Reload</span>
                        </span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={pwaChecking}
                          onClick={onCheckPwaUpdate}
                          className="flex flex-1 items-center justify-between rounded-xl border border-border/55 bg-muted/25 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent/75 disabled:opacity-60"
                        >
                          <span className="flex items-center gap-1.5">
                            <RefreshCw
                              className={cn(
                                'h-3.5 w-3.5 text-primary',
                                pwaChecking && 'animate-spin'
                              )}
                            />
                            <span>{pwaChecking ? 'Memeriksa...' : 'Cek Update PWA'}</span>
                          </span>
                        </button>
                        {!isStandalone && (
                          <button
                            type="button"
                            onClick={() => runMenuAction(onInstallApp)}
                            className="flex items-center gap-1.5 rounded-xl border border-primary/35 bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
                          >
                            <MonitorDown className="h-3.5 w-3.5" />
                            <span>Install</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Pinned Footer Bar */}
              <div className="flex items-center justify-between gap-2 border-t border-border/60 bg-muted/35 px-3 py-2">
                <button
                  type="button"
                  onClick={() => runMenuAction(onOpenSettings)}
                  className="inline-flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"
                >
                  <span
                    className={cn(
                      'h-2 w-2 shrink-0 rounded-full',
                      demoMode
                        ? 'bg-amber-400'
                        : hasInvalidKeys
                          ? 'bg-rose-400'
                          : hasPoolIssues
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                    )}
                  />
                  <span className="truncate font-mono">{sseLabel}</span>
                </button>

                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => runMenuAction(onOpenSettings)}
                  className="h-7 gap-1.5 rounded-xl px-2.5 text-xs font-semibold"
                >
                  <Settings className="h-3.5 w-3.5 text-primary" />
                  <span>Settings</span>
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Animated Precision Streaming Progress Line along Header bottom */}
      <HeaderStreamProgressLine />
    </header>
  );
});
