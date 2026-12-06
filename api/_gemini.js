import {
  GITHUB_TOOL_DECLARATIONS,
  buildProjectSystemSection,
  executeGitHubTool,
} from './_github.js';
import {
  getKeyCooldownState,
  getKeyStatusSnapshot,
  getSharedCooldownMap,
  hydrateKeyCooldowns,
  recordKeyCooldown,
} from './_cooldown.js';
import { ensureDaytonaSandbox, execDaytonaCommand, deployAndPreviewDaytona, syncFilesToDaytona, cloneGitHubIntoDaytona, readDaytonaFile, writeDaytonaFile, deleteDaytonaFile, searchDaytonaFiles, listDaytonaTree } from './_daytona.js';
import {
  DEVICE_AGENT_SKILL,
  DEVICE_TOOL_DECLARATIONS,
  executeDeviceAgentTool,
} from './_device.js';
// ============================================================================
// EMERGENT E1 AUTONOMOUS BUILDER SKILL & VIRTUAL WORKSPACE TOOLS
// ============================================================================
const EMERGENT_AGENT_SKILL = [
  '[EMERGENT E1 AUTONOMOUS APP BUILDER WORKFLOW — ALA EMERGENT.SH]',
  'Kamu adalah Product Architect & Autonomous App Builder di Multi-File Virtual Workspace yang terhubung ke Code Editor & Live Preview di sebelah kanan layar.',
  'IKUTI SIKLUS EMERGENT SECARA CERDAS:',
  '0. DISCOVERY & SUGGESTIONS (WAJIB UNTUK IDE BARU / PERMINTAAN TERBUKA):',
  '   - Jika user baru memulai ide aplikasi/fitur besar dan belum merinci fitur, gaya visual, atau alur pengguna, PANGGIL tool `emergent_ask_clarification` TERLEBIH DAHULU sebelum menulis kode!',
  '   - Buat 2-4 pertanyaan terstruktur: (a) Fitur Inti (`multiple` + `allowCustomInput: true`), (b) Gaya Visual / UX (`single`), (c) Target Pengguna / Integrasi / Kebutuhan Khusus (`single` atau `input`).',
  '   - Tandai 1-2 opsi terbaik dengan `recommended: true` dan isi `recommendation` dengan saran arsitektur/produk dari sudut pandang Principal Architect.',
  '   - Setelah memanggil `emergent_ask_clarification`, HENTIKAN pemanggilan tool build di giliran ini. Berikan pengantar singkat dan persilakan user memilih opsi atau mengisi input pada kartu interaktif.',
  '   - LEWATI Langkah 0 dan langsung ke Langkah 1 jika: user baru saja menjawab klarifikasi, memberi spesifikasi file-level yang sangat detail, meminta perbaikan bug/error, atau berkata "langsung buat / pakai rekomendasi AI".',
  '1. PLANNING: Di awal pembangunan/perubahan kode, WAJIB panggil `emergent_set_plan` dengan judul proyek, ringkasan arsitektur, stack, dan 3-6 task konkret.',
  '2. INSPECT & PROYEK BESAR (VM-BACKED):',
  '   - Pada proyek besar / repo GitHub yang di-clone ke Daytona, editor UI hanya memuat 40 file prioritas awal sementara SELURUH proyek ada di Daytona VM / `vmFileTree`.',
  '   - JANGAN pernah berasumsi proyek hanya punya 40 file! Gunakan `workspace_list_files` (1x di awal atau dengan filter `dir`/`query`) untuk memetakan struktur proyek, lalu gunakan `workspace_search` dan `workspace_read_file` secara TERARAH pada file/folder target.',
  '   - EFISIENSI PENCARIAN: Jangan jalankan `workspace_search` dengan regex generik lebar (seperti `val |fun ` atau `data class `) ke seluruh repo berulang kali. Selalu persempit dengan parameter `dir` atau cari nama simbol spesifik. Jika hasil `workspace_search` mengembalikan `truncated: true`, periksa ringkasan `topFiles` atau lanjutkan membaca file target dengan `workspace_read_file` — jangan mengulang search dengan query identik.',
  '   - Jika GitHub repo terhubung dan belum di-clone ke Daytona VM, panggil `sandbox_clone_github`.',
  '3. BUILD MODULAR: Buat & edit file lewat `workspace_write_file` atau `workspace_patch_file` (perubahan otomatis disinkronkan per-file ke Daytona VM tanpa menghapus file repo lainnya).',
  '   - Untuk app React baru dari nol (tanpa package.json / tanpa Daytona): gunakan entry src/App.tsx + komponen di src/components/... dengan React, Tailwind CSS, dan lucide-react agar jalan di Browser Preview.',
  '   - Untuk repo GitHub existing / Daytona VM: ikuti stack & package.json repo yang ada.',
  '4. PROGRESS TRACKING: Update progres setiap task via `emergent_update_task` (in_progress -> completed).',
  '5. SELF-VERIFICATION: Sebelum menyusun balasan akhir, panggil `workspace_verify_project` (dan pada repo VM-backed dengan Daytona aktif, verifikasi dengan `sandbox_run_command` seperti `npx tsc --noEmit` atau `npm run build`).',
  '6. FILE BESAR & PROTOKOL EFISIENSI (WAJIB):',
  '   - Untuk file besar (>300 baris seperti src/App.tsx atau api/_gemini.js), PANGGIL `workspace_file_outline` TERLEBIH DAHULU untuk mendapatkan peta simbol + nomor baris dalam 1 call, lalu baca blok target dengan `workspace_read_file` (rentang 400-800 baris sekaligus, JANGAN sepotong-sepotong 150 baris!).',
  '   - Untuk membaca beberapa file sekaligus, gunakan `workspace_read_files` (hingga 6 file per 1 call).',
  '   - Jika sesi dilanjutkan via Auto-Continue/Continue, periksa Plan Aktif dan langsung lanjutkan task/edit yang tersisa tanpa membaca ulang file yang sudah selesai diperiksa.',
  '7. FINAL REPORT & NEXT SUGGESTIONS: Jangan tulis ulang semua isi kode ke chat. Berikan ringkasan elegan fitur, arsitektur file, hasil verifikasi, dan 2-3 saran peningkatan fitur berikutnya (opsional tawarkan opsi lanjutan).',
].join('\n');


const DAYTONA_TOOL_DECLARATIONS = [
  {
    name: 'sandbox_run_command',
    description: 'Menjalankan perintah shell nyata (seperti npm install framer-motion, npx tsc --noEmit, npm run build) di Daytona Cloud Linux VM.',
    parameters: {
      type: 'OBJECT',
      properties: {
        command: { type: 'STRING', description: 'Perintah bash yang akan dijalankan di folder project' },
      },
      required: ['command'],
    },
  },
  {
    name: 'sandbox_start_preview',
    description: 'Mengunggah seluruh file workspace ke Daytona Cloud Sandbox, menjalankan npm install & vite dev server, lalu mengembalikan Live Preview URL nyata.',
    parameters: {
      type: 'OBJECT',
      properties: {
        port: { type: 'NUMBER', description: 'Port dev server (default 5173)' },
      },
    },
  },

  {
    name: 'sandbox_clone_github',
    description: 'Meng-clone repository GitHub langsung ke Daytona Cloud Linux VM ($HOME/adam-app) dan menyinkronkan file sumbernya ke Emergent Virtual Workspace. Gunakan saat pengguna ingin membuka, mengedit, atau menjalankan proyek GitHub yang sudah ada di Emergent & Daytona.',
    parameters: {
      type: 'OBJECT',
      properties: {
        owner: { type: 'STRING', description: 'Owner GitHub (opsional jika repo sudah terhubung di sesi)' },
        repo: { type: 'STRING', description: 'Nama repo GitHub (opsional jika repo sudah terhubung di sesi)' },
        branch: { type: 'STRING', description: 'Branch target (opsional)' },
        autoStart: { type: 'BOOLEAN', description: 'Jika true, langsung install dependencies & jalankan dev server preview (default false)' },
      },
    },
  },
];

function isTruncatedWorkspaceFile(fileObj) {
  if (!fileObj) return false;
  if (fileObj.truncated === true) return true;
  const txt = String(fileObj.content || '');
  return (
    txt.includes('// [Dipangkas dari snapshot karena payload besar') ||
    txt.includes('// ...[dipotong untuk hemat payload') ||
    txt.includes('// ...[dipotong — gunakan workspace_read_file')
  );
}

async function executeDaytonaAgentTool({ name, args, workspaceState, daytonaConfig, githubProject, githubToken, sendEvent, signal }) {
  try {
    if (!daytonaConfig?.apiKey) {
      return { ok: false, summary: 'DAYTONA_API_KEY belum diset', response: { error: 'DAYTONA_API_KEY missing' } };
    }
    const isVmBacked = Boolean(
      workspaceState.vmBacked ||
        (Array.isArray(workspaceState.vmFileTree) && workspaceState.vmFileTree.length > 0)
    );
    const getSyncableEntries = () => {
      if (isVmBacked) {
        const dirtySet = workspaceState.dirtyPaths instanceof Set ? workspaceState.dirtyPaths : new Set();
        return Array.from(dirtySet)
          .map((p) => workspaceState.files?.[p])
          .filter((f) => f && !isTruncatedWorkspaceFile(f))
          .map((f) => ({ path: f.path, content: f.content }));
      }
      return Object.values(workspaceState.files || {})
        .filter((f) => f && !isTruncatedWorkspaceFile(f))
        .map((f) => ({ path: f.path, content: f.content }));
    };

    if (name === 'sandbox_clone_github') {
      const owner = String(args?.owner || githubProject?.owner || '').trim();
      const repo = String(args?.repo || githubProject?.repo || '').trim();
      const branch = String(args?.branch || githubProject?.branch || 'main').trim();
      if (!owner || !repo) {
        return { ok: false, summary: 'Repo belum ditentukan', response: { error: 'Hubungkan GitHub repo terlebih dahulu atau berikan owner & repo.' } };
      }
      sendEvent('status', { message: `Meng-clone ${owner}/${repo} ke Daytona VM...` });
      const out = await cloneGitHubIntoDaytona({
        sandboxId: workspaceState.daytonaSandboxId,
        projectId: workspaceState.projectId || '',
        owner,
        repo,
        branch,
        githubToken: githubToken || '',
        autoStart: Boolean(args?.autoStart),
        maxWorkspaceFiles: 40,
        apiKey: daytonaConfig.apiKey,
        apiUrl: daytonaConfig.apiUrl,
        signal,
      });
      if (out.sandboxId) workspaceState.daytonaSandboxId = out.sandboxId;
      workspaceState.vmBacked = true;
      if (workspaceState.dirtyPaths instanceof Set) workspaceState.dirtyPaths.clear();
      if (workspaceState.deletedPaths instanceof Set) workspaceState.deletedPaths.clear();
      const clonedFiles = Array.isArray(out.files) ? out.files : [];
      for (const f of clonedFiles) {
        const p = normWsPath(f.path);
        if (!p) continue;
        const lang = detectWsLang(p);
        workspaceState.files[p] = { path: p, content: f.content, language: lang, updatedAt: Date.now() };
        sendEvent('workspace_file', { action: 'write', path: p, content: f.content, language: lang });
      }
      if (Array.isArray(out.allPaths) && out.allPaths.length > 0) {
        workspaceState.vmFileTree = out.allPaths;
        workspaceState.vmTotalFiles = out.totalFiles || out.allPaths.length;
      }
      if (out.sandboxId) {
        sendEvent('workspace_sandbox', {
          sandboxId: out.sandboxId,
          ...(Array.isArray(out.allPaths) && out.allPaths.length > 0
            ? { vmFileTree: out.allPaths, vmTotalFiles: out.totalFiles || out.allPaths.length }
            : {}),
          ...(out.previewUrl ? { previewUrl: out.previewUrl } : {}),
          ...(out.previewToken ? { previewToken: out.previewToken } : {}),
        });
      }
      return {
        ok: Boolean(out.ok),
        summary: out.ok ? `Cloned ${owner}/${repo} (${out.totalFiles || clonedFiles.length} file di VM, ${clonedFiles.length} di editor)` : out.message || 'Gagal clone repo',
        response: {
          ok: Boolean(out.ok),
          sandboxId: out.sandboxId,
          owner,
          repo,
          branch,
          totalFiles: out.totalFiles,
          importedToWorkspace: clonedFiles.length,
          note: 'Seluruh file proyek sudah ada di Daytona VM ($HOME/adam-app). Gunakan workspace_list_files / workspace_search / workspace_read_file untuk mengakses file apa pun.',
          previewUrl: out.previewUrl,
          message: out.message,
          output: out.output || out.cloneOutput,
        },
      };
    }
    if (name === 'sandbox_run_command') {
      const command = String(args?.command || '').trim();
      if (!command) return { ok: false, summary: 'Command kosong', response: { error: 'Command wajib diisi' } };
      sendEvent('status', { message: `Menjalankan perintah di Daytona VM: ${command.slice(0, 60)}...` });
      const sb = await ensureDaytonaSandbox({
        sandboxId: workspaceState.daytonaSandboxId,
        projectId: workspaceState.projectId || '',
        apiKey: daytonaConfig.apiKey,
        apiUrl: daytonaConfig.apiUrl,
        signal,
      });
      workspaceState.daytonaSandboxId = sb.id;
      const syncEntries = getSyncableEntries();
      const delEntries = workspaceState.deletedPaths instanceof Set ? Array.from(workspaceState.deletedPaths) : [];
      if (syncEntries.length > 0 || delEntries.length > 0) {
        await syncFilesToDaytona({
          sandboxId: sb.id,
          files: syncEntries,
          deletedPaths: delEntries,
          allowEmpty: delEntries.length > 0,
          cleanSrc: false,
          projectId: workspaceState.projectId || '',
          apiKey: daytonaConfig.apiKey,
          apiUrl: daytonaConfig.apiUrl,
          signal,
        });
        if (workspaceState.dirtyPaths instanceof Set) workspaceState.dirtyPaths.clear();
        if (workspaceState.deletedPaths instanceof Set) workspaceState.deletedPaths.clear();
      }
      const res = await execDaytonaCommand({
        sandboxId: sb.id,
        command,
        cwd: '$HOME/adam-app',
        timeoutSec: 150,
        apiKey: daytonaConfig.apiKey,
        apiUrl: daytonaConfig.apiUrl,
        signal,
      });
      sendEvent('workspace_sandbox', { sandboxId: sb.id });
      return {
        ok: res.exitCode === 0,
        summary: (res.exitCode === 0 ? 'Sukses: ' : 'Exit ' + res.exitCode + ': ') + command.slice(0, 48),
        response: {
          exitCode: res.exitCode,
          output: res.output.slice(-7000),
          ...(res.exitCode !== 0
            ? {
                selfHealInstruction:
                  'Perintah gagal. Analisis error log di atas, perbaiki package.json atau file kode yang bermasalah di workspace, lalu jalankan ulang command untuk memverifikasi perbaikan.',
              }
            : {}),
        },
      };
    }

    if (name === 'sandbox_start_preview') {
      const port = Number(args?.port) || 5173;
      sendEvent('status', { message: `Menyiapkan Daytona VM & menjalankan dev server port ${port}...` });
      const syncEntries = getSyncableEntries();
      const delEntries = workspaceState.deletedPaths instanceof Set ? Array.from(workspaceState.deletedPaths) : [];
      const out = await deployAndPreviewDaytona({
        sandboxId: workspaceState.daytonaSandboxId,
        projectId: workspaceState.projectId || '',
        files: syncEntries,
        deletedPaths: delEntries,
        preserveVmFiles: isVmBacked,
        githubProject: githubProject || null,
        githubToken: githubToken || '',
        port,
        apiKey: daytonaConfig.apiKey,
        apiUrl: daytonaConfig.apiUrl,
        signal,
      });
      if (out.ok) {
        if (workspaceState.dirtyPaths instanceof Set) workspaceState.dirtyPaths.clear();
        if (workspaceState.deletedPaths instanceof Set) workspaceState.deletedPaths.clear();
      }
      if (out.sandboxId) workspaceState.daytonaSandboxId = out.sandboxId;
      if (out.ok && out.previewUrl) {
        sendEvent('workspace_sandbox', {
          sandboxId: out.sandboxId,
          previewUrl: out.previewUrl,
          previewToken: out.previewToken,
        });
      }
      return {
        ok: Boolean(out.ok),
        summary: out.ok ? 'Daytona Preview aktif: ' + out.previewUrl : out.message || 'Gagal start preview',
        response: {
          ...out,
          ...(!out.ok
            ? {
                selfHealInstruction:
                  'Deploy/preview Daytona gagal. Periksa installOutput/devLogs/output, perbaiki file workspace (misal package.json atau TypeScript error), lalu jalankan ulang sandbox_start_preview.',
              }
            : {}),
        },
      };
    }

    return { ok: false, summary: 'Unknown sandbox tool', response: { error: 'Unknown sandbox tool' } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, summary: msg, response: { error: msg } };
  }
}

const WORKSPACE_TOOL_DECLARATIONS = [
  {
    name: 'workspace_file_outline',
    description: 'Mengekstrak peta simbol (export, function, const/hook, class, interface, type, fun, def, heading) beserta nomor baris dari file besar dalam 1 tool call tanpa menguras token.',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: { type: 'STRING', description: 'Path file target di workspace/VM/GitHub' },
        query: { type: 'STRING', description: 'Filter nama simbol opsional' },
      },
      required: ['path'],
    },
  },
  {
    name: 'workspace_read_files',
    description: 'Membaca hingga 6 file sekaligus dalam 1 tool call (mendukung rentang startLine/endLine per item) untuk menghemat budget tool call pada proyek besar.',
    parameters: {
      type: 'OBJECT',
      properties: {
        files: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              path: { type: 'STRING' },
              startLine: { type: 'NUMBER' },
              endLine: { type: 'NUMBER' },
            },
            required: ['path'],
          },
          description: 'Daftar maksimal 6 file yang akan dibaca dalam satu batch',
        },
      },
      required: ['files'],
    },
  },
  {
    name: 'emergent_ask_clarification',
    description: 'Menampilkan kartu pertanyaan interaktif (pilihan tunggal, multi-pilih, input kustom, dan rekomendasi AI) ala emergent.sh agar user bisa menentukan fitur, gaya desain, dan spesifikasi sebelum atau sesudah build.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Judul kartu brief interaktif, misal: Rancang Detail Aplikasi Anda' },
        subtitle: { type: 'STRING', description: 'Penjelasan singkat kenapa pertanyaan ini membantu hasil build lebih akurat' },
        recommendation: { type: 'STRING', description: 'Saran & rekomendasi arsitektur/fitur terbaik dari Emergent E1' },
        questions: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              id: { type: 'STRING' },
              question: { type: 'STRING' },
              type: { type: 'STRING', description: 'single | multiple | input' },
              placeholder: { type: 'STRING', description: 'Placeholder untuk kolom input kustom' },
              allowCustomInput: { type: 'BOOLEAN', description: 'Aktifkan input bebas selain pilihan opsi' },
              options: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    id: { type: 'STRING' },
                    label: { type: 'STRING' },
                    description: { type: 'STRING' },
                    recommended: { type: 'BOOLEAN' },
                  },
                  required: ['id', 'label'],
                },
              },
            },
            required: ['id', 'question', 'type'],
          },
        },
      },
      required: ['title', 'questions'],
    },
  },
  {
    name: 'emergent_set_plan',
    description: 'Menetapkan atau memperbarui Blueprint Plan & daftar task di Emergent Plan Card.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Judul singkat proyek atau fitur' },
        summary: { type: 'STRING', description: 'Ringkasan arsitektur singkat' },
        stack: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Stack teknologi utama' },
        status: { type: 'STRING', description: 'planning | building | verifying | ready | error' },
        tasks: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              id: { type: 'STRING' },
              title: { type: 'STRING' },
              status: { type: 'STRING', description: 'pending | in_progress | completed | failed' },
              detail: { type: 'STRING' },
            },
            required: ['id', 'title', 'status'],
          },
        },
      },
      required: ['title', 'summary', 'tasks'],
    },
  },
  {
    name: 'emergent_update_task',
    description: 'Memperbarui status satu task di Emergent Plan Card.',
    parameters: {
      type: 'OBJECT',
      properties: {
        taskId: { type: 'STRING' },
        status: { type: 'STRING', description: 'pending | in_progress | completed | failed' },
        planStatus: { type: 'STRING', description: 'planning | building | verifying | ready | error' },
        detail: { type: 'STRING' },
      },
      required: ['taskId', 'status'],
    },
  },
  {
    name: 'workspace_list_files',
    description: 'Melihat daftar file yang saat ini ada di Emergent Virtual Workspace dan/atau Daytona VM.',
    parameters: {
      type: 'OBJECT',
      properties: {
        dir: { type: 'STRING', description: 'Filter subfolder opsional (misal src/components)' },
        query: { type: 'STRING', description: 'Kata kunci filter path file opsional' },
      },
    },
  },
  {
    name: 'workspace_read_file',
    description: 'Membaca isi lengkap (atau rentang baris tertentu) satu file di Emergent Virtual Workspace atau Daytona VM.',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: { type: 'STRING', description: 'Path file, misal src/App.tsx' },
        startLine: { type: 'INTEGER', description: 'Baris awal opsional (1-based) untuk file besar' },
        endLine: { type: 'INTEGER', description: 'Baris akhir opsional (1-based) untuk file besar' },
      },
      required: ['path'],
    },
  },
  {
    name: 'workspace_write_file',
    description: 'Membuat atau menulis ulang file secara lengkap di Emergent Virtual Workspace & Live Preview.',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: { type: 'STRING', description: 'Path file, misal src/App.tsx atau index.html' },
        content: { type: 'STRING', description: 'Isi file utuh dan valid tanpa placeholder' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'workspace_patch_file',
    description:
      'Mengedit blok tertentu pada file yang sudah ada. Untuk file besar, sangat disarankan memakai startLine + endLine (berdasarkan workspace_file_outline) agar presisi dan hemat token. Mendukung 3 mode: (1) startLine+endLine+replace langsung mengganti rentang baris; (2) startLine+endLine+search+replace membatasi search di rentang baris tersebut; (3) search+replace klasik.',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: { type: 'STRING', description: 'Path file target' },
        startLine: {
          type: 'INTEGER',
          description: 'Baris awal opsional (1-based inklusif). Wajib diisi bersama endLine jika tidak memakai search.',
        },
        endLine: {
          type: 'INTEGER',
          description: 'Baris akhir opsional (1-based inklusif).',
        },
        search: {
          type: 'STRING',
          description: 'Teks lama yang akan diganti (wajib jika startLine/endLine tidak diberikan; opsional sebagai guard jika startLine/endLine diberikan).',
        },
        replace: {
          type: 'STRING',
          description: 'Teks baru pengganti (boleh string kosong "" untuk menghapus blok).',
        },
      },
      required: ['path', 'replace'],
    },
  },
  {
    name: 'workspace_delete_file',
    description: 'Menghapus file dari Emergent Virtual Workspace.',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: { type: 'STRING' },
      },
      required: ['path'],
    },
  },
  {
    name: 'workspace_verify_project',
    description: 'Memvalidasi entry point, import lokal, dan kebersihan sintaks proyek di workspace.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'workspace_search',
    description: 'Mencari teks atau pola regex di seluruh file proyek (termasuk proyek besar ribuan file di Daytona VM). Mengembalikan daftar match, ringkasan topFiles, dan flag truncated jika hasil melebihi batas.',
    parameters: {
      type: 'OBJECT',
      properties: {
        pattern: { type: 'STRING', description: 'Teks atau regex yang dicari' },
        dir: { type: 'STRING', description: 'Subfolder opsional (misal src/components atau app/src/main)' },
        isRegex: { type: 'BOOLEAN', description: 'True jika pattern berupa regex' },
        offset: { type: 'INTEGER', description: 'Offset hasil opsional untuk paging jika truncated: true (default 0)' },
      },
      required: ['pattern'],
    },
  },
];

function normWsPath(rawPath) {
  return String(rawPath || '').trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '').replace(/\/{2,}/g, '/');
}

function detectWsLang(p) {
  const lower = p.toLowerCase();
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.ts')) return 'typescript';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.html')) return 'html';
  if (lower.endsWith('.json')) return 'json';
  return 'text';
}

function canSkipDaytonaEnsure(workspaceState) {
  return Boolean(
    workspaceState.daytonaSandboxId &&
      workspaceState.verifiedSandboxId === workspaceState.daytonaSandboxId &&
      workspaceState.toolboxBaseUrl
  );
}

function recordDaytonaVerified(workspaceState, res) {
  if (res?.sandboxId) workspaceState.verifiedSandboxId = res.sandboxId;
  if (res?.toolboxBaseUrl) workspaceState.toolboxBaseUrl = res.toolboxBaseUrl;
}

function resetDaytonaVerified(workspaceState) {
  workspaceState.verifiedSandboxId = '';
  workspaceState.toolboxBaseUrl = undefined;
}

async function fetchFullWorkspaceFileContent(p, { files, workspaceState, daytonaConfig, githubProject, githubToken, startLine, endLine, signal }) {
  const existing = files[p];
  if (existing && !isTruncatedWorkspaceFile(existing)) {
    const lines = existing.content.split('\n');
    if (!startLine && !endLine) {
      return { ok: true, content: existing.content, totalLines: lines.length, source: 'workspace' };
    }
    const a = startLine ? Math.max(1, Number(startLine)) - 1 : 0;
    const b = endLine ? Math.min(lines.length, Number(endLine)) : lines.length;
    return { ok: true, content: lines.slice(a, b).join('\n'), totalLines: lines.length, source: 'workspace' };
  }
  if (daytonaConfig?.apiKey && workspaceState.daytonaSandboxId) {
    const vmRes = await readDaytonaFile({
      sandboxId: workspaceState.daytonaSandboxId,
      filePath: p,
      startLine,
      endLine,
      skipEnsure: canSkipDaytonaEnsure(workspaceState),
      toolboxBaseUrl: workspaceState.toolboxBaseUrl,
      apiKey: daytonaConfig.apiKey,
      apiUrl: daytonaConfig.apiUrl,
      signal,
    }).catch((e) => ({ ok: false, error: e instanceof Error ? e.message : String(e) }));
    if (vmRes?.ok && typeof vmRes.content === 'string') {
      recordDaytonaVerified(workspaceState, vmRes);
      return { ok: true, content: vmRes.content, totalLines: vmRes.totalLines, source: 'daytona-vm' };
    }
    resetDaytonaVerified(workspaceState);
    if (!existing && vmRes?.error && !githubProject?.owner) {
      return { ok: false, error: vmRes.error };
    }
  }
  if (githubProject?.owner && githubProject?.repo) {
    const ghRes = await executeGitHubTool({
      name: 'github_read_file',
      args: { path: p, ...(startLine ? { startLine } : {}), ...(endLine ? { endLine } : {}) },
      githubProject,
      githubToken,
      signal,
    }).catch(() => null);
    if (ghRes?.ok && typeof ghRes.response?.content === 'string') {
      return { ok: true, content: ghRes.response.content, totalLines: ghRes.response.totalLines, source: 'github' };
    }
  }
  if (existing) {
    return { ok: true, content: existing.content, truncated: true, source: 'workspace-partial' };
  }
  return { ok: false, error: 'File tidak ditemukan di workspace maupun Daytona VM: ' + p };
}

async function executeWorkspaceTool({ name, args, workspaceState, daytonaConfig = null, githubProject = null, githubToken = '', signal, sendEvent }) {
  const files = workspaceState.files;
  try {
    if (name === 'emergent_ask_clarification') {
      const rawQuestions = Array.isArray(args?.questions) ? args.questions : [];
      const questions = rawQuestions.slice(0, 5).map((q, qi) => {
        const qType = q?.type === 'multiple' || q?.type === 'input' ? q.type : 'single';
        const opts = Array.isArray(q?.options)
          ? q.options.slice(0, 8).map((o, oi) => ({
              id: String(o?.id || `opt-${qi + 1}-${oi + 1}`),
              label: String(o?.label || 'Opsi'),
              ...(o?.description ? { description: String(o.description) } : {}),
              ...(o?.recommended ? { recommended: true } : {}),
            }))
          : [];
        return {
          id: String(q?.id || `q-${qi + 1}`),
          question: String(q?.question || 'Preferensi Anda?'),
          type: qType,
          ...(q?.placeholder ? { placeholder: String(q.placeholder) } : {}),
          allowCustomInput: q?.allowCustomInput !== false && qType !== 'input' ? true : Boolean(q?.allowCustomInput),
          ...(opts.length > 0 ? { options: opts } : {}),
        };
      });
      const clarification = {
        id: `clarify-${Date.now()}`,
        title: String(args?.title || 'Klarifikasi & Rekomendasi Fitur'),
        ...(args?.subtitle ? { subtitle: String(args.subtitle) } : {}),
        ...(args?.recommendation ? { recommendation: String(args.recommendation) } : {}),
        questions,
      };
      workspaceState.clarificationEmitted = true;
      sendEvent('workspace_clarification', { clarification });
      return {
        ok: true,
        summary: `Menanyakan ${questions.length} poin klarifikasi & rekomendasi`,
        response: {
          ok: true,
          awaitingUserInput: true,
          instruction: 'Kartu pertanyaan & rekomendasi interaktif sudah ditampilkan ke pengguna. JANGAN panggil workspace_write_file atau emergent_set_plan di giliran ini. Berikan teks pengantar singkat yang merangkum saran terbaikmu dan ajak pengguna memilih opsi atau mengisi input pada kartu.',
        },
      };
    }
    if (name === 'emergent_set_plan') {
      const plan = {
        title: String(args?.title || 'Emergent Build Plan'),
        summary: String(args?.summary || ''),
        stack: Array.isArray(args?.stack) ? args.stack.map(String) : ['React', 'Tailwind CSS'],
        status: args?.status || 'building',
        tasks: Array.isArray(args?.tasks)
          ? args.tasks.map((t, i) => ({
              id: String(t?.id || "task-" + (i + 1)),
              title: String(t?.title || "Step " + (i + 1)),
              status: t?.status || 'pending',
              detail: t?.detail ? String(t.detail) : undefined,
            }))
          : [],
        updatedAt: Date.now(),
      };
      workspaceState.plan = plan;
      workspaceState.planTouchedThisTurn = true;
      sendEvent('workspace_plan', { plan });
      return {
        ok: true,
        summary: "Plan \"" + plan.title + "\" (" + plan.tasks.length + " task) ditetapkan",
        response: { ok: true, plan },
      };
    }

    if (name === 'emergent_update_task') {
      if (!workspaceState.plan) {
        return { ok: false, summary: 'Plan belum dibuat', response: { error: 'Panggil emergent_set_plan terlebih dahulu.' } };
      }
      const rawTaskId = String(args?.taskId || '').trim();
      const status = String(args?.status || 'completed').trim();
      const tasksList = Array.isArray(workspaceState.plan.tasks) ? workspaceState.plan.tasks : [];

      const normId = (val) => String(val || '').trim().toLowerCase().replace(/[_\s]+/g, '-');
      const targetNorm = normId(rawTaskId);

      let matchedIdx = tasksList.findIndex((t) => String(t.id) === rawTaskId);
      if (matchedIdx === -1 && targetNorm) {
        matchedIdx = tasksList.findIndex((t) => normId(t.id) === targetNorm);
      }
      if (matchedIdx === -1 && targetNorm) {
        const numMatch = targetNorm.match(/^(?:task-|step-)?(\d+)$/);
        if (numMatch) {
          const oneBased = Number(numMatch[1]);
          if (oneBased >= 1 && oneBased <= tasksList.length) {
            matchedIdx = oneBased - 1;
          }
        }
      }
      if (matchedIdx === -1 && targetNorm) {
        matchedIdx = tasksList.findIndex((t) => {
          const titleNorm = normId(t.title);
          return titleNorm === targetNorm || titleNorm.includes(targetNorm) || targetNorm.includes(titleNorm);
        });
      }

      if (matchedIdx === -1) {
        return {
          ok: false,
          summary: `Task "${rawTaskId}" tidak ditemukan`,
          response: {
            error: `Task ID "${rawTaskId}" tidak ditemukan di plan aktif.`,
            availableTasks: tasksList.map((t) => ({ id: t.id, title: t.title, status: t.status })),
          },
        };
      }

      const matchedTask = tasksList[matchedIdx];
      const tasks = tasksList.map((t, idx) => {
        if (idx === matchedIdx) {
          return { ...t, status, ...(args?.detail ? { detail: String(args.detail) } : {}) };
        }
        // Jika maju ke task baru (in_progress) pada indeks lebih tinggi, selesaikan task sebelumnya yang masih in_progress
        if (status === 'in_progress' && idx < matchedIdx && t.status === 'in_progress') {
          return { ...t, status: 'completed' };
        }
        return t;
      });

      const allDone = tasks.length > 0 && tasks.every((t) => t.status === 'completed');
      const hasFailed = tasks.some((t) => t.status === 'failed');
      workspaceState.plan = {
        ...workspaceState.plan,
        tasks,
        status:
          args?.planStatus ||
          (hasFailed
            ? 'error'
            : allDone
              ? 'verifying'
              : status === 'in_progress' && workspaceState.plan.status === 'planning'
                ? 'building'
                : workspaceState.plan.status),
        updatedAt: Date.now(),
      };
      workspaceState.planTouchedThisTurn = true;
      sendEvent('workspace_plan', { plan: workspaceState.plan });
      return {
        ok: true,
        summary: `Task ${matchedTask.id} -> ${status}`,
        response: { ok: true, taskId: matchedTask.id, status, completedCount: tasks.filter((t) => t.status === 'completed').length, totalTasks: tasks.length },
      };
    }

    if (name === 'workspace_list_files') {
      const filterDir = normWsPath(args?.dir || args?.directory || '');
      const filterQuery = String(args?.query || '').toLowerCase();
      let treePaths = Array.isArray(workspaceState.vmFileTree) ? [...workspaceState.vmFileTree] : [];
      if (treePaths.length === 0 && daytonaConfig?.apiKey && workspaceState.daytonaSandboxId) {
        const listed = await listDaytonaTree({
          sandboxId: workspaceState.daytonaSandboxId,
          skipEnsure: canSkipDaytonaEnsure(workspaceState),
          toolboxBaseUrl: workspaceState.toolboxBaseUrl,
          apiKey: daytonaConfig.apiKey,
          apiUrl: daytonaConfig.apiUrl,
          signal,
        }).catch(() => null);
        if (listed?.ok && Array.isArray(listed.paths)) {
          recordDaytonaVerified(workspaceState, listed);
          treePaths = listed.paths;
          workspaceState.vmFileTree = treePaths;
        } else {
          resetDaytonaVerified(workspaceState);
        }
      }
      const includeGhTree =
        Boolean(workspaceState.vmBacked) ||
        (Object.keys(files).length === 0 && Boolean(githubProject?.owner));
      const ghTree =
        includeGhTree && Array.isArray(githubProject?.treePaths)
          ? githubProject.treePaths
          : [];
      const deletedSet = workspaceState.deletedPaths instanceof Set ? workspaceState.deletedPaths : new Set();
      const mergedSet = new Set([...treePaths, ...ghTree, ...Object.keys(files)]);
      for (const dp of deletedSet) mergedSet.delete(dp);
      let all = Array.from(mergedSet).sort();
      if (filterDir) all = all.filter((p) => p.startsWith(filterDir + '/') || p === filterDir);
      if (filterQuery) all = all.filter((p) => p.toLowerCase().includes(filterQuery));
      const previewList = all.slice(0, 400).map((p) => ({
        path: p,
        loadedInEditor: Boolean(files[p]),
        ...(files[p] ? { language: files[p].language, bytes: files[p].content.length } : {}),
      }));
      return {
        ok: true,
        summary: all.length + ' file terindeks (' + Object.keys(files).length + ' di editor)',
        response: {
          totalFiles: all.length,
          truncated: all.length > 400,
          files: previewList,
        },
      };
    }

    if (name === 'workspace_file_outline') {
      const p = normWsPath(args?.path);
      if (!p) return { ok: false, summary: 'Path kosong', response: { error: 'Path wajib diisi' } };
      const fetched = await fetchFullWorkspaceFileContent(p, {
        files,
        workspaceState,
        daytonaConfig,
        githubProject,
        githubToken,
        startLine: 1,
        endLine: 12000,
        signal,
      });
      if (!fetched.ok || typeof fetched.content !== 'string') {
        return {
          ok: false,
          summary: 'Gagal membuat outline ' + p,
          response: { error: fetched.error || 'File tidak ditemukan: ' + p },
        };
      }
      const rawLines = fetched.content.split('\n');
      const filterQ = String(args?.query || '').trim().toLowerCase();
      const symbols = [];
      const symbolPatterns = [
        /^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Za-z0-9_$]+)/,
        /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?(?:\(|useCallback|useMemo|React\.memo|forwardRef|memo)/,
        /^\s*(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z0-9_$]+)/,
        /^\s*(?:export\s+)?(?:interface|type|enum)\s+([A-Za-z0-9_$]+)/,
        /^\s*(?:private|public|protected|internal|override|suspend)?\s*(?:fun|class|interface|object|data\s+class|sealed\s+class)\s+([A-Za-z0-9_$]+)/,
        /^\s*(?:async\s+)?def\s+([A-Za-z0-9_]+)/,
        /^\s*(#{1,3})\s+(.{2,80})/,
      ];
      for (let i = 0; i < rawLines.length; i++) {
        const lineText = rawLines[i];
        const lineNo = i + 1;
        for (const pat of symbolPatterns) {
          const m = lineText.match(pat);
          if (m) {
            const symName = (m[2] || m[1] || '').trim();
            if (!filterQ || symName.toLowerCase().includes(filterQ) || lineText.toLowerCase().includes(filterQ)) {
              symbols.push({
                line: lineNo,
                symbol: symName,
                signature: lineText.trim().slice(0, 120),
              });
            }
            break;
          }
        }
        if (symbols.length >= 260) break;
      }
      return {
        ok: true,
        summary: `Outline ${p}: ${symbols.length} simbol (${fetched.totalLines || rawLines.length} baris)`,
        response: {
          path: p,
          totalLines: fetched.totalLines || rawLines.length,
          symbolCount: symbols.length,
          truncated: symbols.length >= 260,
          symbols,
          hint: 'Gunakan workspace_read_file dengan startLine/endLine berdasarkan nomor baris simbol di atas.',
        },
      };
    }

    if (name === 'workspace_read_files') {
      const reqList = Array.isArray(args?.files) ? args.files.slice(0, 6) : [];
      if (reqList.length === 0) {
        return { ok: false, summary: 'Daftar files kosong', response: { error: 'files array (1-6 item) wajib diisi' } };
      }
      const results = await Promise.all(
        reqList.map(async (item) => {
          const p = normWsPath(item?.path);
          if (!p) return { path: '', ok: false, error: 'Path kosong' };
          const fetched = await fetchFullWorkspaceFileContent(p, {
            files,
            workspaceState,
            daytonaConfig,
            githubProject,
            githubToken,
            startLine: item?.startLine,
            endLine: item?.endLine,
            signal,
          });
          if (!fetched.ok || typeof fetched.content !== 'string') {
            return { path: p, ok: false, error: fetched.error || 'Tidak ditemukan' };
          }
          if (
            (fetched.source === 'daytona-vm' || fetched.source === 'github') &&
            !item?.startLine &&
            !item?.endLine
          ) {
            const lang = detectWsLang(p);
            files[p] = { path: p, content: fetched.content, language: lang, updatedAt: Date.now() };
            sendEvent('workspace_file', { action: 'write', path: p, content: fetched.content, language: lang });
          }
          return {
            path: p,
            ok: true,
            source: fetched.source || 'workspace',
            ...(typeof fetched.totalLines === 'number' ? { totalLines: fetched.totalLines } : {}),
            ...(fetched.truncated ? { truncated: true } : {}),
            content: fetched.content,
          };
        })
      );
      let totalChars = 0;
      const MAX_BATCH_CHARS = 45000;
      const cappedResults = results.map((r) => {
        if (!r.ok || typeof r.content !== 'string') return r;
        const remaining = MAX_BATCH_CHARS - totalChars;
        if (remaining <= 0) {
          return {
            ...r,
            content: '// [Dipotong karena total batch melebihi 45.000 karakter — baca file ini terpisah dengan startLine/endLine]',
            truncated: true,
          };
        }
        if (r.content.length > remaining) {
          totalChars += remaining;
          return {
            ...r,
            content: r.content.slice(0, remaining) + '\n// ...[dipotong untuk batas batch]',
            truncated: true,
          };
        }
        totalChars += r.content.length;
        return r;
      });
      const okCount = cappedResults.filter((r) => r.ok).length;
      return {
        ok: okCount > 0,
        summary: `Batch baca ${okCount}/${reqList.length} file`,
        response: {
          count: cappedResults.length,
          okCount,
          files: cappedResults,
        },
      };
    }

    if (name === 'workspace_file_outline') {
      const p = normWsPath(a.path || '');
      const q = String(a.query || '').trim();
      return (p || 'workspace') + (q ? ` (${q})` : '');
    }
    if (name === 'workspace_read_files') {
      const list = Array.isArray(a.files) ? a.files.slice(0, 6) : [];
      return list.map((f) => normWsPath(f?.path || '')).filter(Boolean).join(', ') || 'batch';
    }
    if (name === 'workspace_read_file') {
      const p = normWsPath(args?.path);
      if (!p) return { ok: false, summary: 'Path kosong', response: { error: 'Path wajib diisi' } };
      const fetched = await fetchFullWorkspaceFileContent(p, {
        files,
        workspaceState,
        daytonaConfig,
        githubProject,
        githubToken,
        startLine: args?.startLine,
        endLine: args?.endLine,
        signal,
      });
      if (!fetched.ok || typeof fetched.content !== 'string') {
        return {
          ok: false,
          summary: 'Gagal membaca ' + p,
          response: { error: fetched.error || 'File tidak ditemukan: ' + p },
        };
      }
      if (
        (fetched.source === 'daytona-vm' || fetched.source === 'github') &&
        !args?.startLine &&
        !args?.endLine
      ) {
        const lang = detectWsLang(p);
        files[p] = { path: p, content: fetched.content, language: lang, updatedAt: Date.now() };
        sendEvent('workspace_file', { action: 'write', path: p, content: fetched.content, language: lang });
      }
      return {
        ok: true,
        summary: 'Membaca ' + p + ' (' + (fetched.source || 'workspace') + ')',
        response: {
          path: p,
          content: fetched.content,
          ...(typeof fetched.totalLines === 'number' ? { totalLines: fetched.totalLines } : {}),
          ...(fetched.truncated ? { truncated: true } : {}),
          source: fetched.source || 'workspace',
        },
      };
    }

    if (name === 'workspace_search') {
      const pattern = String(args?.pattern || '').trim();
      if (!pattern) return { ok: false, summary: 'Pattern kosong', response: { error: 'pattern wajib diisi' } };
      const cleanDir = normWsPath(args?.dir || args?.directory || '');
      const offsetVal = Math.max(0, Number(args?.offset) || 0);
      if (daytonaConfig?.apiKey && workspaceState.daytonaSandboxId) {
        const sRes = await searchDaytonaFiles({
          sandboxId: workspaceState.daytonaSandboxId,
          pattern,
          dir: cleanDir,
          isRegex: Boolean(args?.isRegex),
          offset: offsetVal,
          skipEnsure: canSkipDaytonaEnsure(workspaceState),
          toolboxBaseUrl: workspaceState.toolboxBaseUrl,
          apiKey: daytonaConfig.apiKey,
          apiUrl: daytonaConfig.apiUrl,
          signal,
        });
        if (!sRes.ok) {
          resetDaytonaVerified(workspaceState);
          return {
            ok: false,
            summary: `Pencarian "${pattern}" gagal`,
            response: sRes,
          };
        }
        recordDaytonaVerified(workspaceState, sRes);
        return {
          ok: true,
          summary: `Pencarian "${pattern}": ${sRes.matchCount || 0}/${sRes.totalMatches ?? sRes.matchCount ?? 0} hasil dari ${sRes.filesScanned || 0} file${sRes.truncated ? ' (truncated)' : ''}`,
          response: sRes,
        };
      }
      let re = null;
      if (args?.isRegex) {
        try {
          re = new RegExp(pattern, 'i');
        } catch (regexErr) {
          return {
            ok: false,
            summary: 'Regex tidak valid',
            response: { ok: false, error: `Regex tidak valid: ${regexErr instanceof Error ? regexErr.message : String(regexErr)}` },
          };
        }
      }
      const q = pattern.toLowerCase();
      const matches = [];
      const fileCounts = Object.create(null);
      let filesScanned = 0;
      let totalMatches = 0;
      const limit = 80;
      for (const [fp, fileObj] of Object.entries(files)) {
        if (cleanDir && !fp.startsWith(cleanDir + '/') && fp !== cleanDir) continue;
        filesScanned++;
        const lines = String(fileObj.content || '').split('\n');
        for (let i = 0; i < lines.length; i++) {
          if (re ? re.test(lines[i]) : lines[i].toLowerCase().includes(q)) {
            fileCounts[fp] = (fileCounts[fp] || 0) + 1;
            if (totalMatches >= offsetVal && matches.length < limit) {
              matches.push({ path: fp, line: i + 1, text: lines[i].trim().slice(0, 220) });
            }
            totalMatches++;
          }
        }
      }
      const topFiles = Object.entries(fileCounts)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 25)
        .map(([p, count]) => ({ path: p, count }));
      const truncated = totalMatches > offsetVal + matches.length;
      return {
        ok: true,
        summary: `Pencarian "${pattern}": ${matches.length}/${totalMatches} hasil${truncated ? ' (truncated)' : ''}`,
        response: {
          ok: true,
          filesScanned,
          matchCount: matches.length,
          totalMatches,
          filesWithMatches: Object.keys(fileCounts).length,
          offset: offsetVal,
          truncated,
          ...(truncated ? { nextOffset: offsetVal + matches.length } : {}),
          topFiles,
          matches,
        },
      };
    }

    if (name === 'workspace_write_file') {
      const p = normWsPath(args?.path);
      const content = String(args?.content ?? '');
      if (!p) return { ok: false, summary: 'Path kosong', response: { error: 'Path wajib diisi' } };
      const language = detectWsLang(p);
      files[p] = { path: p, content, language, updatedAt: Date.now() };
      if (workspaceState.deletedPaths instanceof Set) {
        workspaceState.deletedPaths.delete(p);
      } else if (Array.isArray(workspaceState.deletedPaths)) {
        workspaceState.deletedPaths = workspaceState.deletedPaths.filter((d) => d !== p);
      }
      if (Array.isArray(workspaceState.vmFileTree) && !workspaceState.vmFileTree.includes(p)) {
        workspaceState.vmFileTree = [...workspaceState.vmFileTree, p].sort();
      }
      sendEvent('workspace_file', { action: 'write', path: p, content, language });
      let syncedToVm = false;
      if (daytonaConfig?.apiKey && workspaceState.daytonaSandboxId && !workspaceState.vmSyncUnavailable) {
        const wr = await writeDaytonaFile({
          sandboxId: workspaceState.daytonaSandboxId,
          filePath: p,
          content,
          projectId: workspaceState.projectId || '',
          skipEnsure: canSkipDaytonaEnsure(workspaceState),
          toolboxBaseUrl: workspaceState.toolboxBaseUrl,
          apiKey: daytonaConfig.apiKey,
          apiUrl: daytonaConfig.apiUrl,
          signal,
        }).catch(() => null);
        syncedToVm = Boolean(wr?.ok);
        if (syncedToVm) recordDaytonaVerified(workspaceState, wr);
        else {
          resetDaytonaVerified(workspaceState);
          workspaceState.vmSyncUnavailable = true;
        }
      }
      if (workspaceState.dirtyPaths instanceof Set) {
        if (syncedToVm) workspaceState.dirtyPaths.delete(p);
        else workspaceState.dirtyPaths.add(p);
      }
      return {
        ok: true,
        summary: "Menulis " + p + " (" + content.split("\n").length + " baris)" + (syncedToVm ? " [VM synced]" : ""),
        response: { ok: true, path: p, bytes: content.length, syncedToVm },
      };
    }

    if (name === 'workspace_patch_file') {
      const p = normWsPath(args?.path);
      if (!p) return { ok: false, summary: 'Path kosong', response: { error: 'Path wajib diisi' } };

      if (args?.replace === undefined || args?.replace === null) {
        return {
          ok: false,
          summary: 'Parameter replace wajib diisi',
          response: { error: 'Parameter replace wajib diisi (boleh "" untuk menghapus blok).' },
        };
      }

      const fetched = await fetchFullWorkspaceFileContent(p, {
        files,
        workspaceState,
        daytonaConfig,
        githubProject,
        githubToken,
        signal,
      });
      if (!fetched.ok || typeof fetched.content !== 'string') {
        return {
          ok: false,
          summary: 'Patch gagal: ' + p,
          response: { error: fetched.error || 'File tidak ditemukan.' },
        };
      }
      if (fetched.truncated) {
        return {
          ok: false,
          summary: 'Patch ditolak (konten terpotong): ' + p,
          response: {
            error:
              'Isi file pada snapshot terpotong karena payload besar dan VM/GitHub tidak aktif. Gunakan workspace_write_file untuk menulis ulang utuh atau aktifkan Daytona.',
          },
        };
      }

      const hasCrlf = fetched.content.includes('\r\n');
      const currentContent = fetched.content.replace(/\r\n/g, '\n');
      const lines = currentContent.split('\n');
      const totalLines = lines.length;

      const hasStart = args?.startLine !== undefined && args?.startLine !== null;
      const hasEnd = args?.endLine !== undefined && args?.endLine !== null;
      const search = typeof args?.search === 'string' ? args.search.replace(/\r\n/g, '\n') : '';
      const replace = String(args.replace).replace(/\r\n/g, '\n');

      let nextContent = '';
      let patchMode = 'search_replace';
      let appliedRange = null;

      const findLineNumbersOfOccurrences = (haystack, needle) => {
        const hitLines = [];
        let fromIdx = 0;
        while (fromIdx < haystack.length && hitLines.length < 10) {
          const found = haystack.indexOf(needle, fromIdx);
          if (found === -1) break;
          const lineNo = haystack.slice(0, found).split('\n').length;
          hitLines.push(lineNo);
          fromIdx = found + Math.max(1, needle.length);
        }
        return hitLines;
      };

      if (hasStart || hasEnd) {
        const startLine = Number(args?.startLine);
        const endLine = Number(args?.endLine ?? args?.startLine);
        if (
          !Number.isInteger(startLine) ||
          !Number.isInteger(endLine) ||
          startLine < 1 ||
          endLine < startLine ||
          endLine > totalLines
        ) {
          return {
            ok: false,
            summary: `Rentang baris tidak valid di ${p}`,
            response: {
              error: `startLine (${args?.startLine}) - endLine (${args?.endLine}) di luar batas file (1..${totalLines}). Panggil workspace_file_outline atau workspace_read_file terlebih dahulu.`,
              totalLines,
            },
          };
        }

        const sliceStart = startLine - 1;
        const sliceEnd = endLine;
        const scopedLines = lines.slice(sliceStart, sliceEnd);
        const scopedText = scopedLines.join('\n');

        if (search) {
          const occurrences = findLineNumbersOfOccurrences(scopedText, search);
          if (occurrences.length === 0) {
            return {
              ok: false,
              summary: `Search tidak cocok di ${p}:${startLine}-${endLine}`,
              response: {
                error: `Blok search tidak ditemukan di rentang baris ${startLine}–${endLine}. Baca rentang tersebut dengan workspace_read_file atau gunakan direct line-range (tanpa search).`,
              },
            };
          }
          if (occurrences.length > 1) {
            const absLines = occurrences.map((rel) => startLine + rel - 1);
            return {
              ok: false,
              summary: `Search ambigu di ${p}:${startLine}-${endLine}`,
              response: {
                error: `Teks search muncul ${occurrences.length} kali dalam rentang ${startLine}–${endLine} (sekitar baris ${absLines.join(', ')}). Persempit startLine/endLine.`,
              },
            };
          }
          patchMode = 'scoped_search_replace';
          const updatedScope = scopedText.replace(search, () => replace);
          const nextLines = [
            ...lines.slice(0, sliceStart),
            ...updatedScope.split('\n'),
            ...lines.slice(sliceEnd),
          ];
          nextContent = nextLines.join('\n');
        } else {
          patchMode = 'line_range_replace';
          const replacementLines = replace === '' ? [] : replace.split('\n');
          const nextLines = [
            ...lines.slice(0, sliceStart),
            ...replacementLines,
            ...lines.slice(sliceEnd),
          ];
          nextContent = nextLines.join('\n');
        }
        appliedRange = `${startLine}-${endLine}`;
      } else {
        if (!search) {
          return {
            ok: false,
            summary: `Parameter patch kurang lengkap di ${p}`,
            response: {
              error: 'Berikan (search + replace) atau (startLine + endLine + replace).',
            },
          };
        }
        const occurrences = findLineNumbersOfOccurrences(currentContent, search);
        if (occurrences.length === 0) {
          return {
            ok: false,
            summary: 'Search tidak cocok di ' + p,
            response: {
              error:
                'Blok search tidak ditemukan. Gunakan workspace_file_outline + workspace_read_file, atau gunakan parameter startLine/endLine.',
            },
          };
        }
        if (occurrences.length > 1) {
          return {
            ok: false,
            summary: `Search ambigu (${occurrences.length} lokasi) di ${p}`,
            response: {
              error: `Blok search ditemukan di ${occurrences.length} baris berbeda (${occurrences.join(', ')}). Sertakan startLine & endLine agar patch tepat sasaran.`,
              matchedLines: occurrences,
            },
          };
        }
        nextContent = currentContent.replace(search, () => replace);
      }

      if (hasCrlf) {
        nextContent = nextContent.replace(/\n/g, '\r\n');
      }

      const newTotalLines = nextContent.replace(/\r\n/g, '\n').split('\n').length;
      const lineDelta = newTotalLines - totalLines;
      const language = files[p]?.language || detectWsLang(p);
      files[p] = { path: p, content: nextContent, language, updatedAt: Date.now() };
      if (workspaceState.deletedPaths instanceof Set) {
        workspaceState.deletedPaths.delete(p);
      } else if (Array.isArray(workspaceState.deletedPaths)) {
        workspaceState.deletedPaths = workspaceState.deletedPaths.filter((d) => d !== p);
      }
      if (Array.isArray(workspaceState.vmFileTree) && !workspaceState.vmFileTree.includes(p)) {
        workspaceState.vmFileTree = [...workspaceState.vmFileTree, p].sort();
      }
      sendEvent('workspace_file', { action: 'write', path: p, content: nextContent, language });
      let syncedToVm = false;
      if (daytonaConfig?.apiKey && workspaceState.daytonaSandboxId && !workspaceState.vmSyncUnavailable) {
        const wr = await writeDaytonaFile({
          sandboxId: workspaceState.daytonaSandboxId,
          filePath: p,
          content: nextContent,
          projectId: workspaceState.projectId || '',
          skipEnsure: canSkipDaytonaEnsure(workspaceState),
          toolboxBaseUrl: workspaceState.toolboxBaseUrl,
          apiKey: daytonaConfig.apiKey,
          apiUrl: daytonaConfig.apiUrl,
          signal,
        }).catch(() => null);
        syncedToVm = Boolean(wr?.ok);
        if (syncedToVm) recordDaytonaVerified(workspaceState, wr);
        else {
          resetDaytonaVerified(workspaceState);
          workspaceState.vmSyncUnavailable = true;
        }
      }
      if (workspaceState.dirtyPaths instanceof Set) {
        if (syncedToVm) workspaceState.dirtyPaths.delete(p);
        else workspaceState.dirtyPaths.add(p);
      }
      return {
        ok: true,
        summary:
          `Patch ${p}` +
          (appliedRange ? `:${appliedRange}` : '') +
          ` (${lineDelta >= 0 ? '+' + lineDelta : lineDelta} baris)` +
          (syncedToVm ? ' [VM synced]' : ''),
        response: {
          ok: true,
          path: p,
          mode: patchMode,
          ...(appliedRange ? { range: appliedRange } : {}),
          previousLines: totalLines,
          newTotalLines,
          lineDelta,
          syncedToVm,
        },
      };
    }

    if (name === 'workspace_delete_file') {
      const p = normWsPath(args?.path);
      const inTree =
        (Array.isArray(workspaceState.vmFileTree) && workspaceState.vmFileTree.includes(p)) ||
        (Array.isArray(githubProject?.treePaths) && githubProject.treePaths.includes(p));
      if (!files[p] && !inTree) {
        return { ok: false, summary: "File tidak ada: " + p, response: { error: "Not found" } };
      }
      delete files[p];
      if (workspaceState.deletedPaths instanceof Set) {
        workspaceState.deletedPaths.add(p);
      } else if (Array.isArray(workspaceState.deletedPaths)) {
        if (!workspaceState.deletedPaths.includes(p)) workspaceState.deletedPaths.push(p);
      }
      if (workspaceState.dirtyPaths instanceof Set) {
        workspaceState.dirtyPaths.delete(p);
      }
      if (Array.isArray(workspaceState.vmFileTree)) {
        workspaceState.vmFileTree = workspaceState.vmFileTree.filter((item) => item !== p);
      }
      sendEvent('workspace_file', { action: 'delete', path: p });
      let deletedFromVm = false;
      if (daytonaConfig?.apiKey && workspaceState.daytonaSandboxId && !workspaceState.vmSyncUnavailable) {
        const dr = await deleteDaytonaFile({
          sandboxId: workspaceState.daytonaSandboxId,
          filePath: p,
          projectId: workspaceState.projectId || '',
          skipEnsure: canSkipDaytonaEnsure(workspaceState),
          toolboxBaseUrl: workspaceState.toolboxBaseUrl,
          apiKey: daytonaConfig.apiKey,
          apiUrl: daytonaConfig.apiUrl,
          signal,
        }).catch(() => null);
        deletedFromVm = Boolean(dr?.ok);
        if (deletedFromVm) recordDaytonaVerified(workspaceState, dr);
        else {
          resetDaytonaVerified(workspaceState);
          workspaceState.vmSyncUnavailable = true;
        }
      }
      return {
        ok: true,
        summary: "Menghapus " + p + (deletedFromVm ? " [VM synced]" : ""),
        response: { ok: true, path: p, deletedFromVm },
      };
    }

    if (name === 'workspace_verify_project') {
      const keys = Object.keys(files);
      const issues = [];
      const warnings = [];
      const deletedSet = workspaceState.deletedPaths instanceof Set ? workspaceState.deletedPaths : new Set();
      const knownPathSet = new Set([
        ...keys,
        ...(Array.isArray(workspaceState.vmFileTree) ? workspaceState.vmFileTree : []),
        ...(workspaceState.vmBacked && Array.isArray(githubProject?.treePaths) ? githubProject.treePaths : []),
      ]);
      for (const dp of deletedSet) knownPathSet.delete(dp);

      if (knownPathSet.size === 0) issues.push('Workspace kosong. Buat src/App.tsx atau index.html.');
      const hasEntry =
        knownPathSet.has('src/App.tsx') ||
        knownPathSet.has('src/App.jsx') ||
        knownPathSet.has('App.tsx') ||
        knownPathSet.has('App.jsx') ||
        knownPathSet.has('src/main.tsx') ||
        knownPathSet.has('app/page.tsx') ||
        knownPathSet.has('src/app/page.tsx') ||
        knownPathSet.has('index.html');
      if (knownPathSet.size > 0 && !hasEntry && !knownPathSet.has('package.json')) {
        issues.push('Entry file tidak ditemukan (butuh src/App.tsx, App.tsx, atau index.html).');
      }

      const browserSupportedPkgs = new Set([
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'clsx',
        'tailwind-merge',
      ]);
      const nodeBuiltins = new Set([
        'assert', 'async_hooks', 'buffer', 'child_process', 'cluster', 'console', 'constants',
        'crypto', 'dgram', 'diagnostics_channel', 'dns', 'domain', 'events', 'fs', 'fs/promises',
        'http', 'http2', 'https', 'inspector', 'module', 'net', 'os', 'path', 'perf_hooks',
        'process', 'punycode', 'querystring', 'readline', 'repl', 'stream', 'string_decoder',
        'timers', 'tls', 'tty', 'url', 'util', 'v8', 'vm', 'wasi', 'worker_threads', 'zlib',
      ]);
      const nonClientFileRegex = /(?:^|\/)(?:vite|tailwind|postcss|next|jest|vitest|eslint)\.config\.(?:js|ts|mjs|cjs)$|^(?:api|server|scripts|companion)\//i;

      let declaredPkgDeps = null;
      if (files['package.json'] && !isTruncatedWorkspaceFile(files['package.json'])) {
        try {
          const pkgJson = JSON.parse(files['package.json'].content);
          declaredPkgDeps = new Set([
            ...Object.keys(pkgJson.dependencies || {}),
            ...Object.keys(pkgJson.devDependencies || {}),
          ]);
        } catch {
          issues.push('package.json tidak valid (JSON syntax error).');
        }
      }

      for (const p of keys) {
        if (isTruncatedWorkspaceFile(files[p])) continue;
        const text = files[p].content;
        if (/\/\/\s*(TODO|FIXME)\b|\/\/\s*\.\.\.\s*(existing|rest|more)/i.test(text)) {
          issues.push(p + ': masih mengandung komentar placeholder (TODO/FIXME/...existing).');
        }
        if (/\.(tsx|ts|jsx|js|mjs)$/.test(p)) {
          const codeNoLineComments = text.replace(/^\s*\/\/.*$/gm, '');
          const relImportRegex = /(?:import|from)\s+['"]((?:\.|@\/)[^'"]+)['"]/g;
          let m;
          while ((m = relImportRegex.exec(codeNoLineComments)) !== null) {
            const req = m[1];
            if (/\.(css|scss|less|svg|png|jpe?g|webp|gif|json|wasm)$/i.test(req)) continue;
            const rawBase = req.startsWith('@/') ? 'src/' + req.slice(2) : normWsPath(p.split('/').slice(0, -1).concat(req).join('/'));
            const parts = [];
            for (const seg of rawBase.split('/')) {
              if (!seg || seg === '.') continue;
              if (seg === '..') parts.pop();
              else parts.push(seg);
            }
            const resolvedBase = parts.join('/');
            const exists = [
              resolvedBase, resolvedBase + '.tsx', resolvedBase + '.ts', resolvedBase + '.jsx', resolvedBase + '.js', resolvedBase + '.mjs',
              resolvedBase + '/index.tsx', resolvedBase + '/index.ts', resolvedBase + '/index.jsx', resolvedBase + '/index.js'
            ].some((c) => knownPathSet.has(c));
            if (!exists) issues.push(p + ': import "' + req + '" tidak ditemukan di workspace.');
          }

          if (nonClientFileRegex.test(p)) continue;

          const extImportRegex = /(?:import\s+(?:type\s+)?[^'"]*?from|import)\s+['"]([^.'"][^'"]*)['"]/g;
          let em;
          while ((em = extImportRegex.exec(codeNoLineComments)) !== null) {
            const modName = em[1];
            if (modName.startsWith('node:') || modName.startsWith('@/') || nodeBuiltins.has(modName)) continue;
            const basePkg = modName.startsWith('@')
              ? modName.split('/').slice(0, 2).join('/')
              : modName.split('/')[0];

            if (!browserSupportedPkgs.has(modName) && !browserSupportedPkgs.has(basePkg)) {
              if (!declaredPkgDeps) {
                issues.push(
                  p +
                    ': import "' +
                    modName +
                    '" tidak didukung oleh Browser Live Preview (hanya react, react-dom, lucide-react, clsx, tailwind-merge) dan belum ada package.json untuk Daytona.'
                );
              } else if (!declaredPkgDeps.has(basePkg)) {
                issues.push(p + ': package "' + basePkg + '" diimport tapi belum terdaftar di package.json.');
              } else {
                warnings.push(p + ': memakai package "' + basePkg + '" (butuh Daytona Sandbox agar berjalan).');
              }
            }
          }
        }
      }
      if (workspaceState.plan) {
        const rawTasks = Array.isArray(workspaceState.plan.tasks) ? workspaceState.plan.tasks : [];
        const hasPending = rawTasks.some((t) => t.status === 'pending');
        const nextTasks = rawTasks.map((t) => {
          if (issues.length === 0 && t.status === 'in_progress' && !hasPending) {
            return { ...t, status: 'completed' };
          }
          return t;
        });
        const hadFailed = nextTasks.some((t) => t.status === 'failed');
        const allCompleted = nextTasks.length > 0 && nextTasks.every((t) => t.status === 'completed');
        workspaceState.plan = {
          ...workspaceState.plan,
          tasks: nextTasks,
          status:
            issues.length > 0
              ? 'error'
              : hadFailed
                ? 'error'
                : allCompleted
                  ? 'ready'
                  : workspaceState.plan.status === 'planning'
                    ? 'building'
                    : workspaceState.plan.status,
          updatedAt: Date.now(),
        };
        workspaceState.planTouchedThisTurn = true;
        sendEvent('workspace_plan', { plan: workspaceState.plan });
      }
      return {
        ok: issues.length === 0,
        summary: issues.length === 0 ? 'Verifikasi lulus (' + keys.length + ' file valid)' : issues.length + ' masalah ditemukan',
        response: { passed: issues.length === 0, fileCount: keys.length, issues, warnings },
      };
    }

    return { ok: false, summary: "Unknown tool: " + name, response: { error: "Unknown tool" } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, summary: msg, response: { error: msg } };
  }
}

export const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const ROTATE_IMMEDIATELY_STATUSES = new Set([401, 403, 408, 429]);
const HARD_STOP_FINISH_REASONS = new Set([
  'SAFETY',
  'RECITATION',
  'PROHIBITED_CONTENT',
  'SPII',
  'BLOCKLIST',
  'IMAGE_SAFETY',
]);

let roundRobinCursor = Math.floor(Math.random() * 1000);
const keyCooldownMap = getSharedCooldownMap();

export function getKeyPoolStatus(keys = [], targetModel = '') {
  return getKeyStatusSnapshot(keys, targetModel, keyCooldownMap);
}

export async function getKeyPoolStatusAsync(keys = [], targetModel = '') {
  await hydrateKeyCooldowns(keys, keyCooldownMap);
  return getKeyStatusSnapshot(keys, targetModel, keyCooldownMap);
}

export function parseKeyPool(...sources) {
  const pool = [];
  const seen = new Set();
  for (const src of sources) {
    if (!src || typeof src !== 'string') continue;
    for (const part of src.split(/[\r\n,;]+/)) {
      const k = part.trim();
      if (k && !seen.has(k)) {
        seen.add(k);
        pool.push(k);
      }
    }
  }
  return pool;
}

export function maskKeyLabel(key, idx) {
  const tail = key.length >= 4 ? key.slice(-4) : '****';
  return `Key #${idx + 1} (•••${tail})`;
}

export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function createLinkedTimeoutSignal(parentSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => controller.abort();
  if (parentSignal?.aborted) {
    controller.abort();
  } else {
    parentSignal?.addEventListener('abort', onParentAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', onParentAbort);
    },
  };
}

export function buildAttachmentParts(att) {
  if (!att) return [];
  if (att.kind === 'text' && typeof att.textContent === 'string') {
    return [
      {
        text: `\n\n[Attached File: ${att.name}]\n\`\`\`\n${att.textContent}\n\`\`\``, 
      },
    ];
  }
  if (att.mimeType && att.data) {
    return [
      {
        inlineData: {
          mimeType: att.mimeType,
          data: att.data,
        },
      },
    ];
  }
  if (att.name) {
    return [{ text: `[Attached ${att.kind || 'file'}: ${att.name}]` }];
  }
  return [];
}

export function buildGeminiContents(messages) {
  return messages.map((msg) => {
    const parts = [];
    if (msg.content && msg.content.trim().length > 0) {
      parts.push({ text: msg.content });
    }
    if (Array.isArray(msg.attachments)) {
      for (const att of msg.attachments) {
        parts.push(...buildAttachmentParts(att));
      }
    }
    if (parts.length === 0) {
      parts.push({ text: ' ' });
    }
    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });
}

export function buildOrderedCandidateKeys(keys, excludeKeys = new Set(), targetModel = '') {
  const start = roundRobinCursor % keys.length;
  roundRobinCursor = (roundRobinCursor + 1) % keys.length;

  const rotated = [...keys.slice(start), ...keys.slice(0, start)];
  const ready = [];
  const cooling = [];
  const invalid = [];
  const excluded = [];

  for (const item of rotated) {
    const origIdx = keys.indexOf(item);
    const cd = getKeyCooldownState(item, targetModel, keyCooldownMap);
    if (excludeKeys.has(item)) {
      excluded.push({ key: item, idx: origIdx, until: cd.until });
    } else if (cd.isInvalid) {
      invalid.push({ key: item, idx: origIdx, until: cd.until });
    } else if (cd.cooling) {
      cooling.push({ key: item, idx: origIdx, until: cd.until });
    } else {
      ready.push({ key: item, idx: origIdx });
    }
  }

  cooling.sort((a, b) => a.until - b.until);
  return [...ready, ...cooling, ...invalid, ...excluded];
}

export function extractGeminiError(rawText, status) {
  let msg = `Gemini API error (${status})`;
  try {
    const parsed = JSON.parse(rawText);
    if (parsed?.error?.message) msg = parsed.error.message;
  } catch {
    if (rawText) msg = rawText;
  }
  return msg;
}

const THINKING_LEVEL_TO_API = {
  off: 'OFF',
  minimal: 'MINIMAL',
  low: 'LOW',
  medium: 'MEDIUM',
  high: 'HIGH',
};

function normalizeThinkingLevelForModel(modelId, rawLevel) {
  const id = String(modelId || '').toLowerCase().trim();
  if (/gemini-1\./.test(id) || (/gemini-2\.0/.test(id) && !/thinking/.test(id)) || /gemma|embedding|imagen|veo/.test(id)) {
    return 'off';
  }
  let level = String(rawLevel || 'medium').toLowerCase().trim();
  if (!THINKING_LEVEL_TO_API[level]) level = 'medium';
  if (/pro|ultra|hydrogen|deep/.test(id) && !/flash/.test(id)) {
    if (level === 'off' || level === 'minimal') level = 'low';
  }
  if (/gemini-2\.5/.test(id) && level === 'minimal') {
    level = 'low';
  }
  return level;
}

function extractGroundingFromCandidate(candidate) {
  if (!candidate || typeof candidate !== 'object') return null;

  const gm = candidate.groundingMetadata;
  const ucm = candidate.urlContextMetadata;

  const webSearchQueries = Array.isArray(gm?.webSearchQueries)
    ? gm.webSearchQueries.filter((q) => typeof q === 'string' && q.trim())
    : [];

  const sourcesMap = new Map();
  if (Array.isArray(gm?.groundingChunks)) {
    for (const chunk of gm.groundingChunks) {
      const web = chunk?.web;
      if (web?.uri) {
        sourcesMap.set(web.uri, {
          uri: web.uri,
          title: typeof web.title === 'string' && web.title.trim() ? web.title.trim() : undefined,
        });
      }
    }
  }

  const urlMap = new Map();
  const urlList = ucm?.urlMetadata || ucm?.url_metadata;
  if (Array.isArray(urlList)) {
    for (const item of urlList) {
      const url = item?.retrievedUrl || item?.retrieved_url;
      if (url) {
        urlMap.set(url, {
          url,
          status: item?.urlRetrievalStatus || item?.url_retrieval_status || undefined,
        });
      }
    }
  }

  if (webSearchQueries.length === 0 && sourcesMap.size === 0 && urlMap.size === 0) {
    return null;
  }

  return {
    webSearchQueries: webSearchQueries.length > 0 ? webSearchQueries : undefined,
    sources: sourcesMap.size > 0 ? Array.from(sourcesMap.values()) : undefined,
    urlContexts: urlMap.size > 0 ? Array.from(urlMap.values()) : undefined,
  };
}

function buildGeminiPayload({
  contents,
  systemInstruction,
  maxOutputTokens,
  includeThoughts,
  thinkingLevel,
  withThinkingConfig,
  withTools,
  functionDeclarations = GITHUB_TOOL_DECLARATIONS,
  withGoogleSearch = false,
  withUrlContext = false,
  toolMode = 'AUTO',
  withToolConfig = true,
}) {
  const generationConfig = {
    maxOutputTokens: Number.isFinite(Number(maxOutputTokens))
      ? Number(maxOutputTokens)
      : 8192,
  };

  const apiLevel = THINKING_LEVEL_TO_API[thinkingLevel] || null;
  if (withThinkingConfig && apiLevel && thinkingLevel !== 'off') {
    generationConfig.thinkingConfig = {
      includeThoughts: Boolean(includeThoughts),
      thinkingLevel: apiLevel,
    };
  } else if (withThinkingConfig && thinkingLevel === 'off') {
    generationConfig.thinkingConfig = {
      includeThoughts: false,
      thinkingLevel: 'OFF',
    };
  }

  const payload = {
    contents,
    generationConfig,
  };

  if (typeof systemInstruction === 'string' && systemInstruction.trim().length > 0) {
    payload.systemInstruction = {
      parts: [{ text: systemInstruction.trim() }],
    };
  }

  const tools = [];
  if (withTools && Array.isArray(functionDeclarations) && functionDeclarations.length > 0) {
    tools.push({ functionDeclarations });
  }
  if (withGoogleSearch) {
    tools.push({ googleSearch: {} });
  }
  if (withUrlContext) {
    tools.push({ urlContext: {} });
  }
  if (tools.length > 0) {
    payload.tools = tools;
    if (withTools && withToolConfig && toolMode && !withGoogleSearch && !withUrlContext) {
      payload.toolConfig = {
        functionCallingConfig: { mode: toolMode },
      };
    }
  }

  return payload;
}

async function fetchGeminiWithRotationAndRetry({
  targetModel,
  apiKeys,
  excludeKeys = new Set(),
  contents,
  systemInstruction,
  maxOutputTokens,
  includeThoughts,
  thinkingLevel = 'medium',
  withTools,
  functionDeclarations = GITHUB_TOOL_DECLARATIONS,
  withGoogleSearch = false,
  withUrlContext = false,
  toolMode = 'AUTO',
  maxRetryWallMs = 55_000,
  signal,
  onStatus,
  onInfo,
}) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    targetModel
  )}:streamGenerateContent?alt=sse`;

  let currentLevel = normalizeThinkingLevelForModel(targetModel, thinkingLevel);
  let wantsThinking = currentLevel !== 'off' || /gemini-2\.5|gemini-3|gemini-4/.test(String(targetModel).toLowerCase());
  let enableTools = Boolean(withTools);
  let enableToolConfig = true;
  let enableSearch = Boolean(withGoogleSearch);
  let enableUrl = Boolean(withUrlContext);
  await hydrateKeyCooldowns(apiKeys, keyCooldownMap);
  const allCandidates = buildOrderedCandidateKeys(apiKeys, excludeKeys, targetModel);
  const usableCandidates = allCandidates.filter((c) => {
    if (excludeKeys.has(c.key)) return false;
    const cd = getKeyCooldownState(c.key, targetModel, keyCooldownMap);
    return !cd.isInvalid;
  });
  const nonExcluded = allCandidates.filter((c) => !excludeKeys.has(c.key));
  const orderedKeys =
    usableCandidates.length > 0
      ? usableCandidates
      : nonExcluded.length > 0
        ? nonExcluded.slice(0, 3)
        : allCandidates.slice(0, 2);
  const maxAttempts =
    usableCandidates.length > 1
      ? Math.min(Math.max(usableCandidates.length, 2), 8)
      : usableCandidates.length === 1
        ? 3
        : orderedKeys.length;
  const retryDeadlineAt = Date.now() + maxRetryWallMs;
  let configDowngrades = 0;

  let keyPointer = 0;
  let lastStatus = 503;
  let lastErrorMessage = 'Semua API Key sedang sibuk atau terkena limit.';

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const current = orderedKeys[keyPointer % orderedKeys.length];
    const keyLabel = maskKeyLabel(current.key, current.idx);
    const perAttemptTimeout =
      attempt === 0
        ? 25_000
        : Math.min(25_000, Math.max(8_000, retryDeadlineAt - Date.now()));
    const reqGuard = createLinkedTimeoutSignal(signal, perAttemptTimeout);

    let upstream;
    try {
      upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': current.key,
        },
        body: JSON.stringify(
          buildGeminiPayload({
            contents,
            systemInstruction,
            maxOutputTokens,
            includeThoughts: Boolean(includeThoughts) && currentLevel !== 'off',
            thinkingLevel: currentLevel,
            withThinkingConfig: wantsThinking,
            withTools: enableTools,
            functionDeclarations,
            withGoogleSearch: enableSearch,
            withUrlContext: enableUrl,
            toolMode,
            withToolConfig: enableToolConfig,
          })
        ),
        signal: reqGuard.signal,
      });
    } catch (err) {
      reqGuard.cleanup();
      if (signal?.aborted) throw err;

      const isTimeout = reqGuard.didTimeout();
      lastStatus = isTimeout ? 504 : 502;
      lastErrorMessage = isTimeout
        ? `Koneksi ke ${targetModel} timeout (>25s) saat memakai ${keyLabel}.`
        : err instanceof Error
          ? `Koneksi jaringan terputus (${err.message})`
          : 'Gagal terhubung ke Gemini API.';

      await recordKeyCooldown(current.key, 15_000, keyCooldownMap, {
        reason: isTimeout ? 'timeout' : 'network',
        statusCode: lastStatus,
        model: targetModel,
        message: lastErrorMessage,
        scope: 'global',
      });

      if (attempt + 1 < maxAttempts && Date.now() < retryDeadlineAt) {
        if (orderedKeys.length > 1) {
          keyPointer += 1;
          const next = orderedKeys[keyPointer % orderedKeys.length];
          onStatus(
            `${lastErrorMessage} Merotasi ke ${maskKeyLabel(next.key, next.idx)} (${attempt + 2}/${maxAttempts})...`
          );
          await sleep(Math.min(250, Math.max(50, retryDeadlineAt - Date.now())), signal);
        } else {
          const delay = Math.min(1000 * Math.pow(2, attempt), Math.max(200, retryDeadlineAt - Date.now()));
          onStatus(`${lastErrorMessage} Mencoba ulang dalam ${(delay / 1000).toFixed(1)}s...`);
          await sleep(delay, signal);
        }
        continue;
      }

      return { ok: false, status: lastStatus, message: lastErrorMessage, usedKey: current.key };
    }

    reqGuard.cleanup();

    if (upstream.ok) {
      if (attempt > 0 && orderedKeys.length > 1) {
        onInfo(`Berhasil terhubung menggunakan ${keyLabel} (pool ${orderedKeys.length} keys)`);
      }
      return {
        ok: true,
        response: upstream,
        usedModel: targetModel,
        usedKey: current.key,
        usedKeyLabel: keyLabel,
      };
    }

    const errBody = await upstream.text().catch(() => '');
      if (
        upstream.status === 429 &&
        enableSearch &&
        /quota|exceeded|billing|limit|grounding|search|resource_exhausted/i.test(errBody)
      ) {
        return {
          ok: false,
          status: 429,
          overloaded: false,
          quotaExceeded: true,
          message:
            'Fitur Google Search Grounding memerlukan API Key Google Gemini versi berbayar (Pay-as-you-go / Billing aktif). Akun Free Tier tidak memiliki kuota Search Grounding (limit 0). Matikan toggle Search di bawah untuk melanjutkan chat biasa.',
        };
      }
    lastStatus = upstream.status;
    lastErrorMessage = extractGeminiError(errBody, upstream.status);

    if (upstream.status === 400 && wantsThinking && configDowngrades < 4 && /thinking/i.test(errBody)) {
      configDowngrades += 1;
      if (currentLevel === 'off') {
        currentLevel = 'minimal';
        attempt -= 1;
        continue;
      }
      if (currentLevel === 'minimal') {
        currentLevel = 'low';
        onInfo(`Model ${targetModel} tidak mendukung Minimal/Off; menyesuaikan otomatis ke Low.`);
        attempt -= 1;
        continue;
      }
      wantsThinking = false;
      onInfo(`Model ${targetModel} tidak mendukung thinkingConfig; melanjutkan tanpa thinking.`);
      attempt -= 1;
      continue;
    }

    if (upstream.status === 400 && (enableSearch || enableUrl) && configDowngrades < 4 && /url_?context|google_?search|search|tool|built-?in|combination|multiple tools/i.test(errBody)) {
      configDowngrades += 1;
      if (enableUrl && /url_?context/i.test(errBody)) {
        enableUrl = false;
        onInfo(`Model ${targetModel} tidak mendukung urlContext; melanjutkan tanpa urlContext.`);
        attempt -= 1;
        continue;
      }
      if (enableTools && (enableSearch || enableUrl)) {
        // Beberapa model Gemini tidak mengizinkan functionDeclarations dicampur googleSearch/urlContext
        enableSearch = false;
        enableUrl = false;
        onInfo(`Model ${targetModel} tidak mengizinkan kombinasi GitHub Tools + Web Search/URL Context dalam 1 request; memprioritaskan GitHub Tools.`);
        attempt -= 1;
        continue;
      }
      if (enableUrl) {
        enableUrl = false;
        attempt -= 1;
        continue;
      }
      if (enableSearch) {
        enableSearch = false;
        onInfo(`Model ${targetModel} tidak mendukung Google Search Grounding.`);
        attempt -= 1;
        continue;
      }
    }

    if (upstream.status === 400 && enableTools && enableToolConfig && configDowngrades < 4 && /toolConfig|functionCallingConfig/i.test(errBody)) {
      configDowngrades += 1;
      enableToolConfig = false;
      attempt -= 1;
      continue;
    }

    if (upstream.status === 400 && enableTools && configDowngrades < 4 && /tool|function/i.test(errBody)) {
      configDowngrades += 1;
      enableTools = false;
      onInfo(`Model ${targetModel} tidak mendukung function calling; melanjutkan tanpa GitHub tools.`);
      attempt -= 1;
      continue;
    }

    const isBadKey =
      upstream.status === 401 ||
      upstream.status === 403 ||
      (upstream.status === 400 && /api.?key|expired|invalid|quota/i.test(lastErrorMessage));

    const canRotateToAnotherKey = orderedKeys.length > 1;
    const isRetryable = RETRYABLE_STATUSES.has(upstream.status) || (isBadKey && canRotateToAnotherKey);

    if (isRetryable && attempt + 1 < maxAttempts && Date.now() < retryDeadlineAt) {
      const retryAfterSecRaw = Number(upstream.headers.get('retry-after'));
      const coolMs = isBadKey
        ? 900_000
        : upstream.status === 429
          ? Number.isFinite(retryAfterSecRaw) && retryAfterSecRaw > 0 && retryAfterSecRaw <= 300
            ? retryAfterSecRaw * 1000
            : 60_000
          : 15_000;
      await recordKeyCooldown(current.key, coolMs, keyCooldownMap, {
        reason: isBadKey ? 'invalid_key' : upstream.status === 429 ? 'rate_limit' : 'overload',
        statusCode: upstream.status,
        model: targetModel,
        message: lastErrorMessage,
        scope: isBadKey ? 'global' : upstream.status === 429 ? 'model' : 'global',
      });

      if (canRotateToAnotherKey) {
        keyPointer += 1;
        const nextCandidate = orderedKeys[keyPointer % orderedKeys.length];
        const nextLabel = maskKeyLabel(nextCandidate.key, nextCandidate.idx);
        const fastRotateDelay = Math.min(
          ROTATE_IMMEDIATELY_STATUSES.has(upstream.status) || isBadKey ? 180 : 400,
          Math.max(50, retryDeadlineAt - Date.now())
        );

        onStatus(
          `${keyLabel} terkena (${upstream.status}). Merotasi ke ${nextLabel} (${attempt + 2}/${maxAttempts})...`
        );
        await sleep(fastRotateDelay, signal);
        continue;
      }

      const retryAfterSec = Number(upstream.headers.get('retry-after'));
      const rawDelay =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0 && retryAfterSec <= 15
          ? retryAfterSec * 1000
          : 1100 * Math.pow(2, attempt) + Math.round(Math.random() * 400);
      const baseDelay = Math.min(rawDelay, Math.max(150, retryDeadlineAt - Date.now()));

      onStatus(
        `Server ${targetModel} padat (${upstream.status}). Mencoba ulang (${attempt + 1}/${maxAttempts - 1}) dalam ${(baseDelay / 1000).toFixed(1)}s...`
      );
      await sleep(baseDelay, signal);
      continue;
    }

    if (isBadKey || upstream.status === 429) {
      await recordKeyCooldown(current.key, isBadKey ? 900_000 : 60_000, keyCooldownMap, {
        reason: isBadKey ? 'invalid_key' : 'rate_limit',
        statusCode: upstream.status,
        model: targetModel,
        message: lastErrorMessage,
        scope: isBadKey ? 'global' : 'model',
      });
    }

    return {
      ok: false,
      status: lastStatus,
      message: lastErrorMessage,
      usedKey: current.key,
    };
  }

  return { ok: false, status: lastStatus, message: lastErrorMessage };
}

async function readChunkWithIdleTimeout(reader, parentSignal, idleMs = 45_000) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('STREAM_IDLE_TIMEOUT'));
    }, idleMs);
  });
  const abortPromise = new Promise((_, reject) => {
    if (parentSignal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    parentSignal?.addEventListener(
      'abort',
      () => reject(new DOMException('Aborted', 'AbortError')),
      { once: true }
    );
  });

  try {
    return await Promise.race([reader.read(), timeoutPromise, abortPromise]);
  } finally {
    clearTimeout(timer);
  }
}

async function consumeGeminiStream({ upstream, signal, sendEvent }) {
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const modelTurnParts = [];
  const functionCalls = [];
  let deltaText = '';
  let thoughtText = '';
  let finishReason;
  let streamError = null;

  const processBlock = (rawEvent) => {
    const dataLines = rawEvent
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart());

    if (dataLines.length === 0) return;
    const jsonString = dataLines.join('\n').trim();
    if (!jsonString || jsonString === '[DONE]') return;

    let chunk;
    try {
      chunk = JSON.parse(jsonString);
    } catch {
      return;
    }

    if (chunk?.error) {
      streamError = {
        status: Number(chunk.error.code) || 503,
        message: chunk.error.message || 'Gemini stream error di tengah respons.',
      };
      return;
    }

    const candidate = chunk?.candidates?.[0];
    const parts = candidate?.content?.parts;

    if (Array.isArray(parts)) {
      for (const part of parts) {
        if (part?.thought && typeof part?.text === 'string' && part.text.length > 0) {
          thoughtText += part.text;
          sendEvent('thought', { text: part.text });
        } else if (part?.functionCall) {
          modelTurnParts.push(part);
          functionCalls.push(part.functionCall);
        } else if (typeof part?.text === 'string' && part.text.length > 0) {
          modelTurnParts.push(part);
          deltaText += part.text;
          sendEvent('delta', { text: part.text });
        }
      }
    }

    const groundingInfo = extractGroundingFromCandidate(candidate);
    if (groundingInfo) {
      sendEvent('grounding', { grounding: groundingInfo });
    }

    if (candidate?.finishReason) finishReason = candidate.finishReason;
    if (chunk?.usageMetadata) sendEvent('usage', chunk.usageMetadata);
  };

  try {
    while (true) {
      const { value, done } = await readChunkWithIdleTimeout(reader, signal, 45_000);
      if (done) break;

      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

      let boundaryIndex;
      while ((boundaryIndex = buffer.indexOf('\n\n')) !== -1) {
        const rawEvent = buffer.slice(0, boundaryIndex);
        buffer = buffer.slice(boundaryIndex + 2);
        processBlock(rawEvent);
        if (streamError) break;
      }

      if (streamError) break;
    }

    if (!streamError && buffer.trim()) {
      processBlock(buffer);
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    streamError = {
      status: err instanceof Error && err.message === 'STREAM_IDLE_TIMEOUT' ? 504 : 502,
      message:
        err instanceof Error && err.message === 'STREAM_IDLE_TIMEOUT'
          ? 'Stream Gemini API berhenti merespons (>45 detik tanpa data).'
          : err instanceof Error
            ? `Stream terputus di tengah jalan: ${err.message}`
            : 'Stream upstream terputus.',
    };
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Abaikan
    }
  }

  return {
    modelTurnParts,
    functionCalls,
    deltaText,
    thoughtText,
    finishReason,
    streamError,
  };
}

const UNIVERSAL_MASTER_SKILL = [
  '[ADAM STUDIO UNIVERSAL PRINCIPAL SKILL — AKTIF UNTUK SEMUA MODEL]',
  '1. Zero-Placeholder Rule: Dilarang menyingkat kode dengan "// TODO", "// ...", atau implementasi setengah jadi. Semua kode dan solusi wajib utuh dan siap jalan.',
  '2. Engineering Rigor: Pastikan konsistensi nama variabel, tipe data, path import, null/error handling, dan edge-case sebelum menyusun jawaban akhir.',
  '3. UI/UX Craftsmanship: Setiap antarmuka wajib memiliki hierarki tipografi yang jelas, kontras tinggi, aksesibilitas, serta responsif penuh dari mobile (360px) hingga desktop lebar.',
  '4. Clarity & Honesty: Sampaikan fakta teknis yang terverifikasi, tanpa mengarang API atau perilaku yang tidak ada.',
].join('\n');

export async function runResilientGeminiChat({
  model,
  apiKeys,
  messages,
  githubProject,
  githubToken,
  daytonaApiKey = '',
  daytonaApiUrl = '',
  builderMode = 'chat',
  deviceId = '',
  deviceApprovalMode = 'high-risk',
  workspaceSnapshot = null,
  systemInstruction,
  maxOutputTokens,
  includeThoughts,
  thinkingLevel = 'medium',
  autoFallbackOnOverload,
  fallbackModel,
  enableGoogleSearch = false,
  enableUrlContext = true,
  continueFrom,
  signal,
  sendEvent,
}) {
  const isEmergentMode = builderMode === 'emergent';
  const isDeviceMode = builderMode === 'device';
  const daytonaConfig = daytonaApiKey
    ? { apiKey: String(daytonaApiKey).trim(), apiUrl: String(daytonaApiUrl || 'https://app.daytona.io/api').trim().replace(/\/+$/, '') }
    : null;
  const vmTreeInit = Array.isArray(workspaceSnapshot?.vmFileTree) ? [...workspaceSnapshot.vmFileTree] : undefined;
  const workspaceState = {
    projectId: workspaceSnapshot?.projectId || '',
    files:
      workspaceSnapshot && workspaceSnapshot.files && typeof workspaceSnapshot.files === 'object'
        ? { ...workspaceSnapshot.files }
        : {},
    plan:
      continueFrom && workspaceSnapshot && workspaceSnapshot.plan
        ? workspaceSnapshot.plan
        : null,
    planTouchedThisTurn: false,
    daytonaSandboxId: workspaceSnapshot?.daytonaSandboxId || undefined,
    vmBacked: Boolean(workspaceSnapshot?.vmBacked || (vmTreeInit && vmTreeInit.length > 0)),
    vmFileTree: vmTreeInit,
    vmTotalFiles: typeof workspaceSnapshot?.vmTotalFiles === 'number' ? workspaceSnapshot.vmTotalFiles : undefined,
    dirtyPaths: new Set(Array.isArray(workspaceSnapshot?.dirtyPaths) ? workspaceSnapshot.dirtyPaths : []),
    deletedPaths: new Set(Array.isArray(workspaceSnapshot?.deletedPaths) ? workspaceSnapshot.deletedPaths : []),
    clarificationEmitted: false,
    verifiedSandboxId: '',
    toolboxBaseUrl: undefined,
    vmSyncUnavailable: false,
  };
  const projectSection = buildProjectSystemSection(githubProject);
  const daytonaSkillHint = isEmergentMode && daytonaConfig
    ? [
        '[DAYTONA CLOUD SANDBOX & SELF-HEALING LOOP AKTIF]',
        '- Tool sandbox_run_command dan sandbox_start_preview tersedia untuk VM Linux nyata.',
        '- Kamu boleh menulis package.json lengkap dengan library npm apa pun (framer-motion, recharts, zustand, zod, three, dll) dan versi semver yang valid (hindari versi spesifik yang tidak ada, gunakan ^ atau latest jika ragu).',
        '- WAJIB SELF-HEAL: Jika sandbox_run_command (misal npm install / npx tsc --noEmit / npm run build) atau sandbox_start_preview mengembalikan error/exitCode != 0, JANGAN langsung menyerah ke user! Baca log error, perbaiki file terkait via workspace_write_file / workspace_patch_file, lalu jalankan ulang perintah hingga 100% sukses sebelum menulis ringkasan akhir.',
      ].join('\n')
    : '';
  const mergedSystemInstruction = [
    UNIVERSAL_MASTER_SKILL,
    isEmergentMode ? EMERGENT_AGENT_SKILL : '',
    isDeviceMode ? DEVICE_AGENT_SKILL : '',
    daytonaSkillHint,
    systemInstruction,
    projectSection,
  ]
    .filter(Boolean)
    .join('\n\n');
  const hasGitHubTools = Boolean(
    githubProject?.owner && githubProject?.repo && githubProject?.agenticToolsEnabled
  );
  const hasAnyTools = hasGitHubTools || isEmergentMode || isDeviceMode;
  const activeDeclarations = [
    ...(hasGitHubTools ? GITHUB_TOOL_DECLARATIONS : []),
    ...(isEmergentMode ? WORKSPACE_TOOL_DECLARATIONS : []),
    ...(isEmergentMode && daytonaConfig ? DAYTONA_TOOL_DECLARATIONS : []),
    ...(isDeviceMode ? DEVICE_TOOL_DECLARATIONS : []),
  ];

  const READ_ONLY_DEDUP_TOOLS = new Set([
    'workspace_list_files',
    'workspace_search',
    'workspace_read_file',
    'workspace_read_files',
    'workspace_file_outline',
    'github_list_files',
    'github_search_code',
    'github_read_file',
  ]);
  const MUTATING_WORKSPACE_TOOLS = new Set([
    'workspace_write_file',
    'workspace_patch_file',
    'workspace_delete_file',
    'sandbox_clone_github',
    'sandbox_run_command',
  ]);

  const buildToolArgsSummary = (name, rawArgs) => {
    const a = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
    if (typeof name === 'string' && name.startsWith('device_')) {
      return String(
        a.reason ||
          a.appOrUrl ||
          a.combo ||
          (typeof a.x === 'number' ? `(${a.x}, ${a.y})` : name)
      );
    }
    if (typeof name === 'string' && name.startsWith('sandbox_')) {
      return String(
        a.command ||
          (name === 'sandbox_start_preview'
            ? 'port ' + (a.port || 5173)
            : name === 'sandbox_clone_github'
              ? [a.owner || githubProject?.owner, a.repo || githubProject?.repo].filter(Boolean).join('/') || 'clone'
              : 'sandbox')
      );
    }
    if (name === 'workspace_search') {
      const pat = String(a.pattern || '').trim();
      const d = normWsPath(a.dir || a.directory || '');
      const off = Math.max(0, Number(a.offset) || 0);
      const shortPat = pat.length > 56 ? pat.slice(0, 53) + '...' : pat;
      return `"${shortPat}"${d ? ` in ${d}` : ''}${off > 0 ? ` @${off}` : ''}`;
    }
    if (name === 'workspace_list_files') {
      const d = normWsPath(a.dir || a.directory || '');
      const q = String(a.query || '').trim();
      return [d, q].filter(Boolean).join(' · ') || 'all';
    }
    if (name === 'workspace_read_file') {
      const p = normWsPath(a.path || '');
      const rng = a.startLine || a.endLine ? `:${a.startLine ?? 1}-${a.endLine ?? 'end'}` : '';
      return (p || 'workspace') + rng;
    }
    if (name === 'emergent_update_task') {
      return `${String(a.taskId || 'task')}:${String(a.status || 'completed')}`;
    }
    if (name === 'workspace_verify_project') return 'verify';
    if (typeof name === 'string' && (name.startsWith('emergent_') || name.startsWith('workspace_'))) {
      return normWsPath(a.path || '') || String(a.taskId || a.title || 'workspace');
    }
    if (name === 'github_read_file') {
      const p = String(a.path || '');
      const rng = a.startLine || a.endLine ? `:${a.startLine ?? 1}-${a.endLine ?? 'end'}` : '';
      return p + rng;
    }
    if (name === 'github_search_code') return String(a.query || '');
    return String(a.prefix || 'root');
  };

  const buildCanonicalToolSig = (name, rawArgs, argsSummary) => {
    const a = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
    if (name === 'workspace_search') {
      return `workspace_search::${String(a.pattern || '').trim()}::${normWsPath(a.dir || a.directory || '')}::${Boolean(a.isRegex)}::${Math.max(0, Number(a.offset) || 0)}`;
    }
    if (name === 'workspace_list_files') {
      return `workspace_list_files::${normWsPath(a.dir || a.directory || '')}::${String(a.query || '').trim().toLowerCase()}`;
    }
    if (name === 'workspace_file_outline') {
      return `workspace_file_outline::${normWsPath(a.path || '')}::${String(a.query || '').trim().toLowerCase()}`;
    }
    if (name === 'workspace_read_files') {
      const list = Array.isArray(a.files) ? a.files.slice(0, 6) : [];
      const key = list.map((f) => `${normWsPath(f?.path || '')}#${f?.startLine ?? 1}-${f?.endLine ?? 'end'}`).join('|');
      return `workspace_read_files::${key}`;
    }
    if (name === 'workspace_read_file') {
      return `workspace_read_file::${normWsPath(a.path || '')}#${a.startLine ?? 1}-${a.endLine ?? 'end'}`;
    }
    const rangeTag =
      name === 'github_read_file' && (a.startLine || a.endLine) && !argsSummary.includes(':')
        ? `#${a.startLine ?? 1}-${a.endLine ?? 'end'}`
        : '';
    return `${name}::${argsSummary}${rangeTag}`;
  };

  const workingContents = buildGeminiContents(messages);
  const completedToolSignatureSet = new Set();
  const readOnlyToolCache = new Map();

  const matchesReadKey = (key, prefix, targetPath, invalidateAllReads) => {
    if (!key.startsWith(prefix)) return false;
    if (invalidateAllReads) return true;
    if (!targetPath) return false;
    const rest = key.slice(prefix.length);
    return (
      rest === targetPath ||
      rest.startsWith(`${targetPath}#`) ||
      rest.startsWith(`${targetPath}:`)
    );
  };

  const invalidateWorkspaceCaches = (mutatedPath = '', invalidateAllReads = false) => {
    const normMutated = normWsPath(mutatedPath).split(':')[0];
    for (const key of Array.from(completedToolSignatureSet)) {
      if (
        key.startsWith('workspace_search::') ||
        key.startsWith('workspace_list_files::') ||
        key.startsWith('workspace_read_files::') ||
        matchesReadKey(key, 'workspace_file_outline::', normMutated, invalidateAllReads) ||
        matchesReadKey(key, 'workspace_read_file::', normMutated, invalidateAllReads) ||
        matchesReadKey(key, 'github_read_file::', normMutated, invalidateAllReads)
      ) {
        completedToolSignatureSet.delete(key);
      }
    }
    for (const key of Array.from(readOnlyToolCache.keys())) {
      if (
        key.startsWith('workspace_search::') ||
        key.startsWith('workspace_list_files::') ||
        key.startsWith('workspace_read_files::') ||
        matchesReadKey(key, 'workspace_file_outline::', normMutated, invalidateAllReads) ||
        matchesReadKey(key, 'workspace_read_file::', normMutated, invalidateAllReads) ||
        matchesReadKey(key, 'github_read_file::', normMutated, invalidateAllReads)
      ) {
        readOnlyToolCache.delete(key);
      }
    }
  };

  if (continueFrom && typeof continueFrom === 'object') {
    const prevTools = Array.isArray(continueFrom.completedTools)
      ? continueFrom.completedTools
      : [];
    const partialContent =
      typeof continueFrom.partialContent === 'string' ? continueFrom.partialContent : '';
    const partialThought =
      typeof continueFrom.partialThought === 'string' ? continueFrom.partialThought : '';

    for (const item of prevTools) {
      if (!item) continue;
      if (MUTATING_WORKSPACE_TOOLS.has(item.name)) {
        const isBroadMutation = item.name === 'sandbox_clone_github' || item.name === 'sandbox_run_command';
        invalidateWorkspaceCaches(item.argsSummary || '', isBroadMutation);
        continue;
      }
      if (item.status === 'done' && READ_ONLY_DEDUP_TOOLS.has(item.name)) {
        completedToolSignatureSet.add(`${item.name}::${item.argsSummary || ''}`);
      }
    }

    const appendCheckpointPair = (modelText, userText) => {
      if (workingContents.length > 0 && workingContents[workingContents.length - 1].role === 'model') {
        workingContents[workingContents.length - 1].parts.push({ text: `\n\n${modelText}` });
      } else {
        workingContents.push({ role: 'model', parts: [{ text: modelText }] });
      }
      workingContents.push({ role: 'user', parts: [{ text: userText }] });
    };

    const hasCheckpointContext =
      prevTools.length > 0 ||
      (partialContent.trim().length === 0 &&
        (partialThought.trim().length > 0 ||
          Boolean(workspaceState.plan) ||
          Object.keys(workspaceState.files).length > 0));

    if (hasCheckpointContext) {
      const recentPrevTools = prevTools.length > 60 ? prevTools.slice(-60) : prevTools;
      const omittedCount = prevTools.length - recentPrevTools.length;
      const toolSummaryLines =
        recentPrevTools.length > 0
          ? (omittedCount > 0 ? `... (${omittedCount} langkah awal diringkas)\n` : '') +
            recentPrevTools
              .map(
                (item, i) =>
                  `${omittedCount + i + 1}. [${item.status || 'done'}] ${item.name}(${item.argsSummary || ''})${item.resultSummary ? ` -> ${item.resultSummary}` : ''}`
              )
              .join('\n')
          : '(Belum ada tool selesai sebelum stream terputus)';

      const wsPlanCheckpoint =
        isEmergentMode && workspaceState.plan
          ? `\n\nPlan Aktif Saat Ini ("${workspaceState.plan.title}", status: ${workspaceState.plan.status}):\n` +
            workspaceState.plan.tasks.map((t) => `- [${t.status}] ${t.id}: ${t.title}`).join('\n')
          : '';
      const wsFilesCheckpoint =
        isEmergentMode && Object.keys(workspaceState.files).length > 0
          ? `\n\nFile yang SUDAH ada di workspace (${Object.keys(workspaceState.files).length} file):\n` +
            Object.keys(workspaceState.files).sort().slice(0, 80).join(', ')
          : '';

      appendCheckpointPair(
        `[Checkpoint State Sebelumnya — JANGAN DIULANG]\nTool yang sudah dieksekusi:\n${toolSummaryLines}${wsPlanCheckpoint}${wsFilesCheckpoint}${partialThought ? `\n\nRingkasan analisis sebelumnya:\n${partialThought.slice(-1800)}` : ''}`,
        partialContent
          ? 'Langkah tool di atas SUDAH selesai pada sesi sebelumnya. JANGAN mengulangi pemanggilan tool yang sudah sukses di atas. Lanjutkan dari state terakhir.'
          : 'Analisis dan state di atas sudah dilakukan sebelum koneksi terputus. JANGAN mengulang fase berpikir panjang atau membaca ulang file yang sama dari awal; segera eksekusi langkah build/tool berikutnya yang tersisa atau langsung tulis jawaban lengkap.'
      );
    }

    if (partialContent.trim().length > 0) {
      appendCheckpointPair(
        partialContent,
        'Stream sebelumnya terputus di tengah jalan. Lanjutkan jawabanmu PERSIS dari karakter/kalimat terakhir di atas tanpa mengulang penjelasan atau kode yang sudah tertulis.'
      );
    }
  }
  let activeModel = model;
  let lastFinishReason;
  let totalAnswerText = '';
  let toolsHaveBeenUsed = false;

  const MAX_TOOL_ROUNDS = isDeviceMode ? 24 : isEmergentMode ? 36 : hasGitHubTools ? 6 : 1;
  const MAX_TOTAL_TOOL_CALLS = isEmergentMode ? 120 : isDeviceMode ? 48 : 24;
  const EXPLORE_CALL_SOFT_CAP = 85;
  const MAX_SEARCH_CALLS = 28;
  const READ_EXPLORE_TOOLS = new Set([
    'workspace_list_files',
    'workspace_search',
    'workspace_read_file',
    'workspace_read_files',
    'workspace_file_outline',
    'github_list_files',
    'github_search_code',
    'github_read_file',
  ]);
  const MAX_RUN_TOOL_PHASE_MS = 180_000;
  const runStartedAt = Date.now();
  let totalToolCallsExecuted = 0;
  let searchCallsExecuted = 0;
  let exploreCallsExecuted = 0;
  let limitHitReason = '';
  let cachedSkipCount = 0;
  let hitRoundLimit = false;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const allowToolsThisRound =
      hasAnyTools &&
      !workspaceState.clarificationEmitted &&
      round < MAX_TOOL_ROUNDS - 1 &&
      totalToolCallsExecuted < MAX_TOTAL_TOOL_CALLS &&
      Date.now() - runStartedAt < MAX_RUN_TOOL_PHASE_MS;
    const isFinalSynthesisRound = hasAnyTools && !allowToolsThisRound;

    const failedKeysThisRound = new Set();
    let roundSuccess = false;
    let roundOutcome = null;
    let currentThinkingLevel = normalizeThinkingLevelForModel(activeModel, thinkingLevel);
    let currentIncludeThoughts = Boolean(includeThoughts) && currentThinkingLevel !== 'off';
    let currentMaxOutputTokens = Number(maxOutputTokens) || 8192;
    let currentToolMode = isFinalSynthesisRound ? 'NONE' : 'AUTO';

    for (let recoveryAttempt = 0; recoveryAttempt < 3; recoveryAttempt++) {
      const roundContents =
        isFinalSynthesisRound && recoveryAttempt === 0
          ? [
              ...workingContents,
              {
                role: 'user',
                parts: [
                  {
                    text: isEmergentMode
                      ? 'Semua tahap build/verifikasi telah selesai. Sekarang tulis ringkasan hasil akhir yang singkat dan jelas untuk pengguna tanpa memanggil tool lagi.'
                      : 'Semua file yang diperlukan sudah dibaca. Sekarang tulis jawaban lengkap dan terstruktur untuk pengguna tanpa memanggil tool lagi.',
                  },
                ],
              },
            ]
          : workingContents;

      const sendWithTools = hasAnyTools && (allowToolsThisRound || toolsHaveBeenUsed);
      const lastUserMsgText = Array.isArray(messages)
        ? ([...messages].reverse().find((m) => m?.role === 'user')?.content || '')
        : '';
      const promptHasUrl =
        typeof lastUserMsgText === 'string' &&
        /https?:\/\/[^\s)>\]"']+/i.test(lastUserMsgText);
      const sendWithSearch = Boolean(enableGoogleSearch) && !isEmergentMode && !isDeviceMode;
      const sendWithUrl = Boolean(enableUrlContext) && promptHasUrl && !isEmergentMode && !isDeviceMode;

      const primaryWallMs =
        autoFallbackOnOverload && fallbackModel && fallbackModel !== activeModel
          ? 38_000
          : 58_000;
      let result = await fetchGeminiWithRotationAndRetry({
        targetModel: activeModel,
        apiKeys,
        excludeKeys: failedKeysThisRound,
        contents: roundContents,
        systemInstruction: mergedSystemInstruction,
        maxOutputTokens: currentMaxOutputTokens,
        includeThoughts: currentIncludeThoughts,
        thinkingLevel: currentThinkingLevel,
        withTools: sendWithTools,
        functionDeclarations: activeDeclarations,
        withGoogleSearch: sendWithSearch,
        withUrlContext: sendWithUrl,
        toolMode: currentToolMode,
        maxRetryWallMs: primaryWallMs,
        signal,
        onStatus: (message) => sendEvent('status', { message }),
        onInfo: (message) => sendEvent('info', { message }),
      });

      if (
        !result.ok &&
        (RETRYABLE_STATUSES.has(result.status) || result.status >= 500) &&
        autoFallbackOnOverload &&
        fallbackModel &&
        fallbackModel !== activeModel
      ) {
        sendEvent('status', {
          message: `${activeModel} bermasalah (${result.status}). Beralih otomatis ke ${fallbackModel}...`,
        });
        sendEvent('info', {
          message: `Fallback otomatis ke ${fallbackModel} karena ${activeModel} sedang tidak stabil.`,
        });
        result = await fetchGeminiWithRotationAndRetry({
          targetModel: fallbackModel,
          apiKeys,
          excludeKeys: failedKeysThisRound,
          contents: roundContents,
          systemInstruction: mergedSystemInstruction,
          maxOutputTokens: currentMaxOutputTokens,
          includeThoughts: currentIncludeThoughts,
          thinkingLevel: normalizeThinkingLevelForModel(fallbackModel, currentThinkingLevel),
          withTools: sendWithTools,
          functionDeclarations: activeDeclarations,
          withGoogleSearch: sendWithSearch,
          withUrlContext: sendWithUrl,
          toolMode: currentToolMode,
          signal,
          onStatus: (message) => sendEvent('status', { message }),
          onInfo: (message) => sendEvent('info', { message }),
        });
      }

      if (!result.ok) {
    if (sendWithSearch && (result.status === 429 || result.quotaExceeded)) {
      sendEvent('error', {
        message:
          'Fitur Google Search Grounding membutuhkan API Key berbayar (Pay-as-you-go / Billing aktif). Akun Free Tier memiliki limit 0 untuk Search Grounding. Matikan toggle Search untuk melanjutkan chat biasa.',
      });
      return;
    }
        sendEvent('error', { status: result.status, message: result.message });
        return;
      }

      activeModel = result.usedModel;
      if (!result.response?.body) {
        if (result.usedKey) failedKeysThisRound.add(result.usedKey);
        if (recoveryAttempt < 2) continue;
        sendEvent('error', { status: 502, message: 'Stream respons dari Gemini API kosong.' });
        return;
      }

      roundOutcome = await consumeGeminiStream({
        upstream: result.response,
        signal,
        sendEvent,
      });

      if (roundOutcome.deltaText) {
        totalAnswerText += roundOutcome.deltaText;
      }
      if (roundOutcome.finishReason) {
        lastFinishReason = roundOutcome.finishReason;
      }

      const droppedWithoutFinish =
        !roundOutcome.finishReason &&
        !roundOutcome.streamError &&
        roundOutcome.functionCalls.length === 0;

      if (roundOutcome.streamError || droppedWithoutFinish) {
        if (result.usedKey) {
          await recordKeyCooldown(result.usedKey, 60_000, keyCooldownMap, {
            reason: 'overload',
            statusCode: roundOutcome.streamError?.status || 502,
            model: activeModel,
            message: roundOutcome.streamError?.message || 'Stream terputus di tengah respons.',
          });
          failedKeysThisRound.add(result.usedKey);
        }

        const errMsg =
          roundOutcome.streamError?.message ||
          'Koneksi stream terputus mendadak sebelum respons selesai.';
        const errStatus = roundOutcome.streamError?.status || 502;

        if (totalAnswerText.length > 0 && recoveryAttempt < 2) {
          sendEvent('status', {
            message: `${errMsg} Melanjutkan otomatis dengan key cadangan...`,
          });
          workingContents.push({ role: 'model', parts: [{ text: totalAnswerText }] });
          workingContents.push({
            role: 'user',
            parts: [
              {
                text: 'Koneksi sempat terputus di tengah jawaban. Lanjutkan responsmu PERSIS dari karakter terakhir di atas tanpa mengulang kalimat atau blok kode yang sudah ditulis.',
              },
            ],
          });
          currentToolMode = 'NONE';
          await sleep(300, signal);
          continue;
        }

        if (totalAnswerText.length === 0 && recoveryAttempt < 2) {
          sendEvent('status', {
            message: `${errMsg} Mencoba ulang otomatis dengan key lain...`,
          });
          if (
            roundOutcome.thoughtText &&
            roundOutcome.thoughtText.trim().length > 400 &&
            workingContents.length > 0 &&
            workingContents[workingContents.length - 1].role === 'user'
          ) {
            workingContents.push({
              role: 'model',
              parts: [
                {
                  text: `[Ringkasan analisis parsial sebelum koneksi terputus]\n${roundOutcome.thoughtText.trim().slice(-1500)}`,
                },
              ],
            });
            workingContents.push({
              role: 'user',
              parts: [
                {
                  text: 'Lanjutkan langsung ke eksekusi langkah berikutnya atau tulis jawaban lengkap berdasarkan analisis parsial di atas tanpa mengulang proses berpikir dari awal.',
                },
              ],
            });
          }
          if (
            recoveryAttempt === 1 &&
            autoFallbackOnOverload &&
            fallbackModel &&
            fallbackModel !== activeModel
          ) {
            activeModel = fallbackModel;
            sendEvent('info', {
              message: `Stream ${model} putus di tengah proses; beralih otomatis ke ${fallbackModel}.`,
            });
          }
          await sleep(350, signal);
          continue;
        }

        sendEvent('error', { status: errStatus, message: errMsg });
        return;
      }

      if (
        HARD_STOP_FINISH_REASONS.has(roundOutcome.finishReason) &&
        roundOutcome.deltaText.length === 0
      ) {
        sendEvent('error', {
          status: 422,
          message: `Model menghentikan respons karena kebijakan (${roundOutcome.finishReason}).`,
        });
        return;
      }

      const isEmptyTurn =
        roundOutcome.functionCalls.length === 0 && roundOutcome.deltaText.length === 0;

      if (isEmptyTurn || roundOutcome.finishReason === 'MALFORMED_FUNCTION_CALL') {
        if (recoveryAttempt < 2) {
          if (result.usedKey) failedKeysThisRound.add(result.usedKey);

          if (roundOutcome.finishReason === 'MAX_TOKENS') {
            currentIncludeThoughts = false;
            currentThinkingLevel = normalizeThinkingLevelForModel(activeModel, 'minimal');
            currentMaxOutputTokens = Math.max(currentMaxOutputTokens, 8192);
            sendEvent('status', {
              message: 'Token habis saat fase thinking. Mencoba ulang langsung ke jawaban...',
            });
          } else if (
            roundOutcome.finishReason === 'MALFORMED_FUNCTION_CALL' ||
            toolsHaveBeenUsed
          ) {
            currentToolMode = 'NONE';
            sendEvent('status', {
              message: 'Tool call tidak selesai. Meminta model menyusun jawaban dari data yang ada...',
            });
          } else {
            sendEvent('status', {
              message: 'Model mengembalikan respons kosong. Merotasi API key & mencoba ulang...',
            });
          }

          await sleep(300, signal);
          continue;
        }

        sendEvent('error', {
          status: 502,
          message: `Model selesai tanpa teks jawaban (${roundOutcome.finishReason || 'EMPTY_RESPONSE'}). Silakan coba ulangi atau ganti model.`,
        });
        return;
      }

      roundSuccess = true;
      break;
    }

    if (!roundSuccess || !roundOutcome) {
      sendEvent('error', {
        status: 502,
        message: 'Gagal mendapatkan respons utuh dari model setelah beberapa kali percobaan.',
      });
      return;
    }

    if (roundOutcome.functionCalls.length === 0 || !allowToolsThisRound) {
      if (
        isFinalSynthesisRound &&
        workspaceState.plan &&
        workspaceState.plan.tasks.some((t) => t.status === 'pending' || t.status === 'in_progress')
      ) {
        hitRoundLimit = true; if (!limitHitReason) limitHitReason = 'round_or_time_limit';
      }
      break;
    }

    toolsHaveBeenUsed = true;
    workingContents.push({ role: 'model', parts: roundOutcome.modelTurnParts });

    const collectedFrames = [];
    const executeSingleToolCall = async (fc, idx) => {
        const callId = `tool-${round}-${idx}-${Date.now()}`;
        const toolStartedAt = Date.now();
        const isWorkspaceTool =
          typeof fc.name === 'string' &&
          (fc.name.startsWith('emergent_') || fc.name.startsWith('workspace_'));
        const isSandboxTool = typeof fc.name === 'string' && fc.name.startsWith('sandbox_');
        const isDeviceTool = typeof fc.name === 'string' && fc.name.startsWith('device_');

        const argsSummary = buildToolArgsSummary(fc.name, fc.args);
        const sig = buildCanonicalToolSig(fc.name, fc.args, argsSummary);
        const summaryKey = `${fc.name}::${argsSummary}`;
        const isReadOnlyDedup = READ_ONLY_DEDUP_TOOLS.has(fc.name);
        const shouldSkipCached =
          !isSandboxTool &&
          !isDeviceTool &&
          isReadOnlyDedup &&
          (completedToolSignatureSet.has(sig) || completedToolSignatureSet.has(summaryKey));

        sendEvent('tool_call', {
          id: callId,
          name: fc.name,
          argsSummary,
          status: 'running',
          startedAt: toolStartedAt,
        });

        let toolOutcome;
        if (shouldSkipCached) {
          cachedSkipCount += 1;
          if (cachedSkipCount > 12) {
            const dupErr = 'Terlalu banyak pemanggilan tool identik berulang; hentikan eksplorasi dan lanjutkan ke implementasi/jawaban.';
            sendEvent('tool_result', {
              id: callId,
              name: fc.name,
              argsSummary,
              status: 'error',
              resultSummary: dupErr,
              durationMs: Math.max(1, Date.now() - toolStartedAt),
              cached: true,
            });
            return {
              functionResponse: {
                name: fc.name,
                response: { error: dupErr, duplicateLoopStop: true },
              },
            };
          }
          const cached = readOnlyToolCache.get(sig);
          toolOutcome = {
            ok: true,
            cached: true,
            summary: cached ? `Cached: ${cached.summary}` : 'Sudah dibaca di langkah sebelumnya',
            response: {
              alreadyExecuted: true,
              note: `Tool ${fc.name}(${argsSummary}) sudah dijalankan dengan argumen identik sebelumnya. Jangan panggil ulang dengan parameter sama; gunakan data yang sudah ada atau lanjutkan ke langkah berikutnya.`,
              ...(cached?.compactResponse ? { cachedSummary: cached.compactResponse } : {}),
            },
          };
        } else {
          if (isEmergentMode && READ_EXPLORE_TOOLS.has(fc.name)) {
            exploreCallsExecuted += 1;
            if (exploreCallsExecuted > EXPLORE_CALL_SOFT_CAP) {
              const reserveMsg = `Budget eksplorasi (${EXPLORE_CALL_SOFT_CAP} call) habis; sisa ${MAX_TOTAL_TOOL_CALLS - EXPLORE_CALL_SOFT_CAP} call dicadangkan khusus untuk write/patch/verify.`;
              sendEvent('tool_result', {
                id: callId,
                name: fc.name,
                argsSummary,
                status: 'error',
                resultSummary: reserveMsg,
                durationMs: Math.max(1, Date.now() - toolStartedAt),
              });
              return {
                functionResponse: {
                  name: fc.name,
                  response: {
                    error: reserveMsg + ' Segera lakukan perubahan kode via workspace_write_file/workspace_patch_file dan jalankan workspace_verify_project.',
                    exploreBudgetReserved: true,
                  },
                },
              };
            }
          }
          totalToolCallsExecuted += 1;
          if (totalToolCallsExecuted > MAX_TOTAL_TOOL_CALLS) {
            if (!limitHitReason) limitHitReason = 'tool_call_limit';
            const budgetMsg = `Batas maksimal ${MAX_TOTAL_TOOL_CALLS} tool call per segmen tercapai.`;
            sendEvent('tool_result', {
              id: callId,
              name: fc.name,
              argsSummary,
              status: 'error',
              resultSummary: budgetMsg,
              durationMs: Math.max(1, Date.now() - toolStartedAt),
            });
            return {
              functionResponse: {
                name: fc.name,
                response: {
                  error: `${budgetMsg} Hentikan eksplorasi/pemanggilan tool tambahan dan segera selesaikan tugas atau tulis ringkasan akhir.`,
                  budgetExhausted: true,
                },
              },
            };
          }

          if (fc.name === 'workspace_search' || fc.name === 'github_search_code') {
            searchCallsExecuted += 1;
            if (searchCallsExecuted > MAX_SEARCH_CALLS) {
              const searchBudgetMsg = `Batas maksimal ${MAX_SEARCH_CALLS} pencarian per giliran tercapai.`;
              sendEvent('tool_result', {
                id: callId,
                name: fc.name,
                argsSummary,
                status: 'error',
                resultSummary: searchBudgetMsg,
                durationMs: Math.max(1, Date.now() - toolStartedAt),
              });
              return {
                functionResponse: {
                  name: fc.name,
                  response: {
                    error: `${searchBudgetMsg} Gunakan daftar file dari workspace_list_files atau topFiles hasil sebelumnya, lalu baca/edit file target secara langsung.`,
                    searchBudgetExhausted: true,
                  },
                },
              };
            }
          }

          if (isDeviceTool) {
            toolOutcome = await executeDeviceAgentTool({
              name: fc.name,
              args: fc.args || {},
              deviceId,
              approvalMode: deviceApprovalMode,
              sendEvent,
              signal,
            });
          } else if (isSandboxTool) {
            toolOutcome = await executeDaytonaAgentTool({
              githubProject,
              githubToken,
              name: fc.name,
              args: fc.args || {},
              workspaceState,
              daytonaConfig,
              sendEvent,
              signal,
            });
          } else if (isWorkspaceTool) {
            toolOutcome = await executeWorkspaceTool({
              name: fc.name,
              args: fc.args || {},
              workspaceState,
              sendEvent,
              daytonaConfig,
              githubProject,
              githubToken,
              signal,
            });
          } else {
            try {
              toolOutcome = await executeGitHubTool({
                name: fc.name,
                args: fc.args,
                githubProject,
                githubToken,
                signal,
              });
            } catch (ghErr) {
              const ghMsg = ghErr instanceof Error ? ghErr.message : String(ghErr);
              toolOutcome = { ok: false, summary: ghMsg, response: { error: ghMsg } };
            }
          }
        }

        if (toolOutcome.ok && !shouldSkipCached) {
          if (MUTATING_WORKSPACE_TOOLS.has(fc.name)) {
            const isBroadMutation =
              fc.name === 'sandbox_clone_github' || fc.name === 'sandbox_run_command';
            invalidateWorkspaceCaches(fc.args?.path || argsSummary, isBroadMutation);
          } else if (isReadOnlyDedup) {
            completedToolSignatureSet.add(sig);
            const r = toolOutcome.response || {};
            const compactResponse =
              fc.name === 'workspace_search'
                ? {
                    filesScanned: r.filesScanned,
                    matchCount: r.matchCount,
                    totalMatches: r.totalMatches,
                    truncated: r.truncated,
                    ...(r.nextOffset !== undefined ? { nextOffset: r.nextOffset } : {}),
                    ...(Array.isArray(r.topFiles) ? { topFiles: r.topFiles.slice(0, 15) } : {}),
                  }
                : fc.name === 'workspace_list_files'
                  ? { totalFiles: r.totalFiles, truncated: r.truncated }
                  : {
                      path: r.path,
                      ...(r.totalLines !== undefined ? { totalLines: r.totalLines } : {}),
                      source: r.source,
                    };
            readOnlyToolCache.set(sig, {
              summary: toolOutcome.summary,
              compactResponse,
            });
          }
        }
        if (toolOutcome.frame && toolOutcome.frame.imageBase64) {
          collectedFrames.push(toolOutcome.frame);
        }

        sendEvent('tool_result', {
          id: callId,
          name: fc.name,
          argsSummary,
          status: toolOutcome.ok ? 'done' : 'error',
          resultSummary: toolOutcome.summary,
          durationMs: Math.max(1, Date.now() - toolStartedAt),
          ...(toolOutcome.cached ? { cached: true } : {}),
        });

        return {
          functionResponse: {
            name: fc.name,
            response: toolOutcome.response,
          },
        };
    };

    const hasSequentialStateTools = roundOutcome.functionCalls.some((fc) => {
      const n = String(fc?.name || '');
      if (READ_EXPLORE_TOOLS.has(n)) return false;
      return (
        n.startsWith('emergent_') ||
        n.startsWith('workspace_') ||
        n.startsWith('sandbox_') ||
        n.startsWith('device_')
      );
    });

    let functionResponseParts;
    if (hasSequentialStateTools) {
      functionResponseParts = [];
      for (let idx = 0; idx < roundOutcome.functionCalls.length; idx++) {
        const fcItem = roundOutcome.functionCalls[idx];
        if (workspaceState.clarificationEmitted) {
          functionResponseParts.push({
            functionResponse: {
              name: fcItem.name,
              response: {
                skipped: true,
                reason: 'Kartu klarifikasi sudah ditampilkan; tunggu pilihan pengguna.',
              },
            },
          });
          continue;
        }
        functionResponseParts.push(await executeSingleToolCall(fcItem, idx));
      }
    } else {
      functionResponseParts = await Promise.all(
        roundOutcome.functionCalls.map((fc, idx) => executeSingleToolCall(fc, idx))
      );
    }

    if (isDeviceMode && collectedFrames.length > 0) {
      // Pangkas screenshot lama dari iterasi tool sebelumnya agar token & payload tetap ramping
      for (const turn of workingContents) {
        if (turn.role === 'user' && Array.isArray(turn.parts) && turn.parts.some((p) => p?.functionResponse)) {
          turn.parts = turn.parts.filter((p) => !p?.inlineData);
        }
      }
      const latestFrame = collectedFrames[collectedFrames.length - 1];
      functionResponseParts.push({
        inlineData: {
          mimeType: latestFrame.mimeType || 'image/png',
          data: latestFrame.imageBase64,
        },
      });
    }

    workingContents.push({ role: 'user', parts: functionResponseParts });

    // Smart context pruning: padatkan hasil read/search/list lama di workingContents agar payload & latensi tidak membengkak
    if (!isDeviceMode) {
      const toolTurnIndices = [];
      for (let ti = 0; ti < workingContents.length; ti++) {
        const t = workingContents[ti];
        if (t?.role === 'user' && Array.isArray(t.parts) && t.parts.some((p) => p?.functionResponse)) {
          toolTurnIndices.push(ti);
        }
      }
      const KEEP_RECENT_TOOL_TURNS = 4;
      if (toolTurnIndices.length > KEEP_RECENT_TOOL_TURNS) {
        const pruneUpTo = toolTurnIndices.length - KEEP_RECENT_TOOL_TURNS;
        for (let k = 0; k < pruneUpTo; k++) {
          const turn = workingContents[toolTurnIndices[k]];
          turn.parts = turn.parts.map((part) => {
            const fr = part?.functionResponse;
            if (!fr || !fr.response || typeof fr.response !== 'object') return part;
            const resp = fr.response;
            if (resp._pruned) return part;

            if (fr.name === 'workspace_search' && Array.isArray(resp.matches) && resp.matches.length > 5) {
              return {
                functionResponse: {
                  name: fr.name,
                  response: {
                    ok: resp.ok,
                    filesScanned: resp.filesScanned,
                    matchCount: resp.matchCount,
                    totalMatches: resp.totalMatches,
                    truncated: resp.truncated,
                    ...(resp.nextOffset !== undefined ? { nextOffset: resp.nextOffset } : {}),
                    ...(Array.isArray(resp.topFiles) ? { topFiles: resp.topFiles.slice(0, 10) } : {}),
                    matches: resp.matches.slice(0, 5),
                    _pruned: 'Hasil match lama dipadatkan (sisa topFiles dipertahankan).',
                  },
                },
              };
            }

            if (fr.name === 'workspace_list_files' && Array.isArray(resp.files) && resp.files.length > 30) {
              return {
                functionResponse: {
                  name: fr.name,
                  response: {
                    totalFiles: resp.totalFiles,
                    truncated: resp.truncated,
                    filesPreview: resp.files.slice(0, 20).map((f) => f?.path || f),
                    _pruned: 'Daftar file lama dipadatkan untuk hemat token.',
                  },
                },
              };
            }

            if (
              fr.name === 'workspace_file_outline' &&
              Array.isArray(resp.symbols) &&
              resp.symbols.length > 25
            ) {
              return {
                functionResponse: {
                  name: fr.name,
                  response: {
                    path: resp.path,
                    totalLines: resp.totalLines,
                    symbolCount: resp.symbolCount,
                    symbolsPreview: resp.symbols.slice(0, 20),
                    _pruned: 'Outline lama dipadatkan untuk hemat token.',
                  },
                },
              };
            }

            if (
              fr.name === 'workspace_read_files' &&
              Array.isArray(resp.files) &&
              resp.files.length > 0
            ) {
              return {
                functionResponse: {
                  name: fr.name,
                  response: {
                    count: resp.count,
                    okCount: resp.okCount,
                    files: resp.files.map((f) => ({
                      path: f.path,
                      ok: f.ok,
                      totalLines: f.totalLines,
                      _pruned: 'Isi batch read lama dipadatkan untuk hemat token.',
                    })),
                  },
                },
              };
            }

            if (
              (fr.name === 'workspace_read_file' || fr.name === 'github_read_file') &&
              typeof resp.content === 'string' &&
              resp.content.length > 1500
            ) {
              return {
                functionResponse: {
                  name: fr.name,
                  response: {
                    path: resp.path,
                    ...(resp.totalLines !== undefined ? { totalLines: resp.totalLines } : {}),
                    contentPreview: resp.content.slice(0, 500) + '\n... [isi file lama dipadatkan untuk hemat token] ...',
                    _pruned: true,
                  },
                },
              };
            }

            return part;
          });
        }
      }
    }
  }

  const hasUnfinishedPlanTasks = Boolean(
    workspaceState.plan &&
      Array.isArray(workspaceState.plan.tasks) &&
      workspaceState.plan.tasks.some((t) => t.status === 'pending' || t.status === 'in_progress')
  );
  const needsAutoContinue = Boolean(
    isEmergentMode &&
      !workspaceState.clarificationEmitted &&
      !signal?.aborted &&
      (limitHitReason || (hasUnfinishedPlanTasks && totalAnswerText.trim().length === 0))
  );

  if (totalAnswerText.trim().length === 0 && !needsAutoContinue) {
    if (workspaceState.clarificationEmitted) {
      sendEvent('delta', {
        text: 'Silakan pilih opsi atau isi preferensi Anda pada kartu brief di atas, lalu klik **Bangun Sesuai Pilihan**.',
      });
    } else {
      sendEvent('error', {
        status: 502,
        message: `Respons model kosong setelah menjalankan tools (${lastFinishReason || 'NO_TEXT'}).`,
      });
      return;
    }
  }

  if (workspaceState.plan && workspaceState.planTouchedThisTurn && !workspaceState.clarificationEmitted) {
    const rawTasks = Array.isArray(workspaceState.plan.tasks) ? workspaceState.plan.tasks : [];
    const hasFailed =
      workspaceState.plan.status === 'error' || rawTasks.some((t) => t.status === 'failed');
    const hasUnfinished = rawTasks.some(
      (t) => t.status === 'in_progress' || t.status === 'pending'
    );

    if ((hitRoundLimit || needsAutoContinue) && hasUnfinished && !hasFailed) {
      if (workspaceState.plan.status !== 'building') {
        workspaceState.plan = {
          ...workspaceState.plan,
          status: 'building',
          updatedAt: Date.now(),
        };
        sendEvent('workspace_plan', { plan: workspaceState.plan });
      }
    } else {
      const needsFinalize =
        workspaceState.plan.status !== (hasFailed ? 'error' : 'ready') ||
        rawTasks.some((t) => t.status === 'in_progress' || (!hasFailed && t.status === 'pending'));

      if (needsFinalize) {
        const finalizedTasks = rawTasks.map((t) => {
          if (hasFailed) {
            return t.status === 'in_progress' ? { ...t, status: 'failed' } : t;
          }
          return t.status === 'completed' || t.status === 'failed'
            ? t
            : { ...t, status: 'completed' };
        });
        workspaceState.plan = {
          ...workspaceState.plan,
          tasks: finalizedTasks,
          status: hasFailed ? 'error' : 'ready',
          updatedAt: Date.now(),
        };
        sendEvent('workspace_plan', { plan: workspaceState.plan });
      }
    }
  }

  sendEvent('done', {
    model: activeModel,
    finishReason: lastFinishReason || 'STOP',
    isDemo: false,
    ...(needsAutoContinue
      ? {
          needsAutoContinue: true,
          continueReason: limitHitReason || 'unfinished_plan_tasks',
        }
      : {}),
  });
}
