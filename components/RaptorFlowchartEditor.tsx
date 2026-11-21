'use client';

import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Code2,
  Diamond,
  Download,
  GitBranch,
  Hexagon,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Square,
  StepForward,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export type RaptorNodeType =
  | 'start'
  | 'end'
  | 'process'
  | 'input'
  | 'output'
  | 'decision'
  | 'loop'
  | 'call';

export type RaptorNode = {
  id: string;
  type: RaptorNodeType;
  label: string;
  detail?: string;
  yesBranch?: RaptorNode[];
  noBranch?: RaptorNode[];
  loopBody?: RaptorNode[];
};

type LocationRef = {
  parentList: RaptorNode[];
  index: number;
};

const COPY = {
  id: {
    modeCanvas: 'Kanvas RAPTOR',
    modeSource: 'Kode Mermaid / PlantUML',
    paletteLabel: 'Tambah Simbol:',
    symProcess: 'Process',
    symInput: 'Input',
    symOutput: 'Output',
    symDecision: 'Decision (Ya/Tidak)',
    symLoop: 'Loop',
    symCall: 'Sub-Proses',
    presetLabel: 'Templat RAPTOR:',
    presetFeature: 'Alur Fitur & QA',
    presetLogin: 'Validasi Login',
    presetRetry: 'Loop Retry API',
    simulateStart: 'Simulasi Alur',
    simulateStep: 'Langkah Berikutnya',
    simulateReset: 'Reset Simulasi',
    simPickYes: 'Pilih Ya',
    simPickNo: 'Pilih Tidak',
    simFinished: 'Simulasi selesai sampai End.',
    simRunningAt: 'Posisi aktif:',
    exportSvg: 'Unduh SVG',
    inspectorTitle: 'Properti Simbol',
    inspectorHint: 'Klik simbol pada diagram untuk mengubah label atau cabang.',
    labelField: 'Teks / Instruksi Simbol',
    typeField: 'Jenis Simbol RAPTOR',
    detailField: 'Variabel / Catatan Tambahan',
    detailPlaceholder: 'mis. status === 200 atau input user_email',
    branchYes: 'Ya',
    branchNo: 'Tidak',
    loopBodyLabel: 'Isi Loop',
    loopBackLabel: 'Ulangi jika benar',
    insertHere: 'Sisipkan simbol di sini',
    moveUp: 'Naikkan',
    moveDown: 'Turunkan',
    deleteNode: 'Hapus simbol',
    sourceHint:
      'Setiap perubahan di kanvas RAPTOR otomatis sinkron ke kode Mermaid di bawah untuk disimpan ke proyek.',
    plantUmlNotice:
      'Mode PlantUML menampilkan editor kode langsung. Gunakan format Mermaid untuk kanvas RAPTOR interaktif.',
    startLabel: 'Start',
    endLabel: 'End',
  },
  en: {
    modeCanvas: 'RAPTOR Canvas',
    modeSource: 'Mermaid / PlantUML Code',
    paletteLabel: 'Add Symbol:',
    symProcess: 'Process',
    symInput: 'Input',
    symOutput: 'Output',
    symDecision: 'Decision (Yes/No)',
    symLoop: 'Loop',
    symCall: 'Sub-Process',
    presetLabel: 'RAPTOR Presets:',
    presetFeature: 'Feature & QA Flow',
    presetLogin: 'Login Validation',
    presetRetry: 'API Retry Loop',
    simulateStart: 'Run Simulation',
    simulateStep: 'Next Step',
    simulateReset: 'Reset Run',
    simPickYes: 'Take Yes',
    simPickNo: 'Take No',
    simFinished: 'Simulation reached End.',
    simRunningAt: 'Active node:',
    exportSvg: 'Download SVG',
    inspectorTitle: 'Symbol Properties',
    inspectorHint: 'Click any symbol on the flowchart to edit its label or branch.',
    labelField: 'Symbol Instruction / Label',
    typeField: 'RAPTOR Symbol Type',
    detailField: 'Variable / Condition Note',
    detailPlaceholder: 'e.g. status === 200 or read user_email',
    branchYes: 'Yes',
    branchNo: 'No',
    loopBodyLabel: 'Loop Body',
    loopBackLabel: 'Repeat while true',
    insertHere: 'Insert symbol here',
    moveUp: 'Move up',
    moveDown: 'Move down',
    deleteNode: 'Delete symbol',
    sourceHint:
      'Every visual change on the RAPTOR canvas automatically syncs to Mermaid syntax below for project versioning.',
    plantUmlNotice:
      'PlantUML mode edits raw source directly. Switch to Mermaid to use the interactive RAPTOR canvas.',
    startLabel: 'Start',
    endLabel: 'End',
  },
} as const;

let nodeCounter = 100;
function nextNodeId(prefix = 'N') {
  nodeCounter += 1;
  return `${prefix}${nodeCounter}`;
}

export const RAPTOR_PRESETS: Record<'feature' | 'login' | 'retry', RaptorNode[]> = {
  feature: [
    { id: 'START', type: 'start', label: 'Start' },
    { id: 'N1', type: 'input', label: 'Usulan Kebutuhan BA', detail: 'GET BRD & User Story' },
    { id: 'N2', type: 'process', label: 'Desain UI & Implementasi Dev' },
    {
      id: 'N3',
      type: 'decision',
      label: 'Lulus Pengujian QA?',
      detail: 'Test Case Pass Rate == 100%',
      yesBranch: [
        { id: 'N4', type: 'call', label: 'Deploy ke Staging & Verifikasi' },
        { id: 'N5', type: 'output', label: 'Rilis Produksi & Catat Changelog' },
      ],
      noBranch: [
        { id: 'N6', type: 'process', label: 'Buat Tiket Bug & Kembalikan ke Dev' },
      ],
    },
    { id: 'END', type: 'end', label: 'End' },
  ],
  login: [
    { id: 'START', type: 'start', label: 'Start' },
    { id: 'L1', type: 'input', label: 'Input Email & Kata Sandi', detail: 'POST /api/auth/login' },
    { id: 'L2', type: 'call', label: 'Validasi Token & Peran RBAC' },
    {
      id: 'L3',
      type: 'decision',
      label: 'Kredensial Valid?',
      yesBranch: [
        { id: 'L4', type: 'output', label: 'Buka Dashboard Workspace' },
      ],
      noBranch: [
        { id: 'L5', type: 'output', label: 'Tampilkan Pesan Error Login' },
      ],
    },
    { id: 'END', type: 'end', label: 'End' },
  ],
  retry: [
    { id: 'START', type: 'start', label: 'Start' },
    { id: 'R1', type: 'process', label: 'Set attempt = 1', detail: 'max_retry = 3' },
    {
      id: 'R2',
      type: 'loop',
      label: 'attempt <= 3 && !sukses',
      loopBody: [
        { id: 'R3', type: 'call', label: 'Kirim Request Webhook Git' },
        { id: 'R4', type: 'process', label: 'attempt = attempt + 1' },
      ],
    },
    { id: 'R5', type: 'output', label: 'Simpan Status Pengiriman' },
    { id: 'END', type: 'end', label: 'End' },
  ],
};

function sanitizeMermaidLabel(value: string) {
  return value.replace(/["\[\]{}()<>|]/g, '').trim() || 'Step';
}

function formatMermaidNode(node: RaptorNode): string {
  const safeId = node.id.replace(/[^A-Za-z0-9_]/g, '_') || 'N';
  const text = sanitizeMermaidLabel(
    node.detail ? `${node.label}: ${node.detail}` : node.label
  );
  switch (node.type) {
    case 'start':
    case 'end':
      return `${safeId}([${text}])`;
    case 'input':
    case 'output':
      return `${safeId}[/${text}/]`;
    case 'decision':
    case 'loop':
      return `${safeId}{${text}}`;
    case 'call':
      return `${safeId}[[${text}]]`;
    default:
      return `${safeId}[${text}]`;
  }
}

export function raptorNodesToMermaid(nodes: RaptorNode[]): string {
  const lines: string[] = ['flowchart TD'];

  const emitSequence = (seq: RaptorNode[], incomingIds: string[]): string[] => {
    let tails = incomingIds;
    for (const node of seq) {
      const def = formatMermaidNode(node);
      if (tails.length === 0) {
        lines.push(`  ${def}`);
      } else {
        for (const prev of tails) {
          lines.push(`  ${prev} --> ${def}`);
        }
      }

      if (node.type === 'decision') {
        const yesNodes = node.yesBranch || [];
        const noNodes = node.noBranch || [];
        const mergeId = `${node.id}_MERGE`;
        const nextTails: string[] = [];

        if (yesNodes.length > 0) {
          const firstYes = yesNodes[0];
          lines.push(`  ${node.id} -->|Ya| ${formatMermaidNode(firstYes)}`);
          const yesTail = emitSequence(yesNodes.slice(1), [firstYes.id]);
          nextTails.push(...yesTail);
        } else {
          nextTails.push(`${node.id}|Ya|`);
        }

        if (noNodes.length > 0) {
          const firstNo = noNodes[0];
          lines.push(`  ${node.id} -->|Tidak| ${formatMermaidNode(firstNo)}`);
          const noTail = emitSequence(noNodes.slice(1), [firstNo.id]);
          nextTails.push(...noTail);
        } else {
          nextTails.push(`${node.id}|Tidak|`);
        }

        for (const t of nextTails) {
          if (t.endsWith('|Ya|') || t.endsWith('|Tidak|')) {
            const label = t.endsWith('|Ya|') ? 'Ya' : 'Tidak';
            lines.push(`  ${node.id} -->|${label}| ${mergeId}(( ))`);
          } else {
            lines.push(`  ${t} --> ${mergeId}(( ))`);
          }
        }
        tails = [mergeId];
      } else if (node.type === 'loop') {
        const body = node.loopBody || [];
        if (body.length > 0) {
          const firstBody = body[0];
          lines.push(`  ${node.id} -->|Loop| ${formatMermaidNode(firstBody)}`);
          const bodyTail = emitSequence(body.slice(1), [firstBody.id]);
          for (const bt of bodyTail) {
            lines.push(`  ${bt} --> ${node.id}`);
          }
        }
        tails = [node.id];
      } else {
        tails = [node.id];
      }
    }
    return tails;
  };

  emitSequence(nodes, []);
  return lines.join('\n');
}

function detectNodeTypeFromToken(rawId: string, token: string): {
  type: RaptorNodeType;
  label: string;
} {
  const trimmed = token.trim();
  const idClean = rawId.trim();
  if (/^\(\[.*\]\)$/.test(trimmed)) {
    const inner = trimmed.slice(2, -2).trim();
    const lower = inner.toLowerCase();
    return {
      type: lower === 'end' || lower === 'selesai' ? 'end' : 'start',
      label: inner,
    };
  }
  if (/^\[\[.*\]\]$/.test(trimmed)) {
    return { type: 'call', label: trimmed.slice(2, -2).trim() };
  }
  if (/^\[\/.*\/\]$/.test(trimmed)) {
    const inner = trimmed.slice(2, -2).trim();
    const isOut = /output|cetak|tampil|rilis|simpan/i.test(inner);
    return { type: isOut ? 'output' : 'input', label: inner };
  }
  if (/^\{.*\}$/.test(trimmed)) {
    return { type: 'decision', label: trimmed.slice(1, -1).trim() };
  }
  if (/^\[.*\]$/.test(trimmed)) {
    const inner = trimmed.slice(1, -1).trim();
    const lower = inner.toLowerCase();
    if (lower === 'start' || lower === 'mulai') return { type: 'start', label: inner };
    if (lower === 'end' || lower === 'selesai') return { type: 'end', label: inner };
    return { type: 'process', label: inner };
  }
  const lowerId = idClean.toLowerCase();
  if (lowerId === 'start') return { type: 'start', label: 'Start' };
  if (lowerId === 'end') return { type: 'end', label: 'End' };
  return { type: 'process', label: idClean };
}

export function mermaidToRaptorNodes(src: string): RaptorNode[] {
  const lines = src.split(/\r?\n/).map((l) => l.trim());
  const nodeMeta = new Map<string, { type: RaptorNodeType; label: string }>();
  const edges: Array<{ from: string; to: string; edgeLabel: string }> = [];

  const tokenRegex =
    /^([A-Za-z0-9_-]+)(\(\[[^\]]*\]\)|\[\[[^\]]*\]\]|\[\/[^/]*\/\]|\{[^}]*\}|\[[^\]]*\]|\(\(\s*\)\))?\s*--+>?\s*(?:\|([^|]+)\|\s*)?([A-Za-z0-9_-]+)(\(\[[^\]]*\]\)|\[\[[^\]]*\]\]|\[\/[^/]*\/\]|\{[^}]*\}|\[[^\]]*\]|\(\(\s*\)\))?/;

  for (const line of lines) {
    if (!line || line.startsWith('flowchart') || line.startsWith('graph') || line.startsWith('%%')) {
      continue;
    }
    const match = line.match(tokenRegex);
    if (!match) continue;
    const [, fromId, fromShape, edgeLabel, toId, toShape] = match;
    if (fromShape && fromShape !== '(( ))') {
      nodeMeta.set(fromId, detectNodeTypeFromToken(fromId, fromShape));
    } else if (!nodeMeta.has(fromId) && !fromId.endsWith('_MERGE')) {
      nodeMeta.set(fromId, detectNodeTypeFromToken(fromId, ''));
    }
    if (toShape && toShape !== '(( ))') {
      nodeMeta.set(toId, detectNodeTypeFromToken(toId, toShape));
    } else if (!nodeMeta.has(toId) && !toId.endsWith('_MERGE')) {
      nodeMeta.set(toId, detectNodeTypeFromToken(toId, ''));
    }
    edges.push({ from: fromId, to: toId, edgeLabel: (edgeLabel || '').trim() });
  }

  if (edges.length === 0) {
    return RAPTOR_PRESETS.feature;
  }

  // Reconstruct structured RAPTOR tree without infinite loops
  const outgoing = new Map<string, Array<{ to: string; label: string }>>();
  const incomingCount = new Map<string, number>();
  for (const e of edges) {
    if (!outgoing.has(e.from)) outgoing.set(e.from, []);
    outgoing.get(e.from)!.push({ to: e.to, label: e.edgeLabel });
    incomingCount.set(e.to, (incomingCount.get(e.to) || 0) + 1);
    if (!incomingCount.has(e.from)) incomingCount.set(e.from, 0);
  }

  const rootCandidate =
    Array.from(nodeMeta.keys()).find((id) => (incomingCount.get(id) || 0) === 0) ||
    edges[0].from;

  const visited = new Set<string>();

  const buildChain = (startId: string | undefined, stopIds: Set<string>): RaptorNode[] => {
    const chain: RaptorNode[] = [];
    let current = startId;
    while (current && !stopIds.has(current) && !visited.has(current)) {
      if (current.endsWith('_MERGE')) {
        const nextEdges = outgoing.get(current) || [];
        current = nextEdges[0]?.to;
        continue;
      }
      visited.add(current);
      const meta = nodeMeta.get(current) || { type: 'process', label: current };
      const outs = outgoing.get(current) || [];

      if (meta.type === 'decision' && outs.length >= 1) {
        const yesEdge =
          outs.find((o) => /^(ya|yes|true|1|ok)$/i.test(o.label)) || outs[0];
        const noEdge =
          outs.find((o) => o !== yesEdge && /^(tidak|no|false|0)$/i.test(o.label)) ||
          outs[1];

        const mergeTarget = Array.from(nodeMeta.keys()).find((k) =>
          k.startsWith(`${current}_MERGE`)
        ) || `${current}_MERGE`;
        const branchStops = new Set(stopIds);
        branchStops.add(mergeTarget);

        const yesNodes = yesEdge ? buildChain(yesEdge.to, branchStops) : [];
        const noNodes = noEdge ? buildChain(noEdge.to, branchStops) : [];

        chain.push({
          id: current,
          type: 'decision',
          label: meta.label,
          yesBranch: yesNodes,
          noBranch: noNodes,
        });

        // Continue after merge if a merge node exists in outgoing
        const afterMerge = edges.find((e) => e.from === mergeTarget)?.to;
        current = afterMerge;
        continue;
      }

      if (outs.some((o) => /loop/i.test(o.label))) {
        const loopEdge = outs.find((o) => /loop/i.test(o.label))!;
        const exitEdge = outs.find((o) => o !== loopEdge);
        const loopStops = new Set(stopIds);
        loopStops.add(current);
        const body = buildChain(loopEdge.to, loopStops);
        chain.push({
          id: current,
          type: 'loop',
          label: meta.label,
          loopBody: body,
        });
        current = exitEdge?.to;
        continue;
      }

      chain.push({
        id: current,
        type: meta.type,
        label: meta.label,
      });
      current = outs[0]?.to;
    }
    return chain;
  };

  const built = buildChain(rootCandidate, new Set());
  if (built.length === 0) return RAPTOR_PRESETS.feature;
  const hasStart = built[0]?.type === 'start';
  const hasEnd = built[built.length - 1]?.type === 'end';
  return [
    ...(hasStart ? [] : [{ id: 'START', type: 'start' as const, label: 'Start' }]),
    ...built,
    ...(hasEnd ? [] : [{ id: 'END', type: 'end' as const, label: 'End' }]),
  ];
}

function findNodeLocation(
  list: RaptorNode[],
  targetId: string
): LocationRef | null {
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (item.id === targetId) return { parentList: list, index: i };
    if (item.yesBranch) {
      const found = findNodeLocation(item.yesBranch, targetId);
      if (found) return found;
    }
    if (item.noBranch) {
      const found = findNodeLocation(item.noBranch, targetId);
      if (found) return found;
    }
    if (item.loopBody) {
      const found = findNodeLocation(item.loopBody, targetId);
      if (found) return found;
    }
  }
  return null;
}

function cloneTree(nodes: RaptorNode[]): RaptorNode[] {
  return nodes.map((n) => ({
    ...n,
    yesBranch: n.yesBranch ? cloneTree(n.yesBranch) : undefined,
    noBranch: n.noBranch ? cloneTree(n.noBranch) : undefined,
    loopBody: n.loopBody ? cloneTree(n.loopBody) : undefined,
  }));
}

function flattenSequence(nodes: RaptorNode[]): string[] {
  const order: string[] = [];
  for (const n of nodes) {
    order.push(n.id);
  }
  return order;
}

export function RaptorFlowchartEditor({
  source,
  onChangeSource,
  diagramKind,
  title,
  lang,
}: {
  source: string;
  onChangeSource: (next: string) => void;
  diagramKind: 'mermaid' | 'plantuml';
  title: string;
  lang: 'id' | 'en';
}) {
  const t = COPY[lang];
  const [editorMode, setEditorMode] = useState<'raptor' | 'source'>('raptor');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('');
  const [zoom, setZoom] = useState(1);

  // Simulation state
  const [simActiveId, setSimActiveId] = useState<string | null>(null);
  const [simTrace, setSimTrace] = useState<string[]>([]);
  const [simDone, setSimDone] = useState(false);

  const nodes = useMemo(() => {
    if (diagramKind === 'plantuml') return RAPTOR_PRESETS.feature;
    return mermaidToRaptorNodes(source);
  }, [source, diagramKind]);

  const commitTree = (nextTree: RaptorNode[]) => {
    onChangeSource(raptorNodesToMermaid(nextTree));
  };

  const selectedLocation = useMemo(() => {
    if (!selectedNodeId) return null;
    return findNodeLocation(nodes, selectedNodeId);
  }, [nodes, selectedNodeId]);

  const selectedNode = selectedLocation
    ? selectedLocation.parentList[selectedLocation.index]
    : null;

  const insertSymbol = (
    type: RaptorNodeType,
    targetPath?: { parentId?: string; branch?: 'yes' | 'no' | 'loop'; index?: number }
  ) => {
    const copy = cloneTree(nodes);
    const defaultLabels: Record<RaptorNodeType, string> = {
      start: t.startLabel,
      end: t.endLabel,
      process: lang === 'id' ? 'Proses Data' : 'Process Step',
      input: lang === 'id' ? 'Input Data Pengguna' : 'Get User Input',
      output: lang === 'id' ? 'Tampilkan Output' : 'Display Output',
      decision: lang === 'id' ? 'Kondisi Terpenuhi?' : 'Condition Met?',
      loop: lang === 'id' ? 'Ulangi Selama True' : 'Loop While True',
      call: lang === 'id' ? 'Panggil Sub-Proses' : 'Call Sub-Process',
    };
    const newNode: RaptorNode = {
      id: nextNodeId(),
      type,
      label: defaultLabels[type],
      ...(type === 'decision' ? { yesBranch: [], noBranch: [] } : {}),
      ...(type === 'loop' ? { loopBody: [] } : {}),
    };

    if (targetPath?.parentId && targetPath.branch) {
      const loc = findNodeLocation(copy, targetPath.parentId);
      if (loc) {
        const host = loc.parentList[loc.index];
        const arr =
          targetPath.branch === 'yes'
            ? (host.yesBranch ||= [])
            : targetPath.branch === 'no'
            ? (host.noBranch ||= [])
            : (host.loopBody ||= []);
        const idx = targetPath.index ?? arr.length;
        arr.splice(idx, 0, newNode);
        commitTree(copy);
        setSelectedNodeId(newNode.id);
        return;
      }
    }

    const insertAt =
      typeof targetPath?.index === 'number'
        ? targetPath.index
        : selectedLocation && selectedLocation.parentList === nodes
        ? Math.min(selectedLocation.index + 1, Math.max(copy.length - 1, 1))
        : Math.max(copy.length - 1, 1);

    copy.splice(insertAt, 0, newNode);
    commitTree(copy);
    setSelectedNodeId(newNode.id);
  };

  const updateSelectedNode = (patch: Partial<RaptorNode>) => {
    if (!selectedNodeId) return;
    const copy = cloneTree(nodes);
    const loc = findNodeLocation(copy, selectedNodeId);
    if (!loc) return;
    const current = loc.parentList[loc.index];
    const nextType = patch.type ?? current.type;
    loc.parentList[loc.index] = {
      ...current,
      ...patch,
      yesBranch:
        nextType === 'decision'
          ? current.yesBranch || []
          : undefined,
      noBranch:
        nextType === 'decision'
          ? current.noBranch || []
          : undefined,
      loopBody:
        nextType === 'loop' ? current.loopBody || [] : undefined,
    };
    commitTree(copy);
  };

  const moveNode = (direction: -1 | 1) => {
    if (!selectedNodeId) return;
    const copy = cloneTree(nodes);
    const loc = findNodeLocation(copy, selectedNodeId);
    if (!loc) return;
    const targetIdx = loc.index + direction;
    if (targetIdx < 0 || targetIdx >= loc.parentList.length) return;
    const [item] = loc.parentList.splice(loc.index, 1);
    loc.parentList.splice(targetIdx, 0, item);
    commitTree(copy);
  };

  const removeSelectedNode = () => {
    if (!selectedNodeId) return;
    const copy = cloneTree(nodes);
    const loc = findNodeLocation(copy, selectedNodeId);
    if (!loc) return;
    const node = loc.parentList[loc.index];
    if (node.type === 'start' || node.type === 'end') return;
    loc.parentList.splice(loc.index, 1);
    commitTree(copy);
    setSelectedNodeId('');
  };

  // Interactive RAPTOR simulation helper
  const simNode = useMemo(() => {
    if (!simActiveId) return null;
    const loc = findNodeLocation(nodes, simActiveId);
    return loc ? loc.parentList[loc.index] : null;
  }, [nodes, simActiveId]);

  const startSimulation = () => {
    const first = nodes[0];
    if (!first) return;
    setSimActiveId(first.id);
    setSimTrace([first.label]);
    setSimDone(false);
  };

  const resetSimulation = () => {
    setSimActiveId(null);
    setSimTrace([]);
    setSimDone(false);
  };

  const findNextAfterNode = (
    list: RaptorNode[],
    targetId: string,
    continuationId: string | null
  ): { found: boolean; nextId: string | null } => {
    for (let i = 0; i < list.length; i += 1) {
      const n = list[i];
      const nextSibling = list[i + 1]?.id ?? continuationId;
      if (n.id === targetId) {
        return { found: true, nextId: nextSibling };
      }
      if (n.yesBranch) {
        const res = findNextAfterNode(n.yesBranch, targetId, nextSibling);
        if (res.found) return res;
      }
      if (n.noBranch) {
        const res = findNextAfterNode(n.noBranch, targetId, nextSibling);
        if (res.found) return res;
      }
      if (n.loopBody) {
        const res = findNextAfterNode(n.loopBody, targetId, n.id);
        if (res.found) return res;
      }
    }
    return { found: false, nextId: null };
  };

  const stepSimulation = (choice?: 'yes' | 'no') => {
    if (!simActiveId || !simNode) return;
    let nextId: string | null = null;

    if (simNode.type === 'decision') {
      const branch = choice === 'no' ? simNode.noBranch : simNode.yesBranch;
      if (branch && branch.length > 0) {
        nextId = branch[0].id;
      } else {
        nextId = findNextAfterNode(nodes, simNode.id, null).nextId;
      }
    } else if (simNode.type === 'loop') {
      if (choice === 'yes' && simNode.loopBody && simNode.loopBody.length > 0) {
        nextId = simNode.loopBody[0].id;
      } else {
        nextId = findNextAfterNode(nodes, simNode.id, null).nextId;
      }
    } else {
      nextId = findNextAfterNode(nodes, simNode.id, null).nextId;
    }

    if (!nextId) {
      setSimDone(true);
      setSimActiveId(null);
      return;
    }

    const nextLoc = findNodeLocation(nodes, nextId);
    const nextObj = nextLoc ? nextLoc.parentList[nextLoc.index] : null;
    setSimActiveId(nextId);
    if (nextObj) {
      setSimTrace((prev) => [...prev, nextObj.label]);
      if (nextObj.type === 'end') {
        setSimDone(true);
      }
    }
  };

  const exportDiagramSvg = () => {
    const cleanTitle = (title || 'flowboard-raptor').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
    const lines = flattenSequence(nodes);
    const height = Math.max(240, lines.length * 88 + 60);
    const svgParts = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${height}" viewBox="0 0 640 ${height}" font-family="system-ui, -apple-system, sans-serif">`,
      `<rect width="640" height="${height}" fill="#F8F9FB" />`,
    ];
    nodes.forEach((n, idx) => {
      const y = 30 + idx * 84;
      const esc = (s: string) =>
        s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      if (n.type === 'start' || n.type === 'end') {
        svgParts.push(
          `<rect x="230" y="${y}" width="180" height="44" rx="22" fill="#ECFDF5" stroke="#059669" stroke-width="2" />`
        );
      } else if (n.type === 'decision') {
        svgParts.push(
          `<polygon points="320,${y - 4} 440,${y + 24} 320,${y + 52} 200,${y + 24}" fill="#EEF2FF" stroke="#4F46E5" stroke-width="2" />`
        );
      } else if (n.type === 'input' || n.type === 'output') {
        svgParts.push(
          `<polygon points="210,${y} 450,${y} 430,${y + 44} 190,${y + 44}" fill="#F0F9FF" stroke="#0284C7" stroke-width="2" />`
        );
      } else {
        svgParts.push(
          `<rect x="200" y="${y}" width="240" height="44" rx="6" fill="#FFFFFF" stroke="#334155" stroke-width="2" />`
        );
      }
      svgParts.push(
        `<text x="320" y="${y + 27}" text-anchor="middle" font-size="13" font-weight="600" fill="#0F172A">${esc(n.label)}</text>`
      );
      if (idx < nodes.length - 1) {
        svgParts.push(
          `<line x1="320" y1="${y + 48}" x2="320" y2="${y + 82}" stroke="#64748B" stroke-width="2" />`
        );
      }
    });
    svgParts.push('</svg>');
    const blob = new Blob([svgParts.join('')], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${cleanTitle}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Recursive RAPTOR Shape Renderer
  const renderSymbolNode = (
    node: RaptorNode,
    parentId?: string,
    branch?: 'yes' | 'no' | 'loop'
  ) => {
    const isSelected = selectedNodeId === node.id;
    const isSimActive = simActiveId === node.id;
    const ringClass = isSimActive
      ? 'ring-3 ring-emerald-500 ring-offset-2'
      : isSelected
      ? 'ring-3 ring-indigo-500 ring-offset-2'
      : '';

    const shapeCard = () => {
      if (node.type === 'start' || node.type === 'end') {
        return (
          <button
            type="button"
            onClick={() => setSelectedNodeId(node.id)}
            className={`min-w-[148px] rounded-full border-2 px-6 py-2 text-center text-xs font-semibold transition ${
              node.type === 'start'
                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                : 'border-slate-700 bg-slate-900 text-white'
            } ${ringClass}`}
          >
            {node.label}
          </button>
        );
      }

      if (node.type === 'input' || node.type === 'output') {
        return (
          <button
            type="button"
            onClick={() => setSelectedNodeId(node.id)}
            className={`group relative w-[230px] text-left transition ${ringClass} rounded-md`}
          >
            <div
              className={`border-2 px-5 py-2.5 text-center ${
                node.type === 'input'
                  ? 'border-sky-600 bg-sky-50 text-sky-950'
                  : 'border-amber-600 bg-amber-50 text-amber-950'
              }`}
              style={{ transform: 'skewX(-12deg)' }}
            >
              <div style={{ transform: 'skewX(12deg)' }}>
                <span className="block font-mono text-[10px] font-semibold uppercase tracking-wide opacity-70">
                  {node.type === 'input' ? 'INPUT' : 'OUTPUT'}
                </span>
                <span className="block text-xs font-semibold leading-snug">{node.label}</span>
                {node.detail && (
                  <span className="mt-0.5 block font-mono text-[10px] opacity-75">
                    {node.detail}
                  </span>
                )}
              </div>
            </div>
          </button>
        );
      }

      if (node.type === 'call') {
        return (
          <button
            type="button"
            onClick={() => setSelectedNodeId(node.id)}
            className={`relative w-[236px] rounded-md border-2 border-indigo-600 bg-white px-5 py-2.5 text-center transition hover:bg-indigo-50/40 ${ringClass}`}
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-2 w-px bg-indigo-300"
            />
            <span
              aria-hidden="true"
              className="absolute inset-y-0 right-2 w-px bg-indigo-300"
            />
            <span className="block font-mono text-[10px] font-semibold uppercase text-indigo-600">
              CALL
            </span>
            <span className="block text-xs font-semibold text-slate-900">{node.label}</span>
          </button>
        );
      }

      if (node.type === 'decision') {
        const yesList = node.yesBranch || [];
        const noList = node.noBranch || [];
        return (
          <div className="flex flex-col items-center">
            {/* True SVG Rhombus / Diamond */}
            <button
              type="button"
              onClick={() => setSelectedNodeId(node.id)}
              className={`relative flex h-[108px] w-[224px] items-center justify-center focus-visible:outline-none ${ringClass} rounded-xl`}
            >
              <svg
                viewBox="0 0 224 108"
                className="absolute inset-0 h-full w-full drop-shadow-2xs"
                aria-hidden="true"
              >
                <polygon
                  points="112,3 220,54 112,105 4,54"
                  fill="#EEF2FF"
                  stroke="#4F46E5"
                  strokeWidth="2.2"
                />
              </svg>
              <div className="relative z-10 max-w-[140px] px-2 text-center">
                <span className="block text-[11px] font-semibold leading-tight text-indigo-950">
                  {node.label}
                </span>
                {node.detail && (
                  <span className="mt-0.5 block truncate font-mono text-[9px] text-indigo-700">
                    {node.detail}
                  </span>
                )}
              </div>
            </button>

            {/* Branching Split Connector */}
            <div className="relative mt-0.5 grid w-full min-w-[440px] grid-cols-2 gap-6 pt-6">
              {/* Horizontal Top Split Bar */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/4 right-1/4 top-0 h-6 border-t-2 border-l-2 border-r-2 border-slate-400"
              />
              {/* Left Arm: YES */}
              <div className="flex flex-col items-center">
                <span className="mb-2 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700">
                  {t.branchYes}
                </span>
                <div className="flex flex-col items-center">
                  {yesList.map((child, cIdx) => (
                    <div key={child.id} className="flex flex-col items-center">
                      {renderSymbolNode(child, node.id, 'yes')}
                      <ConnectorInsertButton
                        label={t.insertHere}
                        onClick={() =>
                          insertSymbol('process', {
                            parentId: node.id,
                            branch: 'yes',
                            index: cIdx + 1,
                          })
                        }
                      />
                    </div>
                  ))}
                  {yesList.length === 0 && (
                    <ConnectorInsertButton
                      label={t.insertHere}
                      onClick={() =>
                        insertSymbol('process', {
                          parentId: node.id,
                          branch: 'yes',
                          index: 0,
                        })
                      }
                    />
                  )}
                </div>
              </div>

              {/* Right Arm: NO */}
              <div className="flex flex-col items-center">
                <span className="mb-2 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-700">
                  {t.branchNo}
                </span>
                <div className="flex flex-col items-center">
                  {noList.map((child, cIdx) => (
                    <div key={child.id} className="flex flex-col items-center">
                      {renderSymbolNode(child, node.id, 'no')}
                      <ConnectorInsertButton
                        label={t.insertHere}
                        onClick={() =>
                          insertSymbol('process', {
                            parentId: node.id,
                            branch: 'no',
                            index: cIdx + 1,
                          })
                        }
                      />
                    </div>
                  ))}
                  {noList.length === 0 && (
                    <ConnectorInsertButton
                      label={t.insertHere}
                      onClick={() =>
                        insertSymbol('process', {
                          parentId: node.id,
                          branch: 'no',
                          index: 0,
                        })
                      }
                    />
                  )}
                </div>
              </div>

              {/* Merge Bar at Bottom */}
              <div
                aria-hidden="true"
                className="pointer-events-none col-span-2 mx-auto h-4 w-1/2 border-b-2 border-l-2 border-r-2 border-slate-400"
              />
            </div>
          </div>
        );
      }

      if (node.type === 'loop') {
        const body = node.loopBody || [];
        return (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-violet-300 bg-violet-50/40 px-6 py-4">
            <button
              type="button"
              onClick={() => setSelectedNodeId(node.id)}
              className={`relative flex h-[76px] w-[220px] items-center justify-center ${ringClass} rounded-lg`}
            >
              <svg viewBox="0 0 220 76" className="absolute inset-0 h-full w-full" aria-hidden="true">
                <polygon
                  points="24,3 196,3 216,38 196,73 24,73 4,38"
                  fill="#F5F3FF"
                  stroke="#7C3AED"
                  strokeWidth="2.2"
                />
              </svg>
              <div className="relative z-10 px-4 text-center">
                <span className="block font-mono text-[9px] font-semibold uppercase text-violet-700">
                  LOOP
                </span>
                <span className="block text-xs font-semibold text-violet-950">{node.label}</span>
              </div>
            </button>

            <span className="mt-2 font-mono text-[10px] font-semibold text-violet-700">
              {t.loopBodyLabel}
            </span>

            <div className="mt-1 flex flex-col items-center">
              {body.map((child, bIdx) => (
                <div key={child.id} className="flex flex-col items-center">
                  {renderSymbolNode(child, node.id, 'loop')}
                  <ConnectorInsertButton
                    label={t.insertHere}
                    onClick={() =>
                      insertSymbol('process', {
                        parentId: node.id,
                        branch: 'loop',
                        index: bIdx + 1,
                      })
                    }
                  />
                </div>
              ))}
              {body.length === 0 && (
                <ConnectorInsertButton
                  label={t.insertHere}
                  onClick={() =>
                    insertSymbol('process', {
                      parentId: node.id,
                      branch: 'loop',
                      index: 0,
                    })
                  }
                />
              )}
            </div>

            <span className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-violet-700">
              <RotateCcw className="h-3 w-3" />
              {t.loopBackLabel}
            </span>
          </div>
        );
      }

      // Default: Process rectangle
      return (
        <button
          type="button"
          onClick={() => setSelectedNodeId(node.id)}
          className={`w-[228px] rounded-md border-2 border-slate-700 bg-white px-4 py-2.5 text-center transition hover:border-indigo-600 ${ringClass}`}
        >
          <span className="block text-xs font-semibold text-slate-900">{node.label}</span>
          {node.detail && (
            <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-500">
              {node.detail}
            </span>
          )}
        </button>
      );
    };

    return (
      <div
        key={node.id}
        data-parent={parentId || 'root'}
        data-branch={branch || 'main'}
        className="flex flex-col items-center"
      >
        {shapeCard()}
      </div>
    );
  };

  return (
    <div className="mt-4 space-y-4">
      {/* Toolbar: Mode Switch + Symbol Palette + Simulation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setEditorMode('raptor')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold whitespace-nowrap ${
              editorMode === 'raptor'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t.modeCanvas}</span>
          </button>
          <button
            type="button"
            onClick={() => setEditorMode('source')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold whitespace-nowrap ${
              editorMode === 'source'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>{t.modeSource}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {diagramKind === 'mermaid' && editorMode === 'raptor' && (
            <>
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white text-xs">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.1).toFixed(2)))}
                  aria-label="Zoom out"
                  className="px-2 py-1.5 text-slate-600 hover:text-slate-900"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="border-x border-slate-200 px-2 font-mono text-[11px] tabular-nums text-slate-700">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.25, +(z + 0.1).toFixed(2)))}
                  aria-label="Zoom in"
                  className="px-2 py-1.5 text-slate-600 hover:text-slate-900"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>

              {!simActiveId && !simDone ? (
                <button
                  type="button"
                  onClick={startSimulation}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{t.simulateStart}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={resetSimulation}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.simulateReset}</span>
                </button>
              )}

              <button
                type="button"
                onClick={exportDiagramSvg}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.exportSvg}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {diagramKind === 'plantuml' && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          {t.plantUmlNotice}
        </p>
      )}

      {editorMode === 'raptor' && diagramKind === 'mermaid' ? (
        <>
          {/* RAPTOR Symbol Palette + Presets */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-slate-500">
                {t.paletteLabel}
              </span>
              {[
                { type: 'process' as const, label: t.symProcess, Icon: Square },
                { type: 'input' as const, label: t.symInput, Icon: GitBranch },
                { type: 'output' as const, label: t.symOutput, Icon: GitBranch },
                { type: 'decision' as const, label: t.symDecision, Icon: Diamond },
                { type: 'loop' as const, label: t.symLoop, Icon: Hexagon },
                { type: 'call' as const, label: t.symCall, Icon: Layers },
              ].map(({ type, label, Icon }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => insertSymbol(type)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Icon className="h-3.5 w-3.5 text-indigo-600" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500">{t.presetLabel}</span>
              {(
                [
                  ['feature', t.presetFeature],
                  ['login', t.presetLogin],
                  ['retry', t.presetRetry],
                ] as const
              ).map(([presetKey, label]) => (
                <button
                  key={presetKey}
                  type="button"
                  onClick={() => {
                    commitTree(cloneTree(RAPTOR_PRESETS[presetKey]));
                    setSelectedNodeId('');
                    resetSimulation();
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-600"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Simulation Execution Banner */}
          {(simActiveId || simDone) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-emerald-950">
                  {simDone ? (
                    t.simFinished
                  ) : (
                    <>
                      {t.simRunningAt}{' '}
                      <span className="underline">{simNode?.label}</span>
                    </>
                  )}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-emerald-800">
                  {simTrace.join(' → ')}
                </p>
              </div>
              {!simDone && simNode && (
                <div className="flex items-center gap-2">
                  {simNode.type === 'decision' || simNode.type === 'loop' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => stepSimulation('yes')}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                      >
                        {t.simPickYes}
                      </button>
                      <button
                        type="button"
                        onClick={() => stepSimulation('no')}
                        className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        {t.simPickNo}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => stepSimulation()}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                    >
                      <StepForward className="h-3.5 w-3.5" />
                      <span>{t.simulateStep}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Split Canvas + Node Inspector */}
          <div className="grid gap-4 xl:grid-cols-[1fr_270px]">
            {/* Visual RAPTOR Flowchart Canvas */}
            <div className="overflow-auto rounded-xl border border-slate-200 bg-[#F8F9FB] p-6">
              <div
                className="mx-auto flex min-w-max flex-col items-center transition-transform origin-top"
                style={{ transform: `scale(${zoom})` }}
              >
                {nodes.map((node, index) => (
                  <div key={node.id} className="flex flex-col items-center">
                    {renderSymbolNode(node)}
                    {index < nodes.length - 1 && (
                      <ConnectorInsertButton
                        label={t.insertHere}
                        onClick={() => insertSymbol('process', { index: index + 1 })}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Symbol Inspector */}
            <aside className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="font-display text-xs font-semibold text-slate-900">
                {t.inspectorTitle}
              </h3>

              {selectedNode ? (
                <div className="mt-3 space-y-3">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    {t.labelField}
                    <input
                      value={selectedNode.label}
                      onChange={(e) => updateSelectedNode({ label: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-normal outline-none focus:border-indigo-500"
                    />
                  </label>

                  {selectedNode.type !== 'start' && selectedNode.type !== 'end' && (
                    <>
                      <label className="block text-[11px] font-semibold text-slate-700">
                        {t.typeField}
                        <select
                          value={selectedNode.type}
                          onChange={(e) =>
                            updateSelectedNode({ type: e.target.value as RaptorNodeType })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-normal"
                        >
                          <option value="process">{t.symProcess}</option>
                          <option value="input">{t.symInput}</option>
                          <option value="output">{t.symOutput}</option>
                          <option value="decision">{t.symDecision}</option>
                          <option value="loop">{t.symLoop}</option>
                          <option value="call">{t.symCall}</option>
                        </select>
                      </label>

                      <label className="block text-[11px] font-semibold text-slate-700">
                        {t.detailField}
                        <input
                          value={selectedNode.detail || ''}
                          placeholder={t.detailPlaceholder}
                          onChange={(e) => updateSelectedNode({ detail: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-[11px] font-normal outline-none focus:border-indigo-500"
                        />
                      </label>

                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => moveNode(-1)}
                          title={t.moveUp}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveNode(1)}
                          title={t.moveDown}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={removeSelectedNode}
                          title={t.deleteNode}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-rose-200 py-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-xs leading-relaxed text-slate-500">
                  {t.inspectorHint}
                </p>
              )}
            </aside>
          </div>
        </>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">{t.sourceHint}</p>
          <textarea
            value={source}
            onChange={(e) => onChangeSource(e.target.value)}
            rows={12}
            className="w-full rounded-lg border border-slate-200 px-3.5 py-3 font-mono text-xs leading-relaxed outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
          />
        </div>
      )}
    </div>
  );
}

function ConnectorInsertButton({
  onClick,
  label,
}: {
  onClick: () => void;
  label: string;
}) {
  return (
    <div className="group relative flex h-10 flex-col items-center justify-center">
      <div className="h-full w-0.5 bg-slate-400" aria-hidden="true" />
      <div
        aria-hidden="true"
        className="absolute bottom-0 h-0 w-0 border-l-4 border-r-4 border-t-5 border-l-transparent border-r-transparent border-t-slate-400"
      />
      <button
        type="button"
        onClick={onClick}
        title={label}
        aria-label={label}
        className="absolute flex h-5 w-5 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-500 shadow-2xs transition hover:scale-110 hover:border-indigo-500 hover:bg-indigo-600 hover:text-white"
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  );
}
