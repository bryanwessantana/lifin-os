/**
 * Ponto de integração do Assistente IA com um provedor real (fase futura).
 *
 * Contrato:
 *   POST { prompt: string | null, context: ReturnType<typeof buildAssistantContextSummary> }
 *   200  { proposals: Array<{ action: AssistantAction, title: string, rationale: string, impact?: 'alto'|'medio'|'baixo' }> }
 *
 * Quando houver provedor: autenticar a sessão (cookie httpOnly), chamar o LLM no
 * servidor com a chave guardada só aqui, pedir saída estruturada restrita a
 * `context.allowedActionTypes` e devolver as propostas. O cliente revalida tudo
 * com `parseAssistantActions` + `validateAction` e SEMPRE pede confirmação.
 *
 * Nesta fase não há provedor configurado: responde 501 e o app usa o motor local.
 */
const MAX_BODY_BYTES = 64 * 1024;

export async function POST(request: Request) {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_BODY_BYTES) {
    return Response.json({ error: 'payload_too_large' }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'invalid_json' }, { status: 400 });
  }

  const valid =
    !!body &&
    typeof body === 'object' &&
    'context' in body &&
    typeof (body as { context: unknown }).context === 'object' &&
    ((body as { prompt?: unknown }).prompt === null || typeof (body as { prompt?: unknown }).prompt === 'string');
  if (!valid) {
    return Response.json({ error: 'invalid_request' }, { status: 400 });
  }

  return Response.json(
    { error: 'provider_not_configured', message: 'Nenhum provedor de IA configurado no servidor. Usando o motor local.' },
    { status: 501 },
  );
}
