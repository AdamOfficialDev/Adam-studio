import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  Brain,
  Code2,
  Cpu,
  FileUp,
  FolderGit2,
  KeyRound,
  Layers,
  MessageSquare,
  MonitorSmartphone,
  PenLine,
  Rocket,
  Sparkles,
  Terminal,
  Workflow,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ModelInfo } from '@/lib/models';
import type {
  BuilderMode,
  KeyPoolSummary,
  ThinkingLevel,
} from '@/types/chat';

export type WelcomeCategory = 'All' | 'Build' | 'Coding' | 'UI/Design' | 'Agentic';

const WELCOME_TABS: WelcomeCategory[] = ['All', 'Build', 'Coding', 'UI/Design', 'Agentic'];

interface StarterPromptItem {
  id: string;
  category: Exclude<WelcomeCategory, 'All'>;
  recommendedMode?: BuilderMode;
  icon: typeof Code2;
  accentClass: string;
  title: string;
  subtitle: string;
  prompt: string;
}

const STARTER_PROMPTS: StarterPromptItem[] = [
  {
    id: 'saas-dashboard',
    category: 'UI/Design',
    recommendedMode: 'chat',
    icon: Layers,
    accentClass: 'bg-sky-500/12 text-sky-400 border-sky-500/25',
    title: 'Interactive SaaS Dashboard',
    subtitle: 'HTML + CSS + JS lengkap siap uji Visual Inspector & Diff',
    prompt:
      'Buatkan dashboard analytics AI modern interaktif lengkap dengan chart SVG dan dark glassmorphism dalam satu blok ```html mandiri agar bisa langsung dilihat di Artifact Live Preview.',
  },
  {
    id: 'emergent-app',
    category: 'Build',
    recommendedMode: 'emergent',
    icon: Rocket,
    accentClass: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
    title: 'Fullstack App via Emergent E1',
    subtitle: 'Clarify → Blueprint Plan → Multi-file React + Live Preview',
    prompt:
      'Saya ingin membangun aplikasi web produktivitas modern dengan React, Tailwind CSS, dan state persistence. Bantu saya merancang fitur dan arsitekturnya terlebih dahulu.',
  },
  {
    id: 'sse-server',
    category: 'Coding',
    recommendedMode: 'chat',
    icon: Terminal,
    accentClass: 'bg-violet-500/12 text-violet-400 border-violet-500/25',
    title: 'High-Throughput SSE Server',
    subtitle: 'Zero-leak Node.js stream + backpressure & AbortController',
    prompt:
      'Buatkan implementasi server SSE (Server-Sent Events) TypeScript yang tahan memory leak, mendukung backpressure, heartbeat, dan graceful client abort.',
  },
  {
    id: 'multi-agent',
    category: 'Agentic',
    recommendedMode: 'chat',
    icon: Workflow,
    accentClass: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
    title: 'Multi-Agent Code Reviewer',
    subtitle: 'Diagram arsitektur Mermaid + guardrails & fallback produksi',
    prompt:
      'Rancang sistem multi-agent AI untuk automated PR review beserta diagram arsitektur ```mermaid dan strategi fallback.',
  },
  {
    id: 'device-operator',
    category: 'Agentic',
    recommendedMode: 'device',
    icon: MonitorSmartphone,
    accentClass: 'bg-cyan-500/12 text-cyan-400 border-cyan-500/25',
    title: 'Operator Desktop & Android',
    subtitle: 'Lihat layar perangkat dan jalankan tugas otomatis aman',
    prompt:
      'Periksa kondisi layar perangkat yang terhubung saat ini, jelaskan apa yang terlihat, dan tunggu instruksi langkah selanjutnya.',
  },
  {
    id: 'multimodal-math',
    category: 'Coding',
    recommendedMode: 'chat',
    icon: Sparkles,
    accentClass: 'bg-primary/12 text-primary border-primary/25',
    title: 'Multimodal & Math Synthesis',
    subtitle: 'Visual diagram Mermaid + formula matematis KaTeX terstruktur',
    prompt:
      'Jelaskan mekanisme multimodal cross-attention untuk teks dan gambar, lengkap dengan persamaan matematis $$\\text{Attention}(Q,K,V)$$ dan diagram ```mermaid.',
  },
];

const MODE_OPTIONS: Array<{
  id: BuilderMode;
  label: string;
  tag: string;
  description: string;
  icon: typeof MessageSquare;
  activeBorder: string;
  activeIcon: string;
}> = [
  {
    id: 'chat',
    label: 'AI Chat',
    tag: '60fps SSE',
    description: 'Reasoning, Artifacts & Search',
    icon: MessageSquare,
    activeBorder: 'border-primary/50 bg-primary/[0.08] shadow-[0_0_24px_-10px_hsl(var(--primary)/0.65)]',
    activeIcon: 'bg-primary text-primary-foreground',
  },
  {
    id: 'emergent',
    label: 'Emergent E1',
    tag: 'Builder',
    description: 'Clarify → Plan → Multi-File IDE',
    icon: Rocket,
    activeBorder:
      'border-emerald-500/50 bg-emerald-500/[0.08] shadow-[0_0_24px_-10px_rgba(16,185,129,0.55)]',
    activeIcon: 'bg-emerald-500 text-slate-950',
  },
  {
    id: 'device',
    label: 'Device AI',
    tag: 'Operator',
    description: 'Kendalikan Desktop & Android',
    icon: MonitorSmartphone,
    activeBorder:
      'border-cyan-500/50 bg-cyan-500/[0.08] shadow-[0_0_24px_-10px_rgba(6,182,212,0.55)]',
    activeIcon: 'bg-cyan-500 text-slate-950',
  },
];

interface WelcomeScreenProps {
  currentModelInfo: ModelInfo;
  thinkingEnabled: boolean;
  effectiveThinkingLevel: ThinkingLevel;
  activeKeyPoolCount: number;
  keyPoolSummary: KeyPoolSummary | null;
  demoMode: boolean;
  isStandalone: boolean;
  builderMode: BuilderMode;
  onSelectBuilderMode: (mode: BuilderMode) => void;
  onSendPrompt: (prompt: string) => void;
  onPrefillPrompt: (prompt: string) => void;
  onOpenModelSelector: () => void;
  onOpenSettings: () => void;
  onOpenGithub: () => void;
  onOpenImport: () => void;
  onOpenDevicePanel: () => void;
}

export function WelcomeScreen({
  currentModelInfo,
  thinkingEnabled,
  effectiveThinkingLevel,
  activeKeyPoolCount,
  keyPoolSummary,
  demoMode,
  isStandalone,
  builderMode,
  onSelectBuilderMode,
  onSendPrompt,
  onPrefillPrompt,
  onOpenModelSelector,
  onOpenSettings,
  onOpenGithub,
  onOpenImport,
  onOpenDevicePanel,
}: WelcomeScreenProps) {
  const [activeTab, setActiveTab] = useState<WelcomeCategory>('All');

  const filteredPrompts = useMemo(() => {
    if (activeTab === 'All') {
      if (builderMode === 'emergent') {
        return [...STARTER_PROMPTS].sort((a, b) =>
          a.recommendedMode === 'emergent' ? -1 : b.recommendedMode === 'emergent' ? 1 : 0
        ).slice(0, 4);
      }
      if (builderMode === 'device') {
        return [...STARTER_PROMPTS].sort((a, b) =>
          a.recommendedMode === 'device' ? -1 : b.recommendedMode === 'device' ? 1 : 0
        ).slice(0, 4);
      }
      return STARTER_PROMPTS.slice(0, 4);
    }
    return STARTER_PROMPTS.filter((p) => p.category === activeTab);
  }, [activeTab, builderMode]);

  const readyKeyCount = keyPoolSummary?.ready ?? activeKeyPoolCount;

  const handleCardClick = (item: StarterPromptItem) => {
    if (item.recommendedMode && item.recommendedMode !== builderMode) {
      onSelectBuilderMode(item.recommendedMode);
    }
    onSendPrompt(item.prompt);
  };

  return (
    <div className="relative mx-auto flex min-h-[calc(100dvh-12.5rem)] w-full max-w-3xl flex-col items-center justify-center px-3.5 py-6 sm:px-6 sm:py-9">
      {/* Atmospheric Backdrop */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-dot-matrix opacity-35 [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_75%)]" />
        <div className="absolute left-1/2 top-4 h-56 w-72 -translate-x-1/2 rounded-full bg-gradient-to-tr from-primary/20 via-indigo-500/10 to-cyan-500/15 blur-3xl sm:h-64 sm:w-96" />
      </div>

      {/* Telemetry & Model Status Strip */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="mb-4 flex max-w-full flex-wrap items-center justify-center gap-1.5"
      >
        <button
          type="button"
          onClick={onOpenModelSelector}
          className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card/85 px-3 py-1 text-[11px] font-medium text-foreground shadow-sm backdrop-blur-md transition-colors hover:border-primary/45 hover:bg-accent/60"
        >
          <Cpu className="h-3 w-3 shrink-0 text-primary" />
          <span className="max-w-[160px] truncate font-mono font-semibold sm:max-w-none">
            {currentModelInfo.id}
          </span>
          {thinkingEnabled && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] font-semibold capitalize text-primary">
              <Brain className="h-2.5 w-2.5" />
              {effectiveThinkingLevel}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium shadow-sm backdrop-blur-md transition-colors',
            demoMode
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-400 hover:bg-amber-500/15'
              : activeKeyPoolCount > 0
                ? 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-400 hover:bg-emerald-500/15'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              demoMode
                ? 'bg-amber-400'
                : readyKeyCount > 0
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
            )}
          />
          {demoMode ? (
            <span>Demo SSE</span>
          ) : activeKeyPoolCount > 0 ? (
            <span>
              {readyKeyCount}/{activeKeyPoolCount} Keys Ready
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              <KeyRound className="h-2.5 w-2.5" />
              Setup API Key
            </span>
          )}
        </button>

        {isStandalone && (
          <span className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-primary">
            PWA App
          </span>
        )}
      </motion.div>

      {/* Hero Identity */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.26 }}
        className="flex flex-col items-center text-center"
      >
        <div className="relative mb-3.5">
          <div className="pointer-events-none absolute -inset-3 rounded-3xl bg-primary/20 blur-xl" />
          <BrandLogo size="lg" className="relative shadow-2xl ring-1 ring-white/10" />
        </div>

        <h1 className="bg-gradient-to-b from-foreground via-foreground to-foreground/70 bg-clip-text text-2xl font-bold tracking-tight text-transparent sm:text-4xl">
          Adam Studio Workspace
        </h1>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Workspace multimodal dengan Live Thinking, Multi-Key Pool, Emergent App Builder, dan
          Device Operator dalam satu tempat.
        </p>
      </motion.div>

      {/* Missing API Key Banner */}
      {activeKeyPoolCount === 0 && !demoMode && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300"
        >
          <div className="flex min-w-0 items-center gap-2">
            <KeyRound className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="truncate">
              API Key belum dikonfigurasi. Isi key pool atau aktifkan Demo SSE.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="shrink-0 rounded-lg bg-amber-500/20 px-2.5 py-1 font-semibold text-amber-200 transition-colors hover:bg-amber-500/30"
          >
            Atur
          </button>
        </motion.div>
      )}

      {/* 3-Mode Interactive Switcher Cards */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.26, delay: 0.04 }}
        className="mt-5 grid w-full grid-cols-3 gap-2 sm:gap-2.5"
      >
        {MODE_OPTIONS.map((mode) => {
          const Icon = mode.icon;
          const isActive = builderMode === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => onSelectBuilderMode(mode.id)}
              className={cn(
                'group relative flex flex-col items-start rounded-2xl border p-2.5 text-left transition-all duration-200 sm:p-3.5',
                isActive
                  ? mode.activeBorder
                  : 'border-border/70 bg-card/65 hover:border-border hover:bg-card'
              )}
            >
              <div className="flex w-full items-center justify-between gap-1.5">
                <div
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-xl transition-colors sm:h-8 sm:w-8',
                    isActive
                      ? mode.activeIcon
                      : 'bg-secondary/80 text-muted-foreground group-hover:text-foreground'
                  )}
                >
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </div>
                <span
                  className={cn(
                    'hidden rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-flex',
                    isActive
                      ? 'bg-background/70 text-foreground'
                      : 'bg-secondary/60 text-muted-foreground'
                  )}
                >
                  {mode.tag}
                </span>
              </div>
              <div className="mt-2 w-full">
                <div className="truncate text-xs font-semibold text-foreground sm:text-sm">
                  {mode.label}
                </div>
                <p className="mt-0.5 line-clamp-1 hidden text-[11px] text-muted-foreground sm:block">
                  {mode.description}
                </p>
              </div>
            </button>
          );
        })}
      </motion.div>

      {/* Quick Actions Dock */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.26, delay: 0.08 }}
        className="mt-3 grid w-full grid-cols-3 gap-2 sm:gap-2.5"
      >
        <button
          type="button"
          onClick={onOpenGithub}
          className="flex items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/[0.08] px-2.5 py-2 text-[11px] font-semibold text-primary transition-all hover:border-primary/55 hover:bg-primary/15 sm:px-3.5 sm:text-xs"
        >
          <FolderGit2 className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Repo GitHub</span>
        </button>

        <button
          type="button"
          onClick={onOpenImport}
          className="flex items-center justify-center gap-2 rounded-xl border border-border/80 bg-card/80 px-2.5 py-2 text-[11px] font-medium text-foreground transition-all hover:border-primary/40 hover:bg-accent/60 sm:px-3.5 sm:text-xs"
        >
          <FileUp className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate">Impor AI Studio</span>
        </button>

        <button
          type="button"
          onClick={onOpenDevicePanel}
          className="flex items-center justify-center gap-2 rounded-xl border border-border/80 bg-card/80 px-2.5 py-2 text-[11px] font-medium text-foreground transition-all hover:border-cyan-500/40 hover:bg-accent/60 sm:px-3.5 sm:text-xs"
        >
          <MonitorSmartphone className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <span className="truncate">Pair Device</span>
        </button>
      </motion.div>

      {/* Category Filter Tabs */}
      <div className="mt-6 flex w-full items-center justify-between gap-2">
        <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:inline">
          Mulai Cepat
        </span>
        <div className="mx-auto inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-border/80 bg-card/85 p-1 backdrop-blur-md sm:mx-0">
          {WELCOME_TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={cn(
                  'relative isolate shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:text-xs',
                  active
                    ? 'text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="welcome-tab-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="absolute inset-0 z-0 rounded-full bg-primary shadow-sm"
                  />
                )}
                <span className="relative z-10">{tab}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Curated Starter Prompt Cards */}
      <div className="mt-3 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
        {filteredPrompts.map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: idx * 0.03 }}
              onClick={() => handleCardClick(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleCardClick(item);
                }
              }}
              role="button"
              tabIndex={0}
              className="group relative flex cursor-pointer flex-col justify-between rounded-2xl border border-border/75 bg-card/75 p-3.5 backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:bg-card hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border',
                      item.accentClass
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-foreground sm:text-[13px]">
                      {item.title}
                    </div>
                    <Badge
                      variant="outline"
                      className="mt-0.5 h-4 border-border/60 px-1.5 text-[9px] font-medium text-muted-foreground"
                    >
                      {item.category}
                    </Badge>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (item.recommendedMode && item.recommendedMode !== builderMode) {
                        onSelectBuilderMode(item.recommendedMode);
                      }
                      onPrefillPrompt(item.prompt);
                    }}
                    title="Edit di Composer sebelum kirim"
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-muted-foreground opacity-80 transition-all hover:bg-accent hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <PenLine className="h-3 w-3" />
                  </button>
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>

              <p className="mt-2.5 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground sm:text-xs">
                {item.subtitle}
              </p>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
