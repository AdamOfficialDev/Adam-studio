import type { Attachment, BuilderMode, DeviceApprovalMode, DeviceApprovalRequest, DeviceScreenFrame, EmergentClarification, EmergentPlan, GitHubProjectContext, GroundingMetadataInfo, ThinkingLevel, TokenUsage, ToolTraceItem, VirtualWorkspace, VisualTarget } from '@/types/chat';

export interface StreamChatPayload {
  model: string;
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
    visualTarget?: VisualTarget;
    attachments?: Attachment[];
  }>;
  githubProject?: GitHubProjectContext;
  githubToken?: string;
  daytonaApiKey?: string;
  daytonaApiUrl?: string;
  builderMode?: BuilderMode;
  deviceId?: string;
  deviceApprovalMode?: DeviceApprovalMode;
  workspace?: VirtualWorkspace;
  systemInstruction: string;
  maxOutputTokens: number;
  includeThoughts: boolean;
  thinkingLevel: ThinkingLevel;
  enableGoogleSearch?: boolean;
  enableUrlContext?: boolean;
  autoFallbackOnOverload: boolean;
  fallbackModel: string;
  demoMode: boolean;
  apiKey?: string;
  continueFrom?: {
    partialContent?: string;
    partialThought?: string;
    completedTools?: Array<{
      name: string;
      argsSummary: string;
      status: string;
      resultSummary?: string;
    }>;
  };
}

export interface StreamHandlers {
  signal: AbortSignal;
  onThought: (text: string) => void;
  onDelta: (text: string) => void;
  onUsage: (usage: TokenUsage) => void;
  onGrounding?: (grounding: GroundingMetadataInfo) => void;
  onToolCall?: (item: ToolTraceItem) => void;
  onToolResult?: (item: ToolTraceItem) => void;
  onWorkspacePlan?: (plan: EmergentPlan) => void;
  onWorkspaceClarification?: (clarification: EmergentClarification) => void;
  onWorkspaceFile?: (evt: { action: 'write' | 'delete'; path: string; content?: string; language?: string }) => void;
  onWorkspaceSandbox?: (evt: { sandboxId?: string; previewUrl?: string; previewToken?: string; vmFileTree?: string[]; vmTotalFiles?: number }) => void;
  onDeviceScreen?: (frame: DeviceScreenFrame) => void;
  onDeviceApproval?: (approval: DeviceApprovalRequest) => void;
  onStatus?: (message: string) => void;
  onInfo?: (message: string) => void;
  onDone: (meta: { model: string; finishReason?: string; isDemo?: boolean; needsAutoContinue?: boolean; continueReason?: string }) => void;
  onError: (message: string) => void;
}

const MAX_VERCEL_SAFE_BYTES = 4_000_000;
const INITIAL_FETCH_TIMEOUT_MS = 35_000;
const CLIENT_STREAM_IDLE_MS = 45_000;
const utf8Encoder = new TextEncoder();

class StreamWatchdogError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StreamWatchdogError';
  }
}

async function readStreamWithIdleWatchdog(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  signal: AbortSignal,
  lastActivityAt: number,
  idleMs = CLIENT_STREAM_IDLE_MS
): Promise<Awaited<ReturnType<ReadableStreamDefaultReader<Uint8Array>['read']>>> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer: number | undefined;

    const cleanup = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };

    const failIdle = () => {
      if (settled) return;
      settled = true;
      cleanup();
      void reader.cancel().catch(() => {});
      reject(
        new StreamWatchdogError(
          'Koneksi stream terhenti (tidak ada data dari server >45 detik). Klik Continue untuk melanjutkan.'
        )
      );
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };

    const onVisibilityChange = () => {
      if (settled || document.visibilityState !== 'visible') return;
      if (Date.now() - lastActivityAt >= idleMs) {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = window.setTimeout(failIdle, 4_000);
      }
    };

    if (signal.aborted) {
      onAbort();
      return;
    }

    signal.addEventListener('abort', onAbort, { once: true });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    timer = window.setTimeout(failIdle, idleMs);

    reader.read().then(
      (res) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(res);
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      }
    );
  });
}

function buildSafeChatPayloadJson(payload: StreamChatPayload): { json: string; bytes: number } {
  const serialize = (
    msgs: StreamChatPayload['messages'],
    opts: {
      stripOlderAttachments?: boolean;
      maxTreePaths?: number;
      maxPinnedChars?: number;
      maxMsgChars?: number;
      workspaceMode?: 'full' | 'compact' | 'manifest' | 'stubs';
    } = {}
  ) => {
    const lastIdx = msgs.length - 1;
    const mappedMessages = msgs.map((m, idx) => {
      const baseText = m.visualTarget
        ? `[Visual Target Element: \`${m.visualTarget.selector}\`]\n\`\`\`html\n${m.visualTarget.outerHtml}\n\`\`\`\n\n${m.content}`
        : m.content;
      const content =
        opts.maxMsgChars && idx < lastIdx && baseText.length > opts.maxMsgChars
          ? `${baseText.slice(0, opts.maxMsgChars)}\n\n...[isi pesan lama dipotong agar muat batas payload server]`
          : baseText;

      const stripOlder = Boolean(opts.stripOlderAttachments) && idx < lastIdx;
      const strippedNotes: string[] = [];

      const attachments = stripOlder
        ? m.attachments
            ?.map((a) => {
              if (a.data) {
                strippedNotes.push(`[Lampiran terdahulu: ${a.name} (${a.mimeType})]`);
                return null;
              }
              if (a.textContent && a.textContent.length > 12_000) {
                return {
                  kind: a.kind,
                  name: a.name,
                  mimeType: a.mimeType,
                  textContent: `${a.textContent.slice(0, 12_000)}\n...[dipotong]`,
                };
              }
              return {
                kind: a.kind,
                name: a.name,
                mimeType: a.mimeType,
                textContent: a.textContent,
              };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null)
        : m.attachments?.map((a) => ({
            kind: a.kind,
            name: a.name,
            mimeType: a.mimeType,
            data: a.data,
            textContent: a.textContent,
          }));

      const finalContent =
        strippedNotes.length > 0
          ? `${content}${content ? '\n\n' : ''}${strippedNotes.join('\n')}`
          : content;

      return {
        role: m.role,
        content: finalContent,
        attachments: attachments && attachments.length > 0 ? attachments : undefined,
      };
    });

    const gh = payload.githubProject
      ? {
          owner: payload.githubProject.owner,
          repo: payload.githubProject.repo,
          branch: payload.githubProject.branch,
          commitSha: payload.githubProject.commitSha,
          treePaths: opts.maxTreePaths
            ? payload.githubProject.treePaths.slice(0, opts.maxTreePaths)
            : payload.githubProject.treePaths,
          pinnedFiles: opts.maxPinnedChars
            ? payload.githubProject.pinnedFiles.map((f) =>
                f.content.length > opts.maxPinnedChars!
                  ? { ...f, content: `${f.content.slice(0, opts.maxPinnedChars!)}\n// ...[dipotong]` }
                  : f
              )
            : payload.githubProject.pinnedFiles,
          agenticToolsEnabled: payload.githubProject.agenticToolsEnabled,
        }
      : undefined;

    const buildWorkspaceSnapshot = () => {
      const ws = payload.workspace;
      if (!ws) return undefined;
      const mode = opts.workspaceMode || 'full';
      const rawFiles = ws.files || {};

      const vmTree = Array.isArray(ws.vmFileTree) ? ws.vmFileTree.slice(0, 8000) : undefined;
      const vmBacked = Boolean(ws.vmBacked || (vmTree && vmTree.length > 0));
      const deletedPaths = Array.isArray(ws.deletedPaths) && ws.deletedPaths.length > 0 ? ws.deletedPaths : undefined;
      if (mode === 'full') {
        return {
          projectId: ws.projectId,
          files: rawFiles,
          plan: ws.plan,
          entryPath: ws.entryPath,
          daytonaSandboxId: ws.daytonaSandboxId,
          vmBacked,
          vmFileTree: vmTree,
          vmTotalFiles: ws.vmTotalFiles,
          deletedPaths,
        };
      }

      const compactFiles: typeof rawFiles = {};
      const entries = Object.entries(rawFiles);
      const prioritySet = new Set(
        [ws.activePath, ws.entryPath, 'package.json', 'index.html', 'tsconfig.json'].filter(Boolean)
      );

      for (const [p, file] of entries) {
        if (mode === 'stubs') {
          const keepFull = prioritySet.has(p) && file.content.length <= 8_000;
          compactFiles[p] = {
            ...file,
            ...(keepFull ? {} : { truncated: true }),
            content: keepFull
              ? file.content
              : '// [Dipangkas dari snapshot karena payload besar — gunakan workspace_read_file untuk membaca]',
          };
          continue;
        }

        if (mode === 'manifest') {
          const cap = prioritySet.has(p) ? 12_000 : 1_500;
          compactFiles[p] =
            file.content.length > cap
              ? {
                  ...file,
                  truncated: true,
                  content: `${file.content.slice(0, cap)}\n// ...[dipotong untuk hemat payload — baca penuh via workspace_read_file]`,
                }
              : file;
          continue;
        }

        // compact
        const cap = prioritySet.has(p) ? 24_000 : 10_000;
        compactFiles[p] =
          file.content.length > cap
            ? {
                ...file,
                truncated: true,
                content: `${file.content.slice(0, cap)}\n// ...[dipotong — gunakan workspace_read_file untuk isi penuh]`,
              }
            : file;
      }

      return {
        projectId: ws.projectId,
        files: compactFiles,
        plan: ws.plan,
        entryPath: ws.entryPath,
        daytonaSandboxId: ws.daytonaSandboxId,
        vmBacked,
        vmFileTree: vmTree,
        vmTotalFiles: ws.vmTotalFiles,
        deletedPaths,
      };
    };

    const wsSnapshot = buildWorkspaceSnapshot();

    return JSON.stringify({
      model: payload.model,
      messages: mappedMessages,
      githubProject: gh,
      builderMode: payload.builderMode || 'chat',
      deviceId: payload.deviceId,
      deviceApprovalMode: payload.deviceApprovalMode || 'high-risk',
      workspaceSnapshot: wsSnapshot,
      systemInstruction: payload.systemInstruction,
      maxOutputTokens: payload.maxOutputTokens,
      includeThoughts: payload.includeThoughts,
      thinkingLevel: payload.thinkingLevel,
      enableGoogleSearch: Boolean(payload.enableGoogleSearch),
      enableUrlContext: Boolean(payload.enableUrlContext),
      autoFallbackOnOverload: payload.autoFallbackOnOverload,
      fallbackModel: payload.fallbackModel,
      demoMode: payload.demoMode,
      continueFrom: payload.continueFrom,
    });
  };

  const measure = (json: string) => ({ json, bytes: utf8Encoder.encode(json).length });

  let candidate = measure(serialize(payload.messages));
  if (candidate.bytes <= MAX_VERCEL_SAFE_BYTES) return candidate;

  candidate = measure(serialize(payload.messages, { stripOlderAttachments: true }));
  if (candidate.bytes <= MAX_VERCEL_SAFE_BYTES) return candidate;

  candidate = measure(
    serialize(payload.messages, {
      stripOlderAttachments: true,
      maxTreePaths: 200,
      maxPinnedChars: 24_000,
      maxMsgChars: 24_000,
      workspaceMode: 'compact',
    })
  );
  if (candidate.bytes <= MAX_VERCEL_SAFE_BYTES) return candidate;

  candidate = measure(
    serialize(payload.messages, {
      stripOlderAttachments: true,
      maxTreePaths: 150,
      maxPinnedChars: 12_000,
      maxMsgChars: 16_000,
      workspaceMode: 'manifest',
    })
  );
  if (candidate.bytes <= MAX_VERCEL_SAFE_BYTES) return candidate;

  let trimmed = [...payload.messages];
  while (trimmed.length > 1) {
    trimmed = trimmed.slice(1);
    candidate = measure(
      serialize(trimmed, {
        stripOlderAttachments: true,
        maxTreePaths: 120,
        maxPinnedChars: 8_000,
        maxMsgChars: 12_000,
        workspaceMode: 'manifest',
      })
    );
    if (candidate.bytes <= MAX_VERCEL_SAFE_BYTES) return candidate;
  }

  candidate = measure(
    serialize(trimmed, {
      stripOlderAttachments: true,
      maxTreePaths: 80,
      maxPinnedChars: 4_000,
      maxMsgChars: 8_000,
      workspaceMode: 'stubs',
    })
  );

  return candidate;
}

export async function streamChatCompletion(
  payload: StreamChatPayload,
  handlers: StreamHandlers
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const normalizedKeys = (payload.apiKey || '')
    .split(/[\r\n,;]+/)
    .map((k) => k.trim())
    .filter(Boolean);

  if (normalizedKeys.length > 0) {
    headers['x-gemini-api-key'] = normalizedKeys.join(',');
  }

  if (payload.githubToken?.trim()) {
    headers['x-github-token'] = payload.githubToken.trim();
  }
  if (payload.daytonaApiKey?.trim()) {
    headers['x-daytona-api-key'] = payload.daytonaApiKey.trim();
  }
  if (payload.daytonaApiUrl?.trim()) {
    headers['x-daytona-api-url'] = payload.daytonaApiUrl.trim();
  }

  const { json: safeBody, bytes: payloadBytes } = buildSafeChatPayloadJson(payload);
  if (payloadBytes > 4_350_000) {
    const sizeMb = (payloadBytes / (1024 * 1024)).toFixed(2);
    handlers.onError(
      `Ukuran payload (${sizeMb} MB) melebihi batas maksimal server Vercel (4.5 MB). Kecilkan atau kurangi jumlah lampiran pada pesan ini.`
    );
    return;
  }

  const streamController = new AbortController();
  const onParentAbort = () => streamController.abort();
  if (handlers.signal.aborted) {
    streamController.abort();
  } else {
    handlers.signal.addEventListener('abort', onParentAbort, { once: true });
  }

  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  try {
    let fetchTimedOut = false;
    const fetchTimer = window.setTimeout(() => {
      fetchTimedOut = true;
      streamController.abort();
    }, INITIAL_FETCH_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: safeBody,
        signal: streamController.signal,
      });
    } catch (err) {
      if (fetchTimedOut && !handlers.signal.aborted) {
        handlers.onError(
          'Server tidak merespons dalam 35 detik. Klik Continue atau coba lagi.'
        );
        return;
      }
      throw err;
    } finally {
      window.clearTimeout(fetchTimer);
    }

    if (!response.ok) {
      const errText = await response.text();
      if (
        response.status === 413 ||
        /FUNCTION_PAYLOAD_TOO_LARGE|Request Entity Too Large/i.test(errText)
      ) {
        handlers.onError(
          'Ukuran payload melebihi batas 4.5 MB Vercel (HTTP 413). Kurangi ukuran atau jumlah lampiran lalu coba lagi.'
        );
        return;
      }
      handlers.onError(errText || `HTTP Error ${response.status}`);
      return;
    }

    if (!response.body) {
      handlers.onError('Browser tidak menerima ReadableStream dari server.');
      return;
    }

    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let receivedTerminalEvent = false;

  const processBlock = (rawBlock: string) => {
    if (!rawBlock.trim() || rawBlock.startsWith(':')) return;

    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of rawBlock.split('\n')) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length === 0) return;

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(dataLines.join('\n'));
    } catch {
      return;
    }

    if (eventName === 'thought' && typeof parsed.text === 'string') {
      handlers.onThought(parsed.text);
    } else if (eventName === 'delta' && typeof parsed.text === 'string') {
      handlers.onDelta(parsed.text);
    } else if (eventName === 'tool_call') {
      handlers.onToolCall?.(parsed as unknown as ToolTraceItem);
    } else if (eventName === 'tool_result') {
      handlers.onToolResult?.(parsed as unknown as ToolTraceItem);
    } else if (eventName === 'workspace_plan' && parsed.plan) {
      handlers.onWorkspacePlan?.(parsed.plan as unknown as EmergentPlan);
    } else if (eventName === 'workspace_clarification' && parsed.clarification) {
      handlers.onWorkspaceClarification?.(parsed.clarification as unknown as EmergentClarification);
    } else if (eventName === 'workspace_file' && typeof parsed.path === 'string') {
      handlers.onWorkspaceFile?.(parsed as unknown as { action: 'write' | 'delete'; path: string; content?: string; language?: string });
    } else if (eventName === 'workspace_sandbox') {
      handlers.onWorkspaceSandbox?.(parsed as unknown as { sandboxId?: string; previewUrl?: string; previewToken?: string; vmFileTree?: string[]; vmTotalFiles?: number });
    } else if (eventName === 'device_screen' && parsed.frame) {
      handlers.onDeviceScreen?.(parsed.frame as unknown as DeviceScreenFrame);
    } else if (eventName === 'device_approval' && parsed.approval) {
      handlers.onDeviceApproval?.(parsed.approval as unknown as DeviceApprovalRequest);
    } else if (eventName === 'grounding' && parsed.grounding) {
      handlers.onGrounding?.(parsed.grounding as unknown as GroundingMetadataInfo);
    } else if (eventName === 'usage') {
      handlers.onUsage(parsed as TokenUsage);
    } else if (eventName === 'status' && typeof parsed.message === 'string') {
      handlers.onStatus?.(parsed.message);
    } else if (eventName === 'info' && typeof parsed.message === 'string') {
      handlers.onInfo?.(parsed.message);
    } else if (eventName === 'done') {
      receivedTerminalEvent = true;
      handlers.onDone({
        model: String(parsed.model ?? payload.model),
        finishReason: typeof parsed.finishReason === 'string' ? parsed.finishReason : undefined,
        isDemo: Boolean(parsed.isDemo),
        needsAutoContinue: Boolean(parsed.needsAutoContinue),
        continueReason: typeof parsed.continueReason === 'string' ? parsed.continueReason : undefined,
      });
    } else if (eventName === 'error') {
      receivedTerminalEvent = true;
      handlers.onError(
        typeof parsed.message === 'string'
          ? parsed.message
          : 'Terjadi kesalahan pada stream SSE.'
      );
    }
  };

    let lastActivityAt = Date.now();
    try {
      while (true) {
        const { value, done } = await readStreamWithIdleWatchdog(
          reader,
          streamController.signal,
          lastActivityAt
        );
        if (done) break;
        lastActivityAt = Date.now();

        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

        let boundaryIndex: number;
        while ((boundaryIndex = buffer.indexOf('\n\n')) !== -1) {
          const rawBlock = buffer.slice(0, boundaryIndex);
          buffer = buffer.slice(boundaryIndex + 2);
          processBlock(rawBlock);
        }
      }

      if (buffer.trim()) {
        processBlock(buffer);
      }
    } catch (err) {
      if (err instanceof StreamWatchdogError) {
        receivedTerminalEvent = true;
        handlers.onError(err.message);
        return;
      }
      throw err;
    }

    if (!receivedTerminalEvent && !handlers.signal.aborted) {
      handlers.onError(
        'Koneksi stream SSE terputus mendadak sebelum server selesai mengirim respons (timeout / jaringan terputus).'
      );
    }
  } finally {
    handlers.signal.removeEventListener('abort', onParentAbort);
    if (reader) {
      void reader.cancel().catch(() => {});
    }
  }
}
