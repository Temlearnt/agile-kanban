import { randomUUID } from 'node:crypto';
import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { can } from '../../../lib/permissions';

const projectKeyIsValid = (key: string) => /^[a-z0-9][a-z0-9-]{0,79}$/.test(key);
const docTypes = new Set(['brd', 'srs', 'user_story', 'test_plan', 'adr', 'runbook']);
const docTemplates: Record<string, string> = {
  brd: '# Business Requirements Document\n\n## Latar belakang\n\n## Tujuan\n\n## Ruang lingkup\n\n## Pemangku kepentingan\n\n## Kebutuhan bisnis\n\n## Risiko dan asumsi\n',
  srs: '# Software Requirements Specification\n\n## Tujuan\n\n## Aktor\n\n## Kebutuhan fungsional\n\n## Kebutuhan non-fungsional\n\n## Antarmuka\n\n## Batasan\n',
  user_story: '# User Story\n\nSebagai [peran], saya ingin [kebutuhan], agar [manfaat].\n\n## Acceptance Criteria\n- [ ] Given ... When ... Then ...\n\n## Catatan\n',
  test_plan: '# Test Plan\n\n## Tujuan\n\n## Cakupan\n\n## Lingkungan\n\n## Skenario\n\n## Kriteria lulus\n',
  adr: '# ADR: [Judul keputusan]\n\n- Status: diusulkan\n- Tanggal: [YYYY-MM-DD]\n\n## Konteks\n\n## Keputusan\n\n## Konsekuensi\n',
  runbook: '# Runbook\n\n## Tujuan\n\n## Prasyarat\n\n## Langkah operasional\n\n## Verifikasi\n\n## Rollback\n',
};

async function maySeeVisibility(auth: { userId: string; email: string }, project: string, visibility: string) {
  if (visibility === 'confidential') return can(auth, project, 'security.manage');
  if (visibility === 'shared') return (await can(auth, project, 'item.view_shared')) || can(auth, project, 'item.view_internal');
  return can(auth, project, 'item.view_internal');
}

export async function GET(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  const reqUrl = new URL(request.url);
  const project = reqUrl.searchParams.get('project') || '';
  const docId = reqUrl.searchParams.get('docId') || '';
  if (!projectKeyIsValid(project)) return json({ error: 'Project key tidak valid.' }, 400);
  const [projectRow] = await sql`SELECT project_key, name FROM flowboard_projects WHERE project_key = ${project}`;
  if (!projectRow) return json({ error: 'Proyek tidak ditemukan.' }, 404);
  const canSeeProject = await can(authenticated.auth, project, 'item.view_internal') || await can(authenticated.auth, project, 'item.view_shared');
  if (!canSeeProject) return json({ error: 'Anda tidak memiliki akses ke proyek ini.' }, 404);

  if (docId) {
    const [docRow] = await sql`SELECT id, visibility FROM flowboard_documents WHERE project_key = ${project} AND id = ${docId}`;
    if (!docRow || !(await maySeeVisibility(authenticated.auth, project, docRow.visibility))) {
      return json({ error: 'Dokumen tidak ditemukan.' }, 404);
    }
    const versions = await sql`
      SELECT version, content, created_by, created_at
      FROM flowboard_document_versions
      WHERE document_id = ${docId}
      ORDER BY version DESC LIMIT 20
    `;
    let docComments: Array<Record<string, unknown>> = [];
    try {
      docComments = await sql`
        SELECT id, document_id, block_hint, body, author_email, resolved_at, created_at
        FROM flowboard_doc_comments
        WHERE project_key = ${project} AND document_id = ${docId}
        ORDER BY created_at DESC LIMIT 60
      `;
    } catch {
      docComments = [];
    }
    return json({ versions, docComments });
  }

  const [documents, diagrams] = await Promise.all([
    sql`SELECT document.id, document.title, document.type, document.status, document.current_version, document.visibility, document.owner_user_id, document.updated_at, version.content
      FROM flowboard_documents document LEFT JOIN flowboard_document_versions version ON version.document_id = document.id AND version.version = document.current_version
      WHERE document.project_key = ${project} ORDER BY document.updated_at DESC`,
    sql`SELECT id, title, kind, source, version, visibility, created_by, updated_at FROM flowboard_diagrams WHERE project_key = ${project} ORDER BY updated_at DESC`,
  ]);
  const visibleDocuments = [];
  for (const document of documents) if (await maySeeVisibility(authenticated.auth, project, document.visibility)) visibleDocuments.push(document);
  const visibleDiagrams = [];
  for (const diagram of diagrams) if (await maySeeVisibility(authenticated.auth, project, diagram.visibility)) visibleDiagrams.push(diagram);
  return json({ project: projectRow, documents: visibleDocuments, diagrams: visibleDiagrams, templates: Object.keys(docTemplates) });
}

export async function POST(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const project = typeof body.project === 'string' ? body.project : '';
  const kind = body.kind;
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const visibility = body.visibility === 'shared' || body.visibility === 'confidential' ? body.visibility : 'internal';
  if (!projectKeyIsValid(project) || title.length < 1 || title.length > 180) return json({ error: 'Project atau judul tidak valid (1–180 karakter).' }, 400);
  if (visibility === 'confidential' && !await can(authenticated.auth, project, 'security.manage')) return json({ error: 'Hanya Security, Pengelola, atau Pemilik yang dapat membuat konten confidential.' }, 403);
  if (kind === 'doc_comment') {
    const documentId = typeof body.documentId === 'string' ? body.documentId : '';
    const blockHint = typeof body.blockHint === 'string' ? body.blockHint.trim().slice(0, 120) : '';
    const commentBody = typeof body.commentBody === 'string' ? body.commentBody.trim().slice(0, 3000) : '';
    if (!documentId || !commentBody) return json({ error: 'Dokumen dan isi catatan wajib diisi.' }, 400);
    const [docRow] = await sql`SELECT id, visibility FROM flowboard_documents WHERE project_key = ${project} AND id = ${documentId}`;
    if (!docRow || !(await maySeeVisibility(authenticated.auth, project, docRow.visibility))) {
      return json({ error: 'Dokumen tidak ditemukan.' }, 404);
    }
    if (!(await can(authenticated.auth, project, 'item.comment'))) {
      return json({ error: 'Anda tidak memiliki izin memberi komentar dokumen.' }, 403);
    }
    try {
      const [comment] = await sql`
        INSERT INTO flowboard_doc_comments (id, project_key, document_id, block_hint, body, author_user_id, author_email)
        VALUES (${randomUUID()}, ${project}, ${documentId}, ${blockHint}, ${commentBody}, ${authenticated.auth.userId}, ${authenticated.auth.email})
        RETURNING *
      `;
      return json({ comment }, 201);
    } catch {
      return json({ error: 'Komentar dokumen memerlukan migration 011_enterprise_features.sql.' }, 503);
    }
  }
  if (kind === 'document') {
    const type = typeof body.type === 'string' ? body.type : '';
    if (!docTypes.has(type)) return json({ error: 'Tipe dokumen tidak didukung.' }, 400);
    if (!await can(authenticated.auth, project, 'doc.create')) return json({ error: 'Anda tidak memiliki izin membuat dokumen.' }, 403);
    const content = typeof body.content === 'string' && body.content.trim() ? body.content : docTemplates[type];
    if (content.length > 100_000) return json({ error: 'Dokumen maksimal 100 KB.' }, 413);
    const id = randomUUID();
    await sql!.transaction([
      sql!`INSERT INTO flowboard_documents (id, project_key, title, type, owner_user_id, visibility) VALUES (${id}, ${project}, ${title}, ${type}, ${authenticated.auth.userId}, ${visibility})`,
      sql!`INSERT INTO flowboard_document_versions (document_id, version, content, created_by) VALUES (${id}, 1, ${content}, ${authenticated.auth.userId})`,
      sql!`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${authenticated.auth.userId}, ${project}, 'document.created', 'document', ${id})`,
    ]);
    return json({ ok: true, document: { id, title, type, content, status: 'draft', current_version: 1, visibility } }, 201);
  }
  if (kind === 'diagram') {
    if (!await can(authenticated.auth, project, 'diagram.edit')) return json({ error: 'Anda tidak memiliki izin mengubah diagram.' }, 403);
    const diagramKind = body.diagramKind === 'plantuml' ? 'plantuml' : body.diagramKind === 'mermaid' ? 'mermaid' : null;
    const source = typeof body.source === 'string' ? body.source : '';
    if (!diagramKind || !source.trim() || source.length > 50_000) return json({ error: 'Diagram harus Mermaid atau PlantUML dan maksimal 50 KB.' }, 400);
    const id = randomUUID();
    const [diagram] = await sql!`INSERT INTO flowboard_diagrams (id, project_key, title, kind, source, visibility, created_by) VALUES (${id}, ${project}, ${title}, ${diagramKind}, ${source}, ${visibility}, ${authenticated.auth.userId}) RETURNING id, title, kind, source, version, visibility, updated_at`;
    await sql!`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id) VALUES (${authenticated.auth.userId}, ${project}, 'diagram.created', 'diagram', ${id})`;
    return json({ ok: true, diagram }, 201);
  }
  return json({ error: 'Jenis konten tidak dikenal.' }, 400);
}

export async function PATCH(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Body harus berupa JSON.' }, 400); }
  const project = typeof body.project === 'string' ? body.project : '';
  const id = typeof body.id === 'string' ? body.id : '';
  const kind = body.kind;
  if (!projectKeyIsValid(project) || !id) return json({ error: 'Project atau ID tidak valid.' }, 400);
  if (kind === 'document') {
    const [document] = await sql`SELECT id, current_version, status, visibility FROM flowboard_documents WHERE project_key = ${project} AND id = ${id}`;
    if (!document) return json({ error: 'Dokumen tidak ditemukan.' }, 404);
    if (!await maySeeVisibility(authenticated.auth, project, document.visibility)) return json({ error: 'Dokumen tidak ditemukan.' }, 404);
    const status = typeof body.status === 'string' ? body.status : String(document.status);
    if (!['draft', 'review', 'approved', 'archived'].includes(status)) return json({ error: 'Status dokumen tidak valid.' }, 400);
    if (status === 'approved' && !await can(authenticated.auth, project, 'doc.approve')) return json({ error: 'Anda tidak dapat menyetujui dokumen.' }, 403);
    if (status !== 'approved' && !await can(authenticated.auth, project, 'doc.create')) return json({ error: 'Anda tidak dapat mengubah dokumen.' }, 403);
    const content = typeof body.content === 'string' ? body.content : null;
    if (content !== null && content.length > 100_000) return json({ error: 'Dokumen maksimal 100 KB.' }, 413);
    const expectedVersion = Number(body.expectedVersion);
    if (!Number.isInteger(expectedVersion) || expectedVersion !== Number(document.current_version)) return json({ error: 'Versi dokumen berubah. Muat ulang sebelum menyimpan.' }, 409);
    const nextVersion = content === null ? expectedVersion : expectedVersion + 1;
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 180) : null;
    const [updatedRows] = await sql!.transaction([
      sql!`UPDATE flowboard_documents SET status = ${status}, current_version = ${nextVersion}, title = COALESCE(${title}, title), updated_at = now() WHERE id = ${id} AND project_key = ${project} AND current_version = ${expectedVersion} RETURNING id, title, type, status, current_version, visibility, updated_at`,
      ...(content !== null ? [sql!`INSERT INTO flowboard_document_versions (document_id, version, content, created_by) VALUES (${id}, ${nextVersion}, ${content}, ${authenticated.auth.userId})`] : []),
      sql!`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${authenticated.auth.userId}, ${project}, ${status === 'approved' ? 'document.approved' : 'document.updated'}, 'document', ${id}, ${JSON.stringify({ version: nextVersion })}::jsonb)`,
    ]);
    const updated = updatedRows;
    if (!updated.length) return json({ error: 'Versi dokumen berubah. Muat ulang sebelum menyimpan.' }, 409);
    return json({ ok: true, document: updated[0] });
  }
  if (kind === 'diagram') {
    if (!await can(authenticated.auth, project, 'diagram.edit')) return json({ error: 'Anda tidak memiliki izin mengubah diagram.' }, 403);
    const [existing] = await sql`SELECT visibility FROM flowboard_diagrams WHERE id = ${id} AND project_key = ${project}`;
    if (!existing || !await maySeeVisibility(authenticated.auth, project, existing.visibility)) return json({ error: 'Diagram tidak ditemukan.' }, 404);
    const source = typeof body.source === 'string' ? body.source : '';
    const expectedVersion = Number(body.expectedVersion);
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 180) : null;
    if (!source.trim() || source.length > 50_000) return json({ error: 'Sumber diagram wajib diisi dan maksimal 50 KB.' }, 400);
    const [diagramRows] = await sql!.transaction([
      sql!`UPDATE flowboard_diagrams SET source = ${source}, title = COALESCE(${title}, title), version = version + 1, updated_at = now() WHERE id = ${id} AND project_key = ${project} AND version = ${expectedVersion} RETURNING id, title, kind, source, version, visibility, updated_at`,
      sql!`INSERT INTO flowboard_audit_log (actor_user_id, project_key, action, target_type, target_id, metadata) VALUES (${authenticated.auth.userId}, ${project}, 'diagram.updated', 'diagram', ${id}, ${JSON.stringify({ version: expectedVersion + 1 })}::jsonb)`,
    ]);
    const [diagram] = diagramRows;
    if (!diagram) return json({ error: 'Versi diagram berubah. Muat ulang sebelum menyimpan.' }, 409);
    return json({ ok: true, diagram });
  }
  if (kind === 'doc_comment_resolve') {
    if (!(await can(authenticated.auth, project, 'item.comment'))) return json({ error: 'Akses ditolak.' }, 403);
    try {
      const [comment] = await sql`
        UPDATE flowboard_doc_comments
        SET resolved_at = CASE WHEN ${body.resolved === true} THEN now() ELSE NULL END
        WHERE project_key = ${project} AND id = ${id}
        RETURNING *
      `;
      return comment ? json({ comment }) : json({ error: 'Komentar tidak ditemukan.' }, 404);
    } catch {
      return json({ error: 'Migration 011 diperlukan.' }, 503);
    }
  }
  return json({ error: 'Jenis konten tidak dikenal.' }, 400);
}
