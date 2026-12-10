import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import type { CaptureMode, DidacticMode, HelpLevel } from '../shared/types.js';
import { LIVE_ORDER_TOOLS } from '../shared/liveTools.js';
import { getOpenAiBaseUrl, getServerApiKey } from './aiService.js';
import { buildSystemPrompt } from './prompts.js';

/**
 * Hochwertige Echtzeit-Sprache:
 * - gpt-realtime: deutlich präziser bei deutscher Umgangssprache, natürlicher Formulierung & Tool-Calling
 * - gpt-realtime-mini: schneller Fallback
 * - gpt-4o-mini-realtime-preview: Legacy-Preview-Fallback
 */
export const DEFAULT_LIVE_MODELS = [
  'gpt-realtime',
  'gpt-realtime-mini',
  'gpt-4o-mini-realtime-preview'
];

export function getLiveCandidateModels(): string[] {
  const configured = process.env.OPENAI_LIVE_MODEL?.trim();
  const list = configured ? [configured, ...DEFAULT_LIVE_MODELS] : DEFAULT_LIVE_MODELS;
  return Array.from(new Set(list.filter(Boolean)));
}

function getRealtimeWsUrl(modelName: string): string {
  const httpBase = getOpenAiBaseUrl();
  const wsBase = httpBase.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
  return `${wsBase}/realtime?model=${encodeURIComponent(modelName)}`;
}

interface ClientInitMessage {
  type: 'init';
  systemInstruction?: string;
  context?: {
    captureMode: CaptureMode;
    didacticMode: DidacticMode;
    helpLevel: HelpLevel;
    orderSummary: string;
    catalogSummary: string;
    calculationSummary: string;
    missingFields: string[];
  };
  voiceName?: string;
  silenceDurationMs?: number;
  responseModalities?: Array<'AUDIO' | 'TEXT'>;
}

export function attachLiveWebSocketProxy(server: {
  on: (event: 'upgrade', listener: (req: IncomingMessage, socket: Duplex, head: Buffer) => void) => void;
}) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname !== '/ws/live') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (clientWs) => {
      handleClientLiveConnection(clientWs);
    });
  });

  return wss;
}

function handleClientLiveConnection(clientWs: WebSocket) {
  const apiKey = getServerApiKey();
  if (!apiKey) {
    clientWs.send(
      JSON.stringify({
        type: 'proxyError',
        code: 'NO_API_KEY',
        message: 'Serverseitiger OPENAI_API_KEY fehlt. Live-Sprache ist nur mit API-Key verfügbar.'
      })
    );
    clientWs.close(1008, 'Missing server API key');
    return;
  }

  let upstreamWs: WebSocket | null = null;
  let setupTimer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;
  let initConfig: ClientInitMessage | null = null;
  let currentModelIndex = 0;
  let omitTools = false;
  let setupComplete = false;
  let receivedAnyContent = false;

  const cleanupUpstream = () => {
    if (setupTimer) {
      clearTimeout(setupTimer);
      setupTimer = null;
    }
    if (upstreamWs) {
      try {
        upstreamWs.removeAllListeners();
        if (
          upstreamWs.readyState === WebSocket.OPEN ||
          upstreamWs.readyState === WebSocket.CONNECTING
        ) {
          upstreamWs.close(1000, 'Session closed');
        }
      } catch {
        // Ignorieren
      }
      upstreamWs = null;
    }
  };

  const sendJsonToClient = (payload: unknown) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify(payload));
    }
  };

  const buildSessionUpdatePayload = (modelName: string) => {
    if (!initConfig) return null;
    const isPreview = modelName.includes('preview');
    const silenceMs = Math.min(1200, Math.max(400, initConfig.silenceDurationMs ?? 700));
    const voiceName = initConfig.voiceName || 'alloy';
    const resolvedSystemInstruction = initConfig.context
      ? buildSystemPrompt({
          ...initConfig.context,
          isLiveVoice: true
        })
      : initConfig.systemInstruction ||
        'Du bist der Backstuben-Assistent. Antworte kurz und freundlich auf Deutsch.';

    if (isPreview) {
      return {
        type: 'session.update',
        session: {
          modalities: ['text', 'audio'],
          instructions: resolvedSystemInstruction,
          voice: voiceName,
          input_audio_format: 'pcm16',
          output_audio_format: 'pcm16',
          input_audio_transcription: { model: 'whisper-1', language: 'de' },
          turn_detection: {
            type: 'server_vad',
            silence_duration_ms: silenceMs
          },
          ...(omitTools ? {} : { tools: LIVE_ORDER_TOOLS, tool_choice: 'auto' })
        }
      };
    }

    return {
      type: 'session.update',
      session: {
        type: 'realtime',
        output_modalities: ['audio'],
        instructions: resolvedSystemInstruction,
        audio: {
          input: {
            format: { type: 'audio/pcm', rate: 24000 },
            transcription: { model: 'gpt-4o-transcribe', language: 'de' },
            turn_detection: {
              type: 'server_vad',
              silence_duration_ms: silenceMs
            }
          },
          output: {
            format: { type: 'audio/pcm', rate: 24000 },
            voice: voiceName
          }
        },
        ...(omitTools ? {} : { tools: LIVE_ORDER_TOOLS, tool_choice: 'auto' })
      }
    };
  };

  const connectUpstream = () => {
    if (closed || !initConfig) return;
    cleanupUpstream();

    const candidates = getLiveCandidateModels();
    if (currentModelIndex >= candidates.length) {
      sendJsonToClient({
        type: 'proxyError',
        code: 'NO_LIVE_MODEL',
        message: 'Kein unterstütztes OpenAI Realtime-Modell erreichbar.'
      });
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close(1011, 'No live model available');
      }
      return;
    }

    const modelName = candidates[currentModelIndex];
    const isPreview = modelName.includes('preview');
    setupComplete = false;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`
    };
    if (isPreview) {
      headers['OpenAI-Beta'] = 'realtime=v1';
    }

    const ws = new WebSocket(getRealtimeWsUrl(modelName), { headers });
    upstreamWs = ws;

    setupTimer = setTimeout(() => {
      if (!setupComplete && !closed && upstreamWs === ws) {
        currentModelIndex++;
        connectUpstream();
      }
    }, 5000);

    ws.on('message', (data) => {
      if (closed || upstreamWs !== ws) return;
      const text = typeof data === 'string' ? data : data.toString('utf8');
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return;
      }

      const evtType = typeof parsed.type === 'string' ? parsed.type : '';

      if (evtType === 'session.created') {
        const updatePayload = buildSessionUpdatePayload(modelName);
        if (updatePayload && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(updatePayload));
        }
        return;
      }

      if (evtType === 'session.updated') {
        const sessionObj = parsed.session as { audio?: { output?: { format?: unknown } }; output_audio_format?: unknown } | undefined;
        const outputFormat = sessionObj?.audio?.output?.format ?? sessionObj?.output_audio_format ?? 'pcm16';
        console.log(`[OpenAI Realtime] Session bereit: model=${modelName}, outputFormat=${JSON.stringify(outputFormat)}`);
        if (!setupComplete) {
          setupComplete = true;
          if (setupTimer) {
            clearTimeout(setupTimer);
            setupTimer = null;
          }
          sendJsonToClient({
            setupComplete: {},
            proxyMeta: { modelUsed: modelName }
          });
        }
        return;
      }

      if (evtType === 'error') {
        const errObj = parsed.error as { message?: string; code?: string } | undefined;
        const errMsg = errObj?.message || 'OpenAI Realtime-Fehler.';
        if (!setupComplete && !receivedAnyContent) {
          if (!omitTools && /tool/i.test(errMsg)) {
            omitTools = true;
            connectUpstream();
            return;
          }
          currentModelIndex++;
          connectUpstream();
          return;
        }
        sendJsonToClient({
          type: 'proxyError',
          code: errObj?.code || 'UPSTREAM_ERROR',
          message: errMsg
        });
        return;
      }

      if (evtType === 'input_audio_buffer.speech_started') {
        sendJsonToClient({ serverContent: { interrupted: true } });
        return;
      }

      if (
        evtType === 'response.output_audio.delta' ||
        evtType === 'response.audio.delta'
      ) {
        const delta = typeof parsed.delta === 'string' ? parsed.delta : '';
        if (delta) {
          receivedAnyContent = true;
          sendJsonToClient({
            serverContent: {
              modelTurn: {
                parts: [
                  {
                    inlineData: {
                      data: delta,
                      mimeType: 'audio/pcm;rate=24000'
                    }
                  }
                ]
              }
            }
          });
        }
        return;
      }

      if (
        evtType === 'response.output_audio_transcript.delta' ||
        evtType === 'response.audio_transcript.delta'
      ) {
        const delta = typeof parsed.delta === 'string' ? parsed.delta : '';
        if (delta) {
          receivedAnyContent = true;
          sendJsonToClient({
            serverContent: {
              outputTranscription: { text: delta }
            }
          });
        }
        return;
      }

      if (evtType === 'conversation.item.input_audio_transcription.completed') {
        const transcript = typeof parsed.transcript === 'string' ? parsed.transcript : '';
        if (transcript) {
          sendJsonToClient({
            serverContent: {
              inputTranscription: { text: transcript }
            }
          });
        }
        return;
      }

      if (evtType === 'response.function_call_arguments.done') {
        receivedAnyContent = true;
        const callId = typeof parsed.call_id === 'string' ? parsed.call_id : '';
        const fnName = typeof parsed.name === 'string' ? parsed.name : '';
        let args: Record<string, unknown> = {};
        if (typeof parsed.arguments === 'string' && parsed.arguments.trim()) {
          try {
            args = JSON.parse(parsed.arguments) as Record<string, unknown>;
          } catch {
            args = {};
          }
        }
        if (callId && fnName) {
          sendJsonToClient({
            toolCall: {
              functionCalls: [{ id: callId, name: fnName, args }]
            }
          });
        }
        return;
      }

      if (evtType === 'response.done') {
        receivedAnyContent = true;
        sendJsonToClient({
          serverContent: { turnComplete: true }
        });
      }
    });

    ws.on('error', () => {
      if (closed || upstreamWs !== ws) return;
      if (!receivedAnyContent) {
        currentModelIndex++;
        connectUpstream();
      } else {
        sendJsonToClient({
          type: 'proxyError',
          code: 'UPSTREAM_ERROR',
          message: 'Verbindung zum OpenAI Realtime-Dienst unterbrochen.'
        });
      }
    });

    ws.on('close', (code, reasonBuf) => {
      if (closed || upstreamWs !== ws) return;
      const reason = reasonBuf ? reasonBuf.toString('utf8') : '';

      if (!receivedAnyContent && code !== 1000) {
        currentModelIndex++;
        connectUpstream();
        return;
      }

      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close(code === 1000 ? 1000 : 1011, reason || 'Upstream closed');
      }
    });
  };

  clientWs.on('message', (raw) => {
    if (closed) return;
    const text = typeof raw === 'string' ? raw : raw.toString('utf8');

    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return;
    }

    if (parsed.type === 'init') {
      initConfig = parsed as unknown as ClientInitMessage;
      currentModelIndex = 0;
      omitTools = false;
      connectUpstream();
      return;
    }

    if (parsed.type === 'contextUpdate' && parsed.context && initConfig) {
      initConfig.context = parsed.context as ClientInitMessage['context'];
      if (upstreamWs && upstreamWs.readyState === WebSocket.OPEN && setupComplete && initConfig.context) {
        const activeModel = getLiveCandidateModels()[currentModelIndex] || '';
        const isPreview = activeModel.includes('preview');
        const updatedInstructions = buildSystemPrompt({
          ...initConfig.context,
          isLiveVoice: true
        });
        upstreamWs.send(
          JSON.stringify({
            type: 'session.update',
            session: {
              ...(isPreview ? {} : { type: 'realtime' }),
              instructions: updatedInstructions
            }
          })
        );
      }
      return;
    }

    if (!upstreamWs || upstreamWs.readyState !== WebSocket.OPEN || !setupComplete) {
      return;
    }

    const rtInput = parsed.realtimeInput as { audio?: { data?: string } } | undefined;
    if (rtInput?.audio?.data) {
      upstreamWs.send(
        JSON.stringify({
          type: 'input_audio_buffer.append',
          audio: rtInput.audio.data
        })
      );
      return;
    }

    const clientContent = parsed.clientContent as
      | { turns?: Array<{ parts?: Array<{ text?: string }> }>; turnComplete?: boolean }
      | undefined;
    if (clientContent?.turns) {
      const combinedText = clientContent.turns
        .flatMap((t) => t.parts ?? [])
        .map((p) => p.text ?? '')
        .join('\n')
        .trim();
      if (combinedText) {
        upstreamWs.send(
          JSON.stringify({
            type: 'conversation.item.create',
            item: {
              type: 'message',
              role: 'user',
              content: [{ type: 'input_text', text: combinedText }]
            }
          })
        );
        if (clientContent.turnComplete !== false) {
          upstreamWs.send(JSON.stringify({ type: 'response.create' }));
        }
      }
      return;
    }

    const toolResponse = parsed.toolResponse as
      | {
          functionResponses?: Array<{
            id: string;
            name: string;
            response?: { output?: unknown };
          }>;
        }
      | undefined;
    if (toolResponse?.functionResponses && toolResponse.functionResponses.length > 0) {
      for (const resp of toolResponse.functionResponses) {
        upstreamWs.send(
          JSON.stringify({
            type: 'conversation.item.create',
            item: {
              type: 'function_call_output',
              call_id: resp.id,
              output: JSON.stringify(resp.response?.output ?? resp.response ?? {})
            }
          })
        );
      }
      upstreamWs.send(JSON.stringify({ type: 'response.create' }));
    }
  });

  clientWs.on('close', () => {
    closed = true;
    cleanupUpstream();
  });

  clientWs.on('error', () => {
    closed = true;
    cleanupUpstream();
  });
}
