import { memo, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Check,
  ChevronDown,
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
  Radio,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Square,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { ResolvedContextConfig } from '@/lib/importer';
import { estimateCostNumber, THINKING_LEVEL_META, type ModelInfo } from '@/lib/models';
import { useActiveStream } from '@/lib/streamStore';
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

  // Model & Reasoning
  currentModelInfo: ModelInfo;
  thinkingEnabled: boolean;
  effectiveThinkingLevel: ThinkingLevel;
  onOpenModelDialog: () => void;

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
    <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/35 bg-primary/10 py-0.5 pl-2 pr-0.5 text-[11px] font-medium text-primary shadow-[0_0_18px_-6px_hsl(var(--primary)/0.65)] sm:gap-1.5 sm:pl-2.5 sm:pr-1">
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
      <span className="sh-at-sm font-mono tabular-nums">{statusLabel}</span>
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
  const stream = useActiveStream();
  if (!stream) return null;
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
  onOpenModelDialog,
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
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');

  useEffect(() => {
    setEditingTitle(false);
    setDraftTitle(activeConversation?.title || '');
  }, [activeConversation?.id, activeConversation?.title]);

  const workspaceFileCount = Object.keys(activeConversation?.workspace?.files || {}).length;
  const vmTotalFiles = activeConversation?.workspace?.vmTotalFiles;
  const isVmBacked = Boolean(activeConversation?.workspace?.vmBacked);
  const githubProject = activeConversation?.githubProject;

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
    <header className="studio-header-shell z-20 flex h-[54px] shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-border/70 px-2.5 sm:h-[58px] sm:px-3.5">
      {/* LEFT CLUSTER: Mobile Menu + Model Pill (protected width) + Container-Aware Session Breadcrumb + Live Telemetry */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden sm:gap-2">
        {!zenMode && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onOpenMobileSidebar}
            className="studio-header-pill h-9 w-9 shrink-0 rounded-xl border border-border/60 md:hidden"
            aria-label="Buka menu navigasi"
          >
            <Menu className="h-[18px] w-[18px]" />
          </Button>
        )}

        {/* Flagship Model & Thinking Split-Pill (never squished to zero width) */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onOpenModelDialog}
              className="studio-header-pill group flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border/65 pl-1.5 pr-2 text-left transition-all hover:border-primary/45 hover:shadow-[0_0_20px_-8px_hsl(var(--primary)/0.55)] active:scale-[0.99] sm:gap-2 sm:pr-2.5"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/30 transition-transform group-hover:scale-105">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span className="max-w-[115px] truncate text-[13px] font-semibold tracking-tight text-foreground sm:max-w-[165px] sm:text-sm">
                {currentModelInfo.name}
              </span>
              {currentModelInfo.isNew && (
                <span className="sh-at-lg shrink-0 items-center rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-emerald-400 ring-1 ring-emerald-500/25">
                  New
                </span>
              )}
              {thinkingEnabled && (
                <span className="sh-at-md shrink-0 items-center gap-1 rounded-md border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium leading-none text-primary">
                  <Brain className="h-2.5 w-2.5 shrink-0" />
                  <span className="sh-at-lg">
                    {THINKING_LEVEL_META[effectiveThinkingLevel]?.label}
                  </span>
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-y-0.5 group-hover:text-foreground" />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            Ganti Model AI • {currentModelInfo.name} ({currentModelInfo.contextLabel})
            {thinkingEnabled
              ? ` • Thinking: ${THINKING_LEVEL_META[effectiveThinkingLevel]?.label}`
              : ''}
          </TooltipContent>
        </Tooltip>

        {/* Active Session Breadcrumb & Quick Inspector (strictly constrained to remaining flex space) */}
        {activeConversation && (
          <div className="sh-at-lg min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
            <span className="shrink-0 select-none text-border/80">/</span>
            <Popover open={sessionPopoverOpen} onOpenChange={setSessionPopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="studio-header-capsule group flex h-8 min-w-0 max-w-full items-center gap-1.5 overflow-hidden rounded-full border border-border/45 px-2.5 text-xs font-medium text-muted-foreground transition-all hover:border-border/80 hover:bg-accent/70 hover:text-foreground"
                  title={`${activeConversation.title} — klik untuk detail & aksi sesi`}
                >
                  {activeConversation.pinned && (
                    <Pin className="h-3 w-3 shrink-0 text-amber-400" />
                  )}
                  <span className="min-w-0 truncate">{activeConversation.title}</span>
                  {activeConversation.builderMode === 'emergent' && (
                    <Badge
                      variant="secondary"
                      className="sh-at-xl h-4 shrink-0 rounded border border-emerald-500/25 bg-emerald-500/10 px-1 text-[9px] font-semibold text-emerald-400"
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
          </div>
        )}

        <HeaderStreamTelemetry onStopStream={onStopStream} />
      </div>

      {/* RIGHT CLUSTER: Container-Aware Grouped Studio Docks + Universal Menu */}
      <div className="flex shrink-0 items-center gap-1.5">
        {!isOnline && (
          <Badge variant="destructive" className="h-7 shrink-0 gap-1 rounded-full px-2 text-[10px]">
            <WifiOff className="h-3 w-3" />
            <span className="sh-at-md">Offline</span>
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
                  'sh-at-sm h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-medium transition-all',
                  devicePanelOpen
                    ? 'bg-primary/15 text-primary shadow-sm ring-1 ring-primary/35'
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
                <span className="sh-at-2xl">Device</span>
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
                    'flex h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2 font-mono text-[11px] font-semibold transition-all sm:px-2.5',
                    workspaceOpen
                      ? 'bg-emerald-500/15 text-emerald-400 shadow-sm ring-1 ring-emerald-500/40'
                      : 'text-emerald-400 hover:bg-emerald-500/10'
                  )}
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isVmBacked && vmTotalFiles ? vmTotalFiles : workspaceFileCount}
                  </span>
                  {isVmBacked && (
                    <span className="sh-at-xl rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] leading-none">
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
                  'sh-at-md h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-medium transition-all',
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
                <span className="sh-at-lg max-w-[96px] truncate">
                  {githubProject ? githubProject.repo : 'GitHub'}
                </span>
                {githubProject?.branch && (
                  <span className="sh-at-2xl items-center gap-0.5 rounded bg-background/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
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
                  className="sh-at-md h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent/80"
                >
                  <Layers className="h-3.5 w-3.5 text-primary" />
                  <span className="sh-at-xl">Canvas</span>
                  <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-primary">
                    {conversationArtifactsCount}
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent>Buka Artifact Live Preview ({conversationArtifactsCount})</TooltipContent>
            </Tooltip>
          )}

          {/* Import Chat */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onOpenImportDialog}
                className="sh-at-2xl h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"
              >
                <FileUp className="h-3.5 w-3.5 text-primary" />
                <span>Import</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>Impor history chat (.json / .md) sebagai konteks sesi</TooltipContent>
          </Tooltip>

          {/* Context & Telemetry Gauge Popover */}
          {activeConversation && (
            <Popover open={contextPopoverOpen} onOpenChange={setContextPopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    'flex h-[30px] shrink-0 items-center gap-1.5 rounded-full px-2 text-[11px] font-medium transition-all sm:px-2.5',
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
                    <span className="sh-at-xl ml-0.5">ctx</span>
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

        {/* DOCK 2: Command Palette, Live SSE / Key Pool, Theme Skin, Zen, Overflow */}
        <div className="flex shrink-0 items-center gap-1">
          {/* Quick Command Trigger */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="studio-header-pill sh-at-xl h-8 shrink-0 items-center gap-1.5 rounded-full border border-border/60 px-2.5 text-xs text-muted-foreground transition-all hover:border-primary/40 hover:text-foreground"
              >
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="sh-at-2xl">Quick</span>
                <kbd className="inline-flex items-center gap-0.5 rounded border border-border/70 bg-background/70 px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground">
                  <Command className="h-2.5 w-2.5" />K
                </kbd>
              </button>
            </TooltipTrigger>
            <TooltipContent>Command Palette (Ctrl+K)</TooltipContent>
          </Tooltip>

          {/* Live SSE / Key Pool Health Pill */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onOpenSettings}
                className={cn(
                  'studio-header-pill sh-at-sm h-8 shrink-0 items-center gap-1.5 rounded-full border px-2 text-xs font-medium transition-all',
                  hasInvalidKeys
                    ? 'border-rose-500/45 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                    : hasPoolIssues
                      ? 'border-amber-500/45 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                      : 'border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground'
                )}
                aria-label={`Status koneksi: ${sseLabel}`}
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  {!demoMode && !hasInvalidKeys && !hasPoolIssues && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                  )}
                  <span
                    className={cn(
                      'relative inline-flex h-2 w-2 rounded-full',
                      demoMode
                        ? 'bg-amber-400'
                        : hasInvalidKeys
                          ? 'bg-rose-400'
                          : hasPoolIssues
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                    )}
                  />
                </span>
                <span
                  className={cn(
                    'sh-at-md whitespace-nowrap',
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

          {/* Quick Theme Skin Cycler */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onCycleSkin}
                className="sh-at-lg h-8 w-8 shrink-0 rounded-full border border-transparent hover:border-border/60 hover:bg-card/80"
                aria-label="Ganti tema visual"
              >
                <span className="relative flex items-center justify-center">
                  <Palette className="h-4 w-4" />
                  <span
                    className={cn(
                      'absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-1 ring-background',
                      SKIN_SWATCH[skin]
                    )}
                  />
                </span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Skin: {SKIN_LABELS[skin]} (klik untuk ganti)</TooltipContent>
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
                  'sh-at-md h-8 w-8 shrink-0 rounded-full',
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
            <TooltipContent>Zen Focus Mode (Ctrl+\)</TooltipContent>
          </Tooltip>

          {/* Rich Categorized Studio Menu (Universal Fallback across all container widths) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn(
                  'studio-header-pill relative h-8 w-8 shrink-0 rounded-full border border-border/60',
                  needRefresh && 'border-emerald-500/50 text-emerald-400'
                )}
                aria-label="Menu studio"
              >
                <MoreVertical className="h-4 w-4" />
                {needRefresh && (
                  <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 p-1.5">
              {/* Mini Studio Status Card inside Dropdown */}
              <div className="mb-1.5 rounded-xl border border-border/60 bg-muted/40 px-2.5 py-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-semibold text-foreground">
                    {currentModelInfo.name}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-muted-foreground">
                    <span className={cn('h-1.5 w-1.5 rounded-full', SKIN_SWATCH[skin])} />
                    {SKIN_LABELS[skin]}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>{sseLabel}</span>
                  {thinkingEnabled && (
                    <span className="text-primary">
                      Thinking: {THINKING_LEVEL_META[effectiveThinkingLevel]?.label}
                    </span>
                  )}
                </div>
              </div>

              <DropdownMenuLabel className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Workspace & Tools
              </DropdownMenuLabel>
              <DropdownMenuItem onClick={onToggleDevicePanel}>
                <MonitorSmartphone className="h-3.5 w-3.5 text-primary" />
                Device Control Center
              </DropdownMenuItem>
              {workspaceFileCount > 0 && (
                <DropdownMenuItem onClick={onToggleWorkspace}>
                  <FileCode2 className="h-3.5 w-3.5 text-emerald-400" />
                  Emergent IDE ({isVmBacked && vmTotalFiles ? vmTotalFiles : workspaceFileCount}{' '}
                  files)
                </DropdownMenuItem>
              )}
              {conversationArtifactsCount > 0 && (
                <DropdownMenuItem onClick={onOpenLatestArtifact}>
                  <Eye className="h-3.5 w-3.5 text-primary" />
                  Buka Canvas ({conversationArtifactsCount})
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={onOpenGithubDialog}>
                <FolderGit2 className="h-3.5 w-3.5 text-primary" />
                <span className="truncate">
                  {githubProject
                    ? `GitHub: ${githubProject.repo}`
                    : 'Hubungkan GitHub'}
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onOpenImportDialog}>
                <FileUp className="h-3.5 w-3.5 text-primary" />
                Import Konteks (.json / .md)
              </DropdownMenuItem>
              {activeConversation && (
                <DropdownMenuItem onClick={onOpenContextDialog}>
                  <Cpu className="h-3.5 w-3.5 text-primary" />
                  Context Window Manager
                </DropdownMenuItem>
              )}

              <DropdownMenuSeparator />

              <DropdownMenuLabel className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                View & System
              </DropdownMenuLabel>
              <DropdownMenuItem onClick={onOpenCommandPalette}>
                <Command className="h-3.5 w-3.5 text-primary" />
                Command Palette (Ctrl+K)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onCycleSkin}>
                <Palette className="h-3.5 w-3.5" />
                Skin: {SKIN_LABELS[skin]}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onToggleZenMode}>
                {zenMode ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
                {zenMode ? 'Keluar Zen Focus' : 'Zen Focus Mode'}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onOpenSettings}>
                <Radio
                  className={cn(
                    'h-3.5 w-3.5',
                    demoMode
                      ? 'text-amber-500'
                      : hasInvalidKeys
                        ? 'text-rose-400'
                        : hasPoolIssues
                          ? 'text-amber-400'
                          : 'text-emerald-500'
                  )}
                />
                Status: {sseLabel}
              </DropdownMenuItem>

              {!isStandalone && (
                <DropdownMenuItem onClick={onInstallApp}>
                  <MonitorDown className="h-3.5 w-3.5 text-primary" />
                  Install Adam Studio App
                </DropdownMenuItem>
              )}
              {needRefresh ? (
                <DropdownMenuItem
                  onClick={onApplyPwaUpdate}
                  className="text-emerald-400 focus:text-emerald-300"
                >
                  <RefreshCw className={cn('h-3.5 w-3.5', pwaApplying && 'animate-spin')} />
                  Update PWA Tersedia — Reload
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem disabled={pwaChecking} onClick={onCheckPwaUpdate}>
                  <RefreshCw
                    className={cn('h-3.5 w-3.5 text-primary', pwaChecking && 'animate-spin')}
                  />
                  {pwaChecking ? 'Memeriksa Update PWA...' : 'Cek Update PWA'}
                </DropdownMenuItem>
              )}

              {activeConversation && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => onExportConversation('md')}>
                    <FileText className="h-3.5 w-3.5" />
                    Export Markdown (.md)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onExportConversation('json')}>
                    <FileJson className="h-3.5 w-3.5" />
                    Export JSON (.json)
                  </DropdownMenuItem>
                </>
              )}

              <DropdownMenuSeparator />

              <DropdownMenuItem onClick={onOpenSettings}>
                <Settings className="h-3.5 w-3.5" />
                Settings & API Key Pool
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Animated Precision Streaming Progress Line along Header bottom */}
      <HeaderStreamProgressLine />
    </header>
  );
});
