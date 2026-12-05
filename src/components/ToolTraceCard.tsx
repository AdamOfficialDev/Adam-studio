import { memo, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileSearch,
  FolderGit2,
  Loader2,
  MonitorSmartphone,
  Rocket,
  Search,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import type { ToolTraceItem } from '@/types/chat';
import { cn } from '@/lib/utils';

interface ToolTraceCardProps {
  events?: ToolTraceItem[];
  isStreaming?: boolean;
}

function formatStepDuration(ms?: number): string | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function getStepIcon(name: string) {
  if (name.startsWith('device_')) return MonitorSmartphone;
  if (name === 'workspace_verify_project') return ShieldCheck;
  if (name === 'workspace_delete_file') return Trash2;
  if (name === 'workspace_search' || name === 'github_search_code') return Search;
  if (
    name === 'workspace_read_file' ||
    name === 'workspace_list_files' ||
    name === 'github_read_file' ||
    name === 'github_list_files'
  ) {
    return FileSearch;
  }
  if (name.startsWith('workspace_')) return FileCode2;
  if (name.startsWith('emergent_')) return Rocket;
  if (name.startsWith('github_')) return FolderGit2;
  return Terminal;
}

export const ToolTraceCard = memo(function ToolTraceCard({
  events = [],
  isStreaming = false,
}: ToolTraceCardProps) {
  const [manualOpen, setManualOpen] = useState<boolean | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const listRef = useRef<HTMLDivElement | null>(null);
  const stickBottomRef = useRef(true);

  const hasRunning = events.some((e) => e.status === 'running');
  const isOpen = manualOpen ?? isStreaming;

  useEffect(() => {
    if (!isOpen || !isStreaming || !stickBottomRef.current) return;
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [events.length, hasRunning, isOpen, isStreaming]);

  if (events.length === 0) return null;

  const doneCount = events.filter((e) => e.status === 'done').length;
  const errorCount = events.filter((e) => e.status === 'error').length;
  const cachedCount = events.filter((e) => e.cached).length;
  const hasDeviceTool = events.some((e) => e.name.startsWith('device_'));
  const hasEmergentTool = events.some(
    (e) =>
      e.name.startsWith('emergent_') ||
      e.name.startsWith('workspace_') ||
      e.name.startsWith('sandbox_')
  );
  const hasGithubTool = events.some((e) => e.name.startsWith('github_'));

  const HeaderIcon = hasDeviceTool
    ? MonitorSmartphone
    : hasEmergentTool
      ? Rocket
      : hasGithubTool
        ? FolderGit2
        : Terminal;

  const headerTitle = hasRunning
    ? hasDeviceTool
      ? 'Device Operator sedang bertindak...'
      : hasEmergentTool
        ? 'Emergent Agent sedang mengeksekusi...'
        : 'Mengakses Repository GitHub...'
    : hasDeviceTool && !hasEmergentTool
      ? 'Device Operator Trace'
      : hasEmergentTool
        ? 'Emergent Agent Trace'
        : hasGithubTool
          ? 'GitHub MCP Trace'
          : 'Agent Tool Trace';

  const latestEvent = events[events.length - 1];
  const toggleRowExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div
      className={cn(
        'chat-card-surface w-full min-w-0 max-w-full overflow-hidden rounded-2xl border transition-colors',
        hasRunning
          ? 'border-primary/45 ring-1 ring-primary/15'
          : 'border-border/80'
      )}
    >
      {hasRunning && <div className="chat-shimmer-track h-[2px] w-full bg-primary/15" />}

      <button
        type="button"
        onClick={() => setManualOpen((prev) => !(prev ?? isOpen))}
        className="flex w-full min-w-0 items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-muted/35"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span
            className={cn(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border shadow-sm',
              hasRunning
                ? 'border-primary/35 bg-primary/15 text-primary'
                : errorCount > 0
                  ? 'border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
            )}
          >
            {hasRunning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <HeaderIcon className="h-3.5 w-3.5" />
            )}
          </span>

          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <span className="truncate font-semibold tracking-tight text-foreground">
              {headerTitle}
            </span>

            <span className="shrink-0 rounded-full border border-border/75 bg-background/75 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-muted-foreground">
              {doneCount}/{events.length} step
            </span>

            {cachedCount > 0 && (
              <span className="hidden shrink-0 rounded-full border border-border/60 bg-background/60 px-2 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
                {cachedCount} cached
              </span>
            )}

            {errorCount > 0 && (
              <span className="shrink-0 rounded-full border border-destructive/40 bg-destructive/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-destructive">
                {errorCount} error
              </span>
            )}

            {!isOpen && latestEvent && isStreaming && (
              <span className="hidden min-w-0 max-w-[220px] truncate font-mono text-[10px] text-primary sm:inline-block">
                {latestEvent.name}({latestEvent.argsSummary})
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border/65 bg-background/70 px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground">
          <span className="hidden sm:inline">{isOpen ? 'Tutup' : 'Trace'}</span>
          {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </div>
      </button>

      {isOpen && (
        <div
          ref={listRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            stickBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 28;
          }}
          className="max-h-72 overflow-y-auto border-t border-border/65 bg-background/45 px-3.5 py-3 text-xs"
        >
          <div className="relative space-y-2 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-px before:bg-border/80">
            {events.map((ev) => {
              const StepIcon = getStepIcon(ev.name);
              const durLabel = formatStepDuration(ev.durationMs);
              const isRowExpanded = Boolean(expandedIds[ev.id] ?? ev.status === 'error');
              return (
                <div key={ev.id} className="relative flex min-w-0 items-start gap-2.5">
                  <span
                    className={cn(
                      'relative z-10 mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-background shadow-sm',
                      ev.status === 'running'
                        ? 'border-primary/50 text-primary'
                        : ev.status === 'error'
                          ? 'border-destructive/50 text-destructive'
                          : ev.cached
                            ? 'border-border/70 text-muted-foreground'
                            : 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                    )}
                  >
                    {ev.status === 'running' ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : ev.status === 'error' ? (
                      <AlertCircle className="h-3 w-3" />
                    ) : (
                      <CheckCircle2 className="h-3 w-3" />
                    )}
                  </span>

                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleRowExpand(ev.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleRowExpand(ev.id);
                      }
                    }}
                    className={cn(
                      'flex min-w-0 flex-1 cursor-pointer flex-col gap-1.5 rounded-xl border px-3 py-2 transition-colors',
                      ev.status === 'error'
                        ? 'border-destructive/40 bg-destructive/10 text-destructive'
                        : ev.status === 'running'
                          ? 'border-primary/40 bg-primary/[0.06]'
                          : ev.cached
                            ? 'border-border/55 bg-card/55 opacity-80'
                            : 'border-border/70 bg-card/85 hover:border-border'
                    )}
                  >
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <StepIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
                        <span
                          title={`${ev.name}(${ev.argsSummary})`}
                          className={cn(
                            'min-w-0 flex-1 font-mono text-[11px]',
                            isRowExpanded ? 'whitespace-pre-wrap break-all' : 'truncate'
                          )}
                        >
                          <span className="font-semibold text-foreground">{ev.name}</span>
                          <span className="text-muted-foreground">({ev.argsSummary})</span>
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {ev.cached && (
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground">
                            Cached
                          </span>
                        )}
                        {durLabel && (
                          <span className="rounded bg-background/70 px-1.5 py-0.5 font-mono text-[9.5px] tabular-nums text-muted-foreground">
                            {durLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {ev.resultSummary && (
                      <div
                        title={ev.resultSummary}
                        className={cn(
                          'rounded-md border border-border/65 bg-background/80 px-2 py-1 font-mono text-[10px] text-muted-foreground',
                          isRowExpanded ? 'whitespace-pre-wrap break-words' : 'truncate'
                        )}
                      >
                        {ev.resultSummary}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
