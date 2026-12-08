/**
 * Vercel Serverless Function: 사진 기반 닮은꼴 3D 아바타(.glb) 2단계 생성 파이프라인
 *
 * [초상권 보호 원칙]
 * - 업로드된 학생 원본 사진(imageBase64)은 서버 메모리에서만 외부 AI API 호출에 사용되며,
 *   데이터베이스·스토리지·로그 어디에도 절대 저장하지 않고 응답 직후 즉시 폐기한다.
 *
 * [2단계 파이프라인]
 * - Stage 1 (Likeness Stylization): GEMINI_API_KEY (또는 OPENAI_API_KEY)로
 *   학생의 이목구비·헤어·안경을 유지한 A-pose 정면 3D 클레이 전신 캐릭터 이미지 생성
 * - Stage 2 (Image-to-3D .glb): TRIPO_API_KEY (또는 MESHY_API_KEY)로
 *   3D 메시 + Auto-Rigging(.glb) 작업 시작 → taskId 반환 (/api/avatar/status 로 폴링)
 * - API 키 미설정 시: 깨지지 않고 mode='fallback' 반환 → 클라이언트에서 사진 특징 추출 또는 .glb 직접 업로드 안내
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

function stripDataUrlPrefix(input: string): { mimeType: string; rawBase64: string } {
  const match = input.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], rawBase64: match[2] };
  }
  return { mimeType: 'image/jpeg', rawBase64: input };
}

const STYLIZE_PROMPT = [
  'Create a cute full-body 3D clay toy character standing in a clean front-facing A-pose on a plain white background.',
  'Faithfully preserve the child subject likeness from the reference photo: face shape, eyes, hairstyle, hair color, skin tone, and glasses if present.',
  'Style: Nintendo Mii / Pixar clay figurine, soft studio lighting, bright friendly elementary school outfit, symmetrical front view, no text, no watermark.',
].join(' ');

async function runStage1Gemini(
  rawBase64: string,
  mimeType: string,
  apiKey: string,
): Promise<{ dataUrl: string; rawBase64: string; mimeType: string } | null> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp-image-generation:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: STYLIZE_PROMPT },
            { inline_data: { mime_type: mimeType, data: rawBase64 } },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ['IMAGE', 'TEXT'],
      },
    }),
  });

  if (!res.ok) return null;
  const json = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
          inline_data?: { mime_type?: string; data?: string };
        }>;
      };
    }>;
  };

  const parts = json.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    const inline = part.inlineData ?? part.inline_data;
    const data = inline?.data;
    if (data) {
      const outMime =
        (part.inlineData?.mimeType ?? part.inline_data?.mime_type) || 'image/png';
      return {
        dataUrl: `data:${outMime};base64,${data}`,
        rawBase64: data,
        mimeType: outMime,
      };
    }
  }
  return null;
}

async function runStage2Tripo(
  rawBase64: string,
  mimeType: string,
  apiKey: string,
): Promise<{ taskId: string } | null> {
  // 1) 메모리 바이트를 Tripo 임시 업로드 엔드포인트로 전송 (원본 사진 미저장)
  const binary = Buffer.from(rawBase64, 'base64');
  const ext = mimeType.includes('png') ? 'png' : 'jpg';
  const form = new FormData();
  form.append('file', new Blob([binary], { type: mimeType }), `avatar.${ext}`);

  const uploadRes = await fetch('https://api.tripo3d.ai/v2/openapi/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!uploadRes.ok) return null;
  const uploadJson = (await uploadRes.json()) as {
    data?: { image_token?: string };
  };
  const imageToken = uploadJson.data?.image_token;
  if (!imageToken) return null;

  // 2) Image-to-3D 작업 생성
  const taskRes = await fetch('https://api.tripo3d.ai/v2/openapi/task', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: 'image_to_model',
      file: { type: ext, file_token: imageToken },
    }),
  });
  if (!taskRes.ok) return null;
  const taskJson = (await taskRes.json()) as { data?: { task_id?: string } };
  const taskId = taskJson.data?.task_id;
  return taskId ? { taskId } : null;
}

async function runStage2Meshy(
  dataUrl: string,
  apiKey: string,
): Promise<{ taskId: string } | null> {
  const res = await fetch('https://api.meshy.ai/openapi/v1/image-to-3d', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      image_url: dataUrl,
      enable_pbr: true,
      should_remesh: true,
      should_texture: true,
    }),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { result?: string };
  return json.result ? { taskId: json.result } : null;
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method.toUpperCase() !== 'POST') {
      return jsonResponse({ ok: false, error: 'POST 메서드만 지원합니다.' }, 405);
    }

    let body: { imageBase64?: unknown };
    try {
      body = (await request.json()) as { imageBase64?: unknown };
    } catch {
      return jsonResponse({ ok: false, error: '올바른 JSON 본문이 필요합니다.' }, 400);
    }

    if (typeof body.imageBase64 !== 'string' || body.imageBase64.length < 32) {
      return jsonResponse({ ok: false, error: '학생 사진 데이터(imageBase64)가 필요합니다.' }, 400);
    }

    const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
    const tripoKey = process.env.TRIPO_API_KEY?.trim() || '';
    const meshyKey = process.env.MESHY_API_KEY?.trim() || '';

    // 외부 3D 생성 API 키가 미설정된 경우: 즉시 동작 가능한 폴백 모드 안내
    if (!tripoKey && !meshyKey) {
      return jsonResponse({
        ok: true,
        mode: 'fallback',
        reason: 'API_KEY_NOT_CONFIGURED',
        hasStage1Key: Boolean(geminiKey),
        message:
          '외부 3D 생성 API 키(TRIPO_API_KEY 또는 MESHY_API_KEY)가 아직 설정되지 않았습니다. 사진 색감·특징 자동 추출 3D 아바타 또는 .glb 직접 업로드를 바로 사용할 수 있어요.',
      });
    }

    try {
      const parsed = stripDataUrlPrefix(body.imageBase64);
      let stage1Image = {
        dataUrl: body.imageBase64.startsWith('data:')
          ? body.imageBase64
          : `data:${parsed.mimeType};base64,${parsed.rawBase64}`,
        rawBase64: parsed.rawBase64,
        mimeType: parsed.mimeType,
      };
      let stylized = false;

      // Stage 1: Gemini 멀티모달 A-pose 3D 클레이 스타일화 (키가 있을 때 실행)
      if (geminiKey) {
        const out = await runStage1Gemini(parsed.rawBase64, parsed.mimeType, geminiKey);
        if (out) {
          stage1Image = out;
          stylized = true;
        }
      }

      // Stage 2: Image-to-3D (.glb) 생성 작업 시작
      if (tripoKey) {
        const tripo = await runStage2Tripo(
          stage1Image.rawBase64,
          stage1Image.mimeType,
          tripoKey,
        );
        if (tripo) {
          return jsonResponse({
            ok: true,
            mode: 'remote',
            provider: 'tripo',
            taskId: tripo.taskId,
            stylized,
            stylizedImageUrl: stylized ? stage1Image.dataUrl : undefined,
          });
        }
      }

      if (meshyKey) {
        const meshy = await runStage2Meshy(stage1Image.dataUrl, meshyKey);
        if (meshy) {
          return jsonResponse({
            ok: true,
            mode: 'remote',
            provider: 'meshy',
            taskId: meshy.taskId,
            stylized,
            stylizedImageUrl: stylized ? stage1Image.dataUrl : undefined,
          });
        }
      }

      return jsonResponse({
        ok: true,
        mode: 'fallback',
        reason: 'UPSTREAM_UNAVAILABLE',
        message:
          '3D 변환 서버 응답이 지연되어 사진 특징 추출 3D 아바타 모드로 전환합니다.',
      });
    } catch {
      return jsonResponse({
        ok: true,
        mode: 'fallback',
        reason: 'PIPELINE_ERROR',
        message:
          '3D 변환 중 일시적인 오류가 발생해 사진 특징 추출 3D 아바타 모드로 전환합니다.',
      });
    }
  },
};
