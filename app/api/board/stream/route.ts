import { authenticate, json } from '../../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../../lib/db';
import { can } from '../../../../lib/permissions';

export const dynamic = 'force-dynamic';

const validProjectKey = (value: string | null) => value && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) ? value : null;

/** Server-sent board revision stream. The client reconnects after the short lifetime. */
export async function GET(request: Request) {
  const authenticated = await authenticate(request);
  if ('response' in authenticated) return authenticated.response;
  if (!sql) return databaseUnavailable();
  const projectKey = validProjectKey(new URL(request.url).searchParams.get('project'));
  if (!projectKey) return json({ error: 'Project key tidak valid.' }, 400);
  const canRead = await can(authenticated.auth, projectKey, 'item.view_internal')
    || await can(authenticated.auth, projectKey, 'item.view_shared');
  if (!canRead) return json({ error: 'Anda tidak memiliki akses ke proyek ini.' }, 404);

  const encoder = new TextEncoder();
  let closed = false;
  let interval: ReturnType<typeof setInterval> | undefined;
  let lifetime: ReturnType<typeof setTimeout> | undefined;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      let lastRevision: number | null = null;
      const tick = async () => {
        if (closed) return;
        try {
          const [project] = await sql!`SELECT revision FROM flowboard_projects WHERE project_key = ${projectKey}`;
          if (!project) {
            send('deleted', { projectKey });
            return;
          }
          const revision = Number(project.revision);
          if (lastRevision === null || revision !== lastRevision) {
            lastRevision = revision;
            send('revision', { projectKey, revision });
          } else {
            controller.enqueue(encoder.encode(': keep-alive\n\n'));
          }
        } catch {
          send('error', { message: 'Stream sementara tidak tersedia.' });
        }
      };
      const close = () => {
        if (closed) return;
        closed = true;
        if (interval) clearInterval(interval);
        if (lifetime) clearTimeout(lifetime);
        try { controller.close(); } catch { /* already closed */ }
      };
      request.signal.addEventListener('abort', close);
      await tick();
      interval = setInterval(() => void tick(), 2000);
      // Vercel and other serverless runtimes need a bounded response lifetime.
      lifetime = setTimeout(close, 25_000);
    },
    cancel() {
      closed = true;
      if (interval) clearInterval(interval);
      if (lifetime) clearTimeout(lifetime);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
