import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Badge } from './ui/badge';
import { cn } from '../lib/utils';
import {
  generateCommitWithModel,
  type CommitMessageStyle,
  type WorkspaceCommitFile,
} from '../lib/commitGenerator';

interface GitHubPushDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  files: WorkspaceCommitFile[];
  deletedPaths?: string[];
  dirtyPaths?: string[];
  isVmBacked?: boolean;
  vmTotalFiles?: number;
  daytonaSandboxId?: string;
  daytonaApiKey?: string;
  daytonaApiUrl?: string;
  githubToken?: string;
  defaultRepoSlug?: string;
  defaultBranch?: string;
  activeModel?: string;
  apiKey?: string;
  demoMode?: boolean;
  onSyncVmFiles?: (
    syncedFiles: Array<{ path: string; content: string }>,
    deletedPaths: string[],
    allPaths?: string[],
    totalFiles?: number
  ) => void;
  onPushSuccess?: () => void;
}

interface DiffSummary {
  targetBranch: string;
  branchExists: boolean;
  createdBranch: boolean;
  isEmptyRepo: boolean;
  totalFiles: number;
  repoTotalFiles?: number;
  unchangedCount: number;
  addedPaths: string[];
  modifiedPaths: string[];
  deletedPaths?: string[];
  hasChanges: boolean;
  hasWorkflowChanges?: boolean;
  missingWorkflowScope?: boolean;
}

interface PushResult {
  commitSha: string;
  branch: string;
  commitUrl: string;
  branchUrl: string;
  filesPushed: number;
  addedCount?: number;
  modifiedCount?: number;
  deletedCount?: number;
  repoTotalFiles?: number;
  createdBranch?: boolean;
}

function parseRepoInput(raw: string): { owner: string; repo: string } | null {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return { owner: parts[0], repo: parts[1] };
  }
  return null;
}

function readActiveModelFromStorage(): string {
  if (typeof window === 'undefined') return 'gemini-3.8-flash';
  try {
    const raw = window.localStorage.getItem('hydrogen-chat-settings-v3') || window.localStorage.getItem('adam_studio_settings');
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (typeof parsed?.defaultModel === 'string' && parsed.defaultModel.trim()) {
        return parsed.defaultModel.trim();
      }
    }
  } catch {
    // ignore
  }
  return 'gemini-3.8-flash';
}

export function GitHubPushDialog({
  open,
  onOpenChange,
  files,
  deletedPaths = [],
  dirtyPaths = [],
  isVmBacked = false,
  vmTotalFiles = 0,
  daytonaSandboxId,
  daytonaApiKey,
  daytonaApiUrl,
  githubToken,
  defaultRepoSlug = '',
  defaultBranch = 'main',
  activeModel,
  apiKey,
  demoMode,
  onSyncVmFiles,
  onPushSuccess,
}: GitHubPushDialogProps) {
  const [repoInput, setRepoInput] = useState(defaultRepoSlug);
  const [branch, setBranch] = useState(defaultBranch || 'main');
  const [createBranchIfMissing, setCreateBranchIfMissing] = useState(true);
  const [includeWorkflows, setIncludeWorkflows] = useState(true);
  const [commitStyle, setCommitStyle] = useState<CommitMessageStyle>('short');
  const [commitMessage, setCommitMessage] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [showFiles, setShowFiles] = useState(false);

  const [checkingDiff, setCheckingDiff] = useState(false);
  const [diffSummary, setDiffSummary] = useState<DiffSummary | null>(null);
  const [diffError, setDiffError] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [genMeta, setGenMeta] = useState<{ model: string; fallback: boolean } | null>(null);
  const [pushing, setPushing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PushResult | null>(null);
  const [vmSyncedFiles, setVmSyncedFiles] = useState<WorkspaceCommitFile[] | null>(null);
  const [vmSyncedDeleted, setVmSyncedDeleted] = useState<string[] | null>(null);
  const [knownVmTotalFiles, setKnownVmTotalFiles] = useState<number>(vmTotalFiles || 0);

  useEffect(() => {
    if (vmTotalFiles > 0) setKnownVmTotalFiles(vmTotalFiles);
  }, [vmTotalFiles]);

  const genAbortRef = useRef<AbortController | null>(null);
  const diffAbortRef = useRef<AbortController | null>(null);
  const filesRef = useRef(files);
  filesRef.current = files;
  const deletedPathsRef = useRef(deletedPaths);
  deletedPathsRef.current = deletedPaths;
  const dirtyPathsRef = useRef(dirtyPaths);
  dirtyPathsRef.current = dirtyPaths;
  const onSyncVmFilesRef = useRef(onSyncVmFiles);
  onSyncVmFilesRef.current = onSyncVmFiles;
  const resolvedModel = activeModel || readActiveModelFromStorage();

  const parsedRepo = useMemo(() => parseRepoInput(repoInput), [repoInput]);
  const hasAnyWorkflowFile = useMemo(
    () => files.some((f) => f.path?.toLowerCase().startsWith('.github/workflows/')),
    [files]
  );

  const effectiveSourceFiles = useMemo(() => {
    if (!vmSyncedFiles || vmSyncedFiles.length === 0) return files;
    const map = new Map<string, WorkspaceCommitFile>();
    for (const f of files) map.set(f.path, f);
    for (const sf of vmSyncedFiles) map.set(sf.path, sf);
    for (const dp of vmSyncedDeleted || deletedPaths) map.delete(dp);
    return Array.from(map.values());
  }, [deletedPaths, files, vmSyncedDeleted, vmSyncedFiles]);

  const effectiveDeletedPaths = useMemo(
    () => Array.from(new Set([...(deletedPaths || []), ...(vmSyncedDeleted || [])])),
    [deletedPaths, vmSyncedDeleted]
  );

  const pushableFiles = useMemo(
    () =>
      effectiveSourceFiles.filter(
        (f) =>
          f.path &&
          !f.path.startsWith('node_modules/') &&
          !f.path.startsWith('.git/') &&
          !f.path.startsWith('dist/') &&
          (includeWorkflows || !f.path.toLowerCase().startsWith('.github/workflows/'))
      ),
    [effectiveSourceFiles, includeWorkflows]
  );

  const resolveLatestVmPayload = useCallback(
    async (signal?: AbortSignal) => {
      const currentFiles = filesRef.current;
      const mergedMap = new Map<string, WorkspaceCommitFile>();
      for (const f of currentFiles) mergedMap.set(f.path, f);
      const delSet = new Set<string>(deletedPathsRef.current || []);
      const dirtySet = new Set<string>(dirtyPathsRef.current || []);
      let vmSyncResult: {
        safeSynced: Array<{ path: string; content: string }>;
        safeVmDel: string[];
        allPaths?: string[];
        totalFiles?: number;
      } | null = null;

      if (isVmBacked && daytonaSandboxId) {
        try {
          const sbRes = await fetch('/api/sandbox', {
            method: 'POST',
            signal,
            headers: {
              'Content-Type': 'application/json',
              ...(daytonaApiKey?.trim() ? { 'x-daytona-api-key': daytonaApiKey.trim() } : {}),
              ...(daytonaApiUrl?.trim() ? { 'x-daytona-api-url': daytonaApiUrl.trim() } : {}),
            },
            body: JSON.stringify({
              action: 'extract-diff',
              sandboxId: daytonaSandboxId,
              isVmBacked: true,
              knownPaths: currentFiles.map((f) => f.path),
            }),
          });
          if (sbRes.ok) {
            const sbData = (await sbRes.json()) as {
              ok?: boolean;
              syncedFiles?: Array<{ path: string; content: string }>;
              deletedPaths?: string[];
              allPaths?: string[];
              totalFiles?: number;
            };
            if (sbData.ok) {
              const synced = Array.isArray(sbData.syncedFiles) ? sbData.syncedFiles : [];
              const vmDel = Array.isArray(sbData.deletedPaths) ? sbData.deletedPaths : [];
              const safeSynced = synced.filter(
                (sf) => !dirtySet.has(sf.path) && !delSet.has(sf.path)
              );
              for (const sf of safeSynced) {
                mergedMap.set(sf.path, sf);
              }
              const safeVmDel = vmDel.filter((dp) => !dirtySet.has(dp));
              for (const dp of safeVmDel) {
                mergedMap.delete(dp);
                delSet.add(dp);
              }
              if (typeof sbData.totalFiles === 'number' && sbData.totalFiles > 0) {
                setKnownVmTotalFiles(sbData.totalFiles);
              }
              setVmSyncedFiles(safeSynced);
              setVmSyncedDeleted(safeVmDel);
              vmSyncResult = {
                safeSynced,
                safeVmDel,
                allPaths: sbData.allPaths,
                totalFiles: sbData.totalFiles,
              };
            }
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') throw err;
        }
      }

      const filteredFiles = Array.from(mergedMap.values()).filter(
        (f) =>
          f.path &&
          !f.path.startsWith('node_modules/') &&
          !f.path.startsWith('.git/') &&
          !f.path.startsWith('dist/') &&
          (includeWorkflows || !f.path.toLowerCase().startsWith('.github/workflows/'))
      );

      return {
        files: filteredFiles,
        deletedPaths: Array.from(delSet),
        vmSyncResult,
      };
    },
    [daytonaApiKey, daytonaApiUrl, daytonaSandboxId, includeWorkflows, isVmBacked]
  );

  const changedFilesForAi = useMemo(() => {
    if (!diffSummary || !diffSummary.hasChanges) return pushableFiles;
    const changedSet = new Set([...diffSummary.addedPaths, ...diffSummary.modifiedPaths]);
    const subset = pushableFiles.filter((f) => changedSet.has(f.path));
    return subset.length > 0 ? subset : pushableFiles;
  }, [diffSummary, pushableFiles]);

  const runDiffCheck = useCallback(async () => {
    diffAbortRef.current?.abort();
    const hasAnyLocalItem =
      filesRef.current.length > 0 || (deletedPathsRef.current?.length || 0) > 0;
    if (!parsedRepo || (!hasAnyLocalItem && !(isVmBacked && daytonaSandboxId))) {
      setDiffSummary(null);
      setDiffError(null);
      setCheckingDiff(false);
      return;
    }

    const controller = new AbortController();
    diffAbortRef.current = controller;
    setCheckingDiff(true);
    setDiffError(null);

    try {
      const latest = await resolveLatestVmPayload(controller.signal);
      if (latest.files.length === 0 && latest.deletedPaths.length === 0) {
        setDiffSummary(null);
        setDiffError(null);
        return;
      }
      const res = await fetch('/api/github', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(githubToken?.trim() ? { 'x-github-token': githubToken.trim() } : {}),
        },
        body: JSON.stringify({
          action: 'preview-workspace-diff',
          owner: parsedRepo.owner,
          repo: parsedRepo.repo,
          branch: branch.trim() || 'main',
          createBranch: createBranchIfMissing,
          includeWorkflows,
          files: latest.files,
          deletedPaths: latest.deletedPaths,
        }),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok || data.ok === false || data.error) {
        throw new Error(String(data.message || data.error || `Gagal cek diff (${res.status})`));
      }
      setDiffSummary({
        targetBranch: String(data.targetBranch || branch || 'main'),
        branchExists: Boolean(data.branchExists),
        createdBranch: Boolean(data.createdBranch),
        isEmptyRepo: Boolean(data.isEmptyRepo),
        totalFiles: Number(data.totalFiles || latest.files.length),
        repoTotalFiles: typeof data.repoTotalFiles === 'number' ? data.repoTotalFiles : undefined,
        unchangedCount: Number(data.unchangedCount || 0),
        addedPaths: Array.isArray(data.addedPaths) ? data.addedPaths.map(String) : [],
        modifiedPaths: Array.isArray(data.modifiedPaths) ? data.modifiedPaths.map(String) : [],
        deletedPaths: Array.isArray(data.deletedPaths) ? data.deletedPaths.map(String) : [],
        hasChanges: Boolean(data.hasChanges),
        hasWorkflowChanges: Boolean(data.hasWorkflowChanges),
        missingWorkflowScope: Boolean(data.missingWorkflowScope),
      });
      if (latest.vmSyncResult) {
        onSyncVmFilesRef.current?.(
          latest.vmSyncResult.safeSynced,
          latest.vmSyncResult.safeVmDel,
          latest.vmSyncResult.allPaths,
          latest.vmSyncResult.totalFiles
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setDiffSummary(null);
      setDiffError(err instanceof Error ? err.message : 'Gagal memeriksa diff repository.');
    } finally {
      if (diffAbortRef.current === controller) {
        diffAbortRef.current = null;
        setCheckingDiff(false);
      }
    }
  }, [
    branch,
    createBranchIfMissing,
    daytonaSandboxId,
    githubToken,
    includeWorkflows,
    isVmBacked,
    parsedRepo,
    resolveLatestVmPayload,
  ]);

  useEffect(() => {
    if (open) {
      if (defaultRepoSlug && !repoInput) setRepoInput(defaultRepoSlug);
      if (defaultBranch && !branch) setBranch(defaultBranch);
      setError(null);
      setResult(null);
      setVmSyncedFiles(null);
      setVmSyncedDeleted(null);
    } else {
      genAbortRef.current?.abort();
      diffAbortRef.current?.abort();
      setGenerating(false);
      setCheckingDiff(false);
    }
  }, [open, defaultRepoSlug, defaultBranch]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      void runDiffCheck();
    }, 320);
    return () => window.clearTimeout(timer);
  }, [open, runDiffCheck]);

  const noChangesBlocked = Boolean(diffSummary && !diffSummary.hasChanges);

  const handleGenerateCommit = async () => {
    if (generating) {
      genAbortRef.current?.abort();
      setGenerating(false);
      return;
    }
    if (noChangesBlocked) return;

    const controller = new AbortController();
    genAbortRef.current = controller;
    setGenerating(true);
    setError(null);
    setGenMeta(null);

    try {
      const res = await generateCommitWithModel({
        files: changedFilesForAi,
        repoName: parsedRepo ? `${parsedRepo.owner}/${parsedRepo.repo}` : repoInput,
        branch,
        style: commitStyle,
        model: resolvedModel,
        customContext: customNote,
        apiKey,
        demoMode,
        signal: controller.signal,
        onStream: (partial) => {
          if (partial) setCommitMessage(partial);
        },
      });
      setCommitMessage(res.message);
      setGenMeta({ model: res.modelUsed, fallback: res.usedFallback });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Gagal membuat pesan commit.');
      }
    } finally {
      if (genAbortRef.current === controller) genAbortRef.current = null;
      setGenerating(false);
    }
  };

  const handlePush = async () => {
    setError(null);
    setResult(null);


    if (!parsedRepo) {
      setError('Masukkan target repository dalam format "owner/repo" atau URL GitHub.');
      return;
    }
    if (noChangesBlocked) {
      setError('Tidak ada perubahan file untuk di-commit. Ubah file workspace terlebih dahulu.');
      return;
    }
    if (!commitMessage.trim()) {
      setError('Pesan commit wajib diisi atau klik Generate AI terlebih dahulu.');
      return;
    }
    if (pushableFiles.length === 0 && effectiveDeletedPaths.length === 0) {
      setError('Tidak ada file workspace yang siap di-push.');
      return;
    }

    setPushing(true);
    try {
      const latest = await resolveLatestVmPayload();
      const res = await fetch('/api/github', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(githubToken?.trim() ? { 'x-github-token': githubToken.trim() } : {}),
        },
        body: JSON.stringify({
          action: 'push-workspace',
          owner: parsedRepo.owner,
          repo: parsedRepo.repo,
          branch: branch.trim() || 'main',
          message: commitMessage.trim(),
          createBranch: createBranchIfMissing,
          includeWorkflows,
          files: latest.files,
          deletedPaths: latest.deletedPaths,
        }),
      });

      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok || data.error || data.ok === false) {
        const rawErr = String(data.message || data.error || `Gagal push (${res.status})`);
        if (
          includeWorkflows &&
          (diffSummary?.hasWorkflowChanges || hasAnyWorkflowFile) &&
          /^not found$/i.test(rawErr.trim())
        ) {
          throw new Error(
            'GitHub mengembalikan "Not Found" karena push ini menyertakan file ".github/workflows/*" sementara PAT kamu belum punya izin "workflow". Centang scope "workflow" di PAT GitHub kamu, atau matikan centang "Sertakan .github/workflows/*" di atas.'
          );
        }
        throw new Error(rawErr);
      }

      setResult({
        commitSha: String(data.commitSha || ''),
        branch: String(data.branch || branch),
        commitUrl: String(data.commitUrl || ''),
        branchUrl: String(data.branchUrl || ''),
        filesPushed: Number(data.filesPushed || latest.files.length),
        addedCount: Number(data.addedCount || 0),
        modifiedCount: Number(data.modifiedCount || 0),
        deletedCount: Number(data.deletedCount || 0),
        repoTotalFiles: typeof data.repoTotalFiles === 'number' ? data.repoTotalFiles : undefined,
        createdBranch: Boolean(data.createdBranch),
      });

      setVmSyncedDeleted([]);
      onPushSuccess?.();
      // Refresh diff status setelah push sukses agar tidak bisa double-commit tanpa perubahan baru
      void runDiffCheck();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal push ke GitHub.');
    } finally {
      setPushing(false);
    }
  };

  const deletedDiffCount = diffSummary?.deletedPaths?.length || 0;
  const changedCount =
    (diffSummary?.addedPaths.length || 0) +
    (diffSummary?.modifiedPaths.length || 0) +
    deletedDiffCount;
  const totalProjectFilesCount = Math.max(
    diffSummary?.repoTotalFiles || 0,
    knownVmTotalFiles,
    vmTotalFiles,
    pushableFiles.length
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-16px)] max-w-xl flex-col gap-0 overflow-hidden rounded-3xl border border-border/90 bg-card/95 p-0 shadow-2xl backdrop-blur-xl sm:max-h-[88dvh]">
        <div className="shrink-0 border-b border-border/75 bg-gradient-to-r from-primary/[0.11] via-primary/[0.03] to-transparent px-4 py-3.5 pr-12 sm:px-6 sm:py-4 sm:pr-12">
          <DialogHeader className="space-y-1 text-left">
            <DialogTitle className="flex items-center gap-2.5 text-base font-semibold tracking-tight">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/35 bg-primary/15 text-primary shadow-sm">
                <UploadCloud className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="truncate">Push Workspace ke GitHub</div>
                <DialogDescription className="mt-0.5 text-xs font-normal text-muted-foreground">
                  Deteksi perubahan Git blob SHA-1 otomatis + AI Commit Generator.
                </DialogDescription>
              </div>
            </DialogTitle>
          </DialogHeader>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {!githubToken?.trim() && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                GitHub PAT belum terdeteksi. Pastikan PAT dengan izin <strong>repo / Contents write</strong> sudah tersimpan di GitHub Connector.
              </span>
            </div>
          )}

          {/* Target Repository & Branch */}
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="space-y-1.5 sm:col-span-7">
              <label className="block text-xs font-medium text-foreground">
                Repository <span className="font-mono text-[10.5px] text-muted-foreground">(owner/repo)</span>
              </label>
              <Input
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="owner/nama-repo atau URL GitHub"
                className="h-10 w-full rounded-xl border-border/85 bg-background/80 px-3 font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <GitBranch className="h-3.5 w-3.5 text-primary" />
                <span>Target Branch</span>
              </label>
              <Input
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="h-10 w-full rounded-xl border-border/85 bg-background/80 px-3 font-mono text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={createBranchIfMissing}
                onChange={(e) => setCreateBranchIfMissing(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-border accent-primary"
              />
              <span>Otomatis buat branch baru jika branch target belum ada di GitHub</span>
            </label>

            {hasAnyWorkflowFile && (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={includeWorkflows}
                  onChange={(e) => setIncludeWorkflows(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border accent-primary"
                />
                <span>
                  Sertakan file <code className="font-mono text-[10.5px]">.github/workflows/*</code> (wajib izin{' '}
                  <code className="font-mono text-[10.5px]">workflow</code> di PAT)
                </span>
              </label>
            )}
          </div>

          {diffSummary?.missingWorkflowScope && includeWorkflows && (
            <div className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <div>
                  <p className="font-semibold">PAT belum punya izin &quot;workflow&quot;</p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    Commit ini berisi <code className="font-mono">.github/workflows/*</code>. Tanpa scope{' '}
                    <code className="font-mono">workflow</code>, GitHub akan menolak push dengan error{' '}
                    <code className="font-mono">Not Found</code>.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pl-6">
                <a
                  href="https://github.com/settings/tokens"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-background/80 px-2.5 py-1 text-[11px] font-medium hover:underline"
                >
                  <span>Edit PAT (Centang workflow)</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setIncludeWorkflows(false)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-background/80 px-2.5 py-1 text-[11px] font-medium hover:bg-background"
                >
                  <span>Kecualikan Workflow</span>
                </button>
              </div>
            </div>
          )}

          {/* Pre-flight Diff Status Card */}
          <div
            className={cn(
              'rounded-2xl border p-3.5 transition-colors',
              checkingDiff
                ? 'border-border/80 bg-muted/30'
                : diffError
                  ? 'border-amber-500/35 bg-amber-500/10'
                  : noChangesBlocked
                    ? 'border-amber-500/40 bg-amber-500/[0.08]'
                    : diffSummary?.hasChanges
                      ? 'border-primary/35 bg-primary/[0.06]'
                      : 'border-border/75 bg-muted/25'
            )}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 flex-1 items-start gap-2.5 text-xs font-medium">
                {checkingDiff ? (
                  <>
                    <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary" />
                    <span className="leading-snug text-foreground">
                      Memeriksa perubahan dengan GitHub{isVmBacked ? ' & Daytona VM' : ''}...
                    </span>
                  </>
                ) : diffError ? (
                  <>
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span className="break-words leading-snug text-amber-700 dark:text-amber-300">
                      {diffError}
                    </span>
                  </>
                ) : noChangesBlocked ? (
                  <>
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0 space-y-1">
                      <p className="leading-snug text-amber-800 dark:text-amber-200">
                        Up to date — tidak ada perubahan file di branch{' '}
                        <strong className="font-mono">{diffSummary?.targetBranch}</strong>
                      </p>
                      <p className="font-mono text-[10.5px] font-normal text-amber-700/85 dark:text-amber-300/80">
                        {totalProjectFilesCount} file di repo/VM ({pushableFiles.length} dimuat di editor)
                      </p>
                    </div>
                  </>
                ) : diffSummary?.hasChanges ? (
                  <>
                    <FileDiff className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0 space-y-1">
                      <p className="leading-snug text-foreground">
                        <strong>{changedCount}</strong> file siap di-commit
                        {diffSummary.createdBranch ? ' (branch baru)' : ''}
                      </p>
                      <p className="font-mono text-[10.5px] font-normal text-muted-foreground">
                        {totalProjectFilesCount} file di repo/VM · {pushableFiles.length} di editor
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <FileDiff className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="leading-snug text-muted-foreground">
                      {totalProjectFilesCount} file di repo/VM ({pushableFiles.length} di editor — lengkapi repo & PAT untuk cek diff)
                    </span>
                  </>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void runDiffCheck()}
                  disabled={checkingDiff || !parsedRepo}
                  title="Cek ulang diff"
                  aria-label="Cek ulang diff"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border/75 bg-background/80 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
                >
                  <RefreshCw className={cn('h-3.5 w-3.5', checkingDiff && 'animate-spin')} />
                </button>

                {diffSummary?.hasChanges && (
                  <button
                    type="button"
                    onClick={() => setShowFiles((s) => !s)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border/75 bg-background/80 px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    {showFiles ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    <span>Detail</span>
                  </button>
                )}
              </div>
            </div>

            {diffSummary && diffSummary.hasChanges && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                {diffSummary.addedPaths.length > 0 && (
                  <Badge
                    variant="outline"
                    className="border-emerald-500/35 bg-emerald-500/15 px-1.5 py-0 text-emerald-700 dark:text-emerald-300"
                  >
                    +{diffSummary.addedPaths.length} baru
                  </Badge>
                )}
                {diffSummary.modifiedPaths.length > 0 && (
                  <Badge
                    variant="outline"
                    className="border-sky-500/35 bg-sky-500/15 px-1.5 py-0 text-sky-700 dark:text-sky-300"
                  >
                    ~{diffSummary.modifiedPaths.length} diubah
                  </Badge>
                )}
                {deletedDiffCount > 0 && (
                  <Badge
                    variant="outline"
                    className="border-rose-500/35 bg-rose-500/15 px-1.5 py-0 text-rose-700 dark:text-rose-300"
                  >
                    -{deletedDiffCount} dihapus
                  </Badge>
                )}
              </div>
            )}

            {showFiles && diffSummary?.hasChanges && (
              <div className="mt-2.5 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-border/70 bg-background/85 p-2 font-mono text-[10.5px]">
                {diffSummary.addedPaths.map((p) => (
                  <div key={`add-${p}`} className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                    <span className="shrink-0 rounded bg-emerald-500/15 px-1 text-[9px] font-semibold">NEW</span>
                    <span className="truncate">{p}</span>
                  </div>
                ))}
                {diffSummary.modifiedPaths.map((p) => (
                  <div key={`mod-${p}`} className="flex items-center gap-2 text-sky-700 dark:text-sky-300">
                    <span className="shrink-0 rounded bg-sky-500/15 px-1 text-[9px] font-semibold">MOD</span>
                    <span className="truncate">{p}</span>
                  </div>
                ))}
                {(diffSummary.deletedPaths || []).map((p) => (
                  <div key={`del-${p}`} className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
                    <span className="shrink-0 rounded bg-rose-500/15 px-1 text-[9px] font-semibold">DEL</span>
                    <span className="truncate line-through">{p}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Commit Message Composer */}
          <div className="space-y-2.5 rounded-2xl border border-border/85 bg-muted/20 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <GitCommitHorizontal className="h-4 w-4 text-primary" />
                <span>Pesan Commit</span>
              </div>

              <div className="inline-flex items-center rounded-xl border border-border/80 bg-background/85 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCommitStyle('short')}
                  className={cn(
                    'rounded-lg px-2.5 py-1 font-medium transition-colors',
                    commitStyle === 'short'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  Singkat
                </button>
                <button
                  type="button"
                  onClick={() => setCommitStyle('detail')}
                  className={cn(
                    'rounded-lg px-2.5 py-1 font-medium transition-colors',
                    commitStyle === 'detail'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  Detail
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                disabled={noChangesBlocked}
                placeholder="Konteks opsional (mis: tambah auth & fix mobile UI)..."
                className="h-9 w-full flex-1 rounded-xl border-border/80 bg-background/80 px-3 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleGenerateCommit}
                disabled={pushableFiles.length === 0 || pushing || noChangesBlocked || checkingDiff}
                className="h-9 shrink-0 gap-1.5 rounded-xl border border-primary/35 bg-primary/15 px-3 text-xs font-medium text-primary hover:bg-primary/25 disabled:opacity-45"
              >
                {generating ? (
                  <>
                    <X className="h-3.5 w-3.5" />
                    <span>Batal</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Generate AI</span>
                  </>
                )}
              </Button>
            </div>

            <Textarea
              rows={commitStyle === 'detail' ? 5 : 3}
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              disabled={noChangesBlocked}
              placeholder={
                noChangesBlocked
                  ? 'Tidak ada perubahan untuk di-commit — ubah file workspace terlebih dahulu.'
                  : commitStyle === 'short'
                    ? 'feat(ui): elevate ChatPane and add mobile quote popover'
                    : 'feat(ui): elevate ChatPane and add mobile quote popover\n\n- Perbaiki posisi popover agar tidak bentrok di Android\n- Tambah AI commit generator dengan mode singkat & detail'
              }
              className="min-h-[76px] resize-y rounded-xl border-border/80 bg-background/80 font-mono text-xs leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
              <span className="font-mono">
                Model AI: <strong className="text-foreground">{resolvedModel}</strong>
                {genMeta?.fallback ? ' (fallback lokal)' : ''}
              </span>
              <span className="font-mono">
                {diffSummary?.hasChanges
                  ? `${changedCount} berubah · ${totalProjectFilesCount} total repo/VM`
                  : `${totalProjectFilesCount} total repo/VM · ${pushableFiles.length} di editor`}
              </span>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          )}

          {result && (
            <div className="space-y-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-300">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Berhasil push {result.filesPushed} file ke branch{' '}
                  <Badge variant="outline" className="ml-1 font-mono text-[10px]">
                    {result.branch}
                  </Badge>
                </span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {result.commitUrl && (
                  <a
                    href={result.commitUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/35 bg-background/85 px-2.5 py-1 font-mono text-[11px] font-medium hover:underline"
                  >
                    <span>Commit {result.commitSha.slice(0, 7)}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {result.branchUrl && (
                  <a
                    href={result.branchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/35 bg-background/85 px-2.5 py-1 font-mono text-[11px] font-medium hover:underline"
                  >
                    <span>Buka Branch</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer (Mobile-Safe Sticky) */}
        <div className="shrink-0 flex flex-col gap-2 border-t border-border/75 bg-card/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-3.5">
          <span className="hidden truncate font-mono text-[11px] text-muted-foreground sm:inline">
            {parsedRepo ? `${parsedRepo.owner}/${parsedRepo.repo} → ${branch || 'main'}` : 'Target belum dipilih'}
          </span>
          <div className="grid w-full grid-cols-2 gap-2 sm:ml-auto sm:flex sm:w-auto sm:items-center">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pushing}
              className="h-10 w-full rounded-xl sm:h-9 sm:w-auto sm:px-4"
            >
              Tutup
            </Button>
            <Button
              type="button"
              onClick={handlePush}
              disabled={
                pushing ||
                generating ||
                checkingDiff ||
                noChangesBlocked ||
                (pushableFiles.length === 0 && effectiveDeletedPaths.length === 0)
              }
              title={noChangesBlocked ? 'Tidak ada perubahan file untuk di-push' : 'Commit & Push ke GitHub'}
              className="h-10 w-full gap-1.5 rounded-xl px-3 text-xs shadow-sm sm:h-9 sm:w-auto sm:px-4 sm:text-sm"
            >
              {pushing ? (
                <>
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  <span className="truncate">Pushing...</span>
                </>
              ) : (
                <>
                  <UploadCloud className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {noChangesBlocked
                      ? 'Up to Date'
                      : changedCount > 0
                        ? `Push (${changedCount})`
                        : 'Push ke GitHub'}
                  </span>
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
