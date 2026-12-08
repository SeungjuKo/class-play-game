/**
 * Vercel Serverless Function: Image-to-3D (.glb) 생성 작업 폴링 엔드포인트
 * - GET /api/avatar/status?provider=tripo|meshy&taskId=...
 * - 완료 시 glbUrl과 thumbnailUrl을 반환한다.
 */

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method.toUpperCase() !== 'GET') {
      return jsonResponse({ ok: false, error: 'GET 메서드만 지원합니다.' }, 405);
    }

    const url = new URL(request.url);
    const provider = url.searchParams.get('provider') ?? '';
    const taskId = url.searchParams.get('taskId') ?? '';

    if (!taskId || (provider !== 'tripo' && provider !== 'meshy')) {
      return jsonResponse(
        { ok: false, error: '유효한 provider(tripo|meshy)와 taskId가 필요합니다.' },
        400,
      );
    }

    if (provider === 'tripo') {
      const apiKey = process.env.TRIPO_API_KEY?.trim() || '';
      if (!apiKey) {
        return jsonResponse({ ok: false, error: 'TRIPO_API_KEY가 설정되지 않았습니다.' }, 503);
      }

      try {
        const res = await fetch(
          `https://api.tripo3d.ai/v2/openapi/task/${encodeURIComponent(taskId)}`,
          {
            headers: { Authorization: `Bearer ${apiKey}` },
          },
        );
        if (!res.ok) {
          return jsonResponse({ ok: false, error: 'Tripo 상태 조회 실패' }, 502);
        }
        const json = (await res.json()) as {
          data?: {
            status?: string;
            progress?: number;
            output?: {
              model?: string;
              pbr_model?: string;
              rendered_image?: string;
            };
          };
        };
        const data = json.data;
        const rawStatus = (data?.status ?? 'running').toLowerCase();
        const status =
          rawStatus === 'success'
            ? 'succeeded'
            : rawStatus === 'failed' || rawStatus === 'cancelled'
              ? 'failed'
              : 'running';

        return jsonResponse({
          ok: true,
          status,
          progress: typeof data?.progress === 'number' ? data.progress : status === 'succeeded' ? 100 : 35,
          glbUrl: data?.output?.pbr_model ?? data?.output?.model ?? null,
          thumbnailUrl: data?.output?.rendered_image ?? null,
        });
      } catch {
        return jsonResponse({ ok: false, error: 'Tripo 통신 오류' }, 502);
      }
    }

    // provider === 'meshy'
    const meshyKey = process.env.MESHY_API_KEY?.trim() || '';
    if (!meshyKey) {
      return jsonResponse({ ok: false, error: 'MESHY_API_KEY가 설정되지 않았습니다.' }, 503);
    }

    try {
      const res = await fetch(
        `https://api.meshy.ai/openapi/v1/image-to-3d/${encodeURIComponent(taskId)}`,
        {
          headers: { Authorization: `Bearer ${meshyKey}` },
        },
      );
      if (!res.ok) {
        return jsonResponse({ ok: false, error: 'Meshy 상태 조회 실패' }, 502);
      }
      const json = (await res.json()) as {
        status?: string;
        progress?: number;
        model_urls?: { glb?: string };
        thumbnail_url?: string;
      };
      const rawStatus = (json.status ?? 'IN_PROGRESS').toUpperCase();
      const status =
        rawStatus === 'SUCCEEDED'
          ? 'succeeded'
          : rawStatus === 'FAILED' || rawStatus === 'EXPIRED'
            ? 'failed'
            : 'running';

      return jsonResponse({
        ok: true,
        status,
        progress: typeof json.progress === 'number' ? json.progress : status === 'succeeded' ? 100 : 40,
        glbUrl: json.model_urls?.glb ?? null,
        thumbnailUrl: json.thumbnail_url ?? null,
      });
    } catch {
      return jsonResponse({ ok: false, error: 'Meshy 통신 오류' }, 502);
    }
  },
};
