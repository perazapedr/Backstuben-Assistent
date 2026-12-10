import { LIVE_ORDER_TOOLS } from '@shared/liveTools';
import { buildSystemPrompt } from '@shared/prompts';
import type { CaptureMode, DidacticMode, HelpLevel, LiveSessionStatus } from '@shared/types';

export interface LiveDirectOptions {
  apiKey: string;
  models?: string[];
}

export interface LiveSessionContextPayload {
  captureMode: CaptureMode;
  didacticMode: DidacticMode;
  helpLevel: HelpLevel;
  orderSummary: string;
  catalogSummary: string;
  calculationSummary: string;
  missingFields: string[];
}

export interface LiveFunctionCall {
  id: string;
  name: string;
  args?: Record<string, unknown>;
}

export interface LiveAudioCallbacks {
  onStatusChange: (status: LiveSessionStatus, detail?: string) => void;
  onUserTranscript: (text: string, isFinal: boolean) => void;
  onAssistantTranscript: (text: string, isFinal: boolean) => void;
  onToolCall?: (calls: LiveFunctionCall[]) => Array<{ id: string; name: string; response: Record<string, unknown> }>;
  onAudioLevel: (level: number) => void; // 0..1 für Voice-Orb
  onModelMeta?: (modelUsed: string) => void;
  onError: (message: string) => void;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    let seg = '';
    for (let j = 0; j < sub.length; j++) {
      seg += String.fromCharCode(sub[j]);
    }
    binary += seg;
  }
  return btoa(binary);
}

function base64ToUint8Array(base64Str: string): Uint8Array {
  let normalized = String(base64Str || '')
    .replace(/[\s\r\n]+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const padMod = normalized.length % 4;
  if (padMod > 0) normalized += '='.repeat(4 - padMod);
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function downsampleFloat32ToInt16Pcm(
  float32Samples: Float32Array,
  inputSampleRate: number,
  targetRate = 16000
): Uint8Array {
  if (!float32Samples || float32Samples.length === 0) return new Uint8Array(0);
  let monoFloat = float32Samples;
  if (inputSampleRate && inputSampleRate !== targetRate) {
    const ratio = inputSampleRate / targetRate;
    const newLength = Math.max(1, Math.floor(float32Samples.length / ratio));
    monoFloat = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
      const srcIdx = i * ratio;
      const idx0 = Math.floor(srcIdx);
      const idx1 = Math.min(float32Samples.length - 1, idx0 + 1);
      const frac = srcIdx - idx0;
      monoFloat[i] = float32Samples[idx0] * (1 - frac) + float32Samples[idx1] * frac;
    }
  }
  const pcmBytes = new Uint8Array(monoFloat.length * 2);
  const view = new DataView(pcmBytes.buffer);
  for (let i = 0; i < monoFloat.length; i++) {
    const clamped = Math.max(-1, Math.min(1, monoFloat[i]));
    const val = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    view.setInt16(i * 2, val, true);
  }
  return pcmBytes;
}

function mergeTranscriptDelta(existing: string, chunk: string): string {
  if (!chunk) return existing;
  if (!existing) return chunk;
  if (chunk.startsWith(existing) && chunk.length > existing.length) return chunk;
  return existing + chunk;
}

function sanitizeSpokenText(rawText: string): string {
  return String(rawText || '')
    .replace(/\*[^*]+\*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Progressive 24 kHz PCM Streaming-Player mit dediziertem Wiedergabe-AudioContext.
 */
class ProgressivePcmPlayer {
  private audioCtx: AudioContext;
  private gainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private sources: AudioBufferSourceNode[] = [];
  private nextPlayTime = 0;
  private playedAny = false;
  private loggedStart = false;
  private endedHandled = false;
  private sampleRate = 24000;
  private oddCarryByte: number | null = null;
  private onEnd: () => void;
  private endWatchdog: ReturnType<typeof setTimeout> | null = null;
  private levelRafId: number | null = null;
  private onAudioLevel: (level: number) => void;

  constructor(
    audioCtx: AudioContext,
    onEnd: () => void,
    onAudioLevel: (level: number) => void
  ) {
    this.audioCtx = audioCtx;
    this.onEnd = onEnd;
    this.onAudioLevel = onAudioLevel;
  }

  private ensureChain() {
    if (this.gainNode) return;
    this.gainNode = this.audioCtx.createGain();
    this.gainNode.gain.setValueAtTime(1.0, this.audioCtx.currentTime);

    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 256;

    this.gainNode.connect(this.audioCtx.destination);
    this.gainNode.connect(this.analyser);

    const startLevelLoop = () => {
      if (this.endedHandled || !this.analyser) return;
      const buf = new Uint8Array(this.analyser.frequencyBinCount);
      this.analyser.getByteTimeDomainData(buf);
      let maxDev = 0;
      for (let i = 0; i < buf.length; i++) {
        const dev = Math.abs(buf[i] - 128) / 128;
        if (dev > maxDev) maxDev = dev;
      }
      this.onAudioLevel(Math.min(1, maxDev * 2.5));
      this.levelRafId = requestAnimationFrame(startLevelLoop);
    };
    this.levelRafId = requestAnimationFrame(startLevelLoop);
  }

  pushBase64Chunk(base64: string, mimeType = 'audio/pcm;rate=24000') {
    if (this.endedHandled) return;
    const rateMatch = mimeType.match(/rate=(\d+)/i);
    if (rateMatch) this.sampleRate = parseInt(rateMatch[1], 10);

    let bytes = base64ToUint8Array(base64);
    if (this.oddCarryByte !== null) {
      const merged = new Uint8Array(bytes.length + 1);
      merged[0] = this.oddCarryByte;
      merged.set(bytes, 1);
      bytes = merged;
      this.oddCarryByte = null;
    }
    if (bytes.length % 2 === 1) {
      this.oddCarryByte = bytes[bytes.length - 1];
      bytes = bytes.subarray(0, bytes.length - 1);
    }

    const frames = Math.floor(bytes.length / 2);
    if (frames <= 0) return;

    const view = new DataView(bytes.buffer, bytes.byteOffset, frames * 2);
    const floatSamples = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
      floatSamples[i] = Math.max(-1, Math.min(1, view.getInt16(i * 2, true) / 32768.0));
    }

    this.ensureChain();
    if (!this.gainNode) return;
    if (this.audioCtx.state !== 'running') {
      this.audioCtx.resume().catch(() => {});
    }
    if (!this.loggedStart) {
      this.loggedStart = true;
      console.debug(
        `[LiveAudio] playback state=${this.audioCtx.state}, rate=${this.sampleRate}, ctxRate=${this.audioCtx.sampleRate}`
      );
    }

    const audioBuffer = this.audioCtx.createBuffer(1, floatSamples.length, this.sampleRate);
    audioBuffer.getChannelData(0).set(floatSamples);

    const src = this.audioCtx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(this.gainNode);

    const now = this.audioCtx.currentTime;
    if (!this.playedAny) {
      this.nextPlayTime = now + 0.08;
      this.playedAny = true;
    } else if (this.nextPlayTime < now + 0.012) {
      this.nextPlayTime = now + 0.028;
    }

    const startAt = this.nextPlayTime;
    this.nextPlayTime = startAt + audioBuffer.duration;
    this.sources.push(src);
    src.start(startAt);
  }

  finishTurn() {
    if (this.endedHandled) return;
    const remainingMs = Math.max(150, Math.ceil((this.nextPlayTime - this.audioCtx.currentTime) * 1000) + 180);
    if (this.endWatchdog) clearTimeout(this.endWatchdog);
    this.endWatchdog = setTimeout(() => {
      this.cleanup();
      this.onEnd();
    }, remainingMs);
  }

  stopImmediately() {
    this.cleanup();
  }

  private cleanup() {
    if (this.endedHandled) return;
    this.endedHandled = true;
    if (this.endWatchdog) {
      clearTimeout(this.endWatchdog);
      this.endWatchdog = null;
    }
    if (this.levelRafId !== null) {
      cancelAnimationFrame(this.levelRafId);
      this.levelRafId = null;
    }
    this.onAudioLevel(0);
    for (const s of this.sources) {
      try {
        s.onended = null;
        s.stop();
        s.disconnect();
      } catch {
        // Ignorieren
      }
    }
    this.sources = [];
    try {
      this.gainNode?.disconnect();
      this.analyser?.disconnect();
    } catch {
      // Ignorieren
    }
    this.gainNode = null;
    this.analyser = null;
  }
}

export class LiveAudioClient {
  private ws: WebSocket | null = null;
  private playbackCtx: AudioContext | null = null;
  private micCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;
  private player: ProgressivePcmPlayer | null = null;

  private status: LiveSessionStatus = 'disconnected';
  private muted = false;
  private closedManually = false;
  private setupComplete = false;
  private isAiSpeaking = false;
  private muteMicUntilMs = 0;
  private bargeInLoudFrames = 0;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 2;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private setupTimer: ReturnType<typeof setTimeout> | null = null;

  private currentUserTranscript = '';
  private currentAssistantTranscript = '';
  private lastContext: LiveSessionContextPayload | null = null;
  private directConfig: LiveDirectOptions | null = null;
  private directModelIndex = 0;
  private callbacks: LiveAudioCallbacks;

  constructor(callbacks: LiveAudioCallbacks) {
    this.callbacks = callbacks;
  }

  getStatus(): LiveSessionStatus {
    return this.status;
  }

  private setStatus(next: LiveSessionStatus, detail?: string) {
    this.status = next;
    this.callbacks.onStatusChange(next, detail);
  }

  /**
   * Synchroner AudioContext-Unlock im Benutzer-Klick-Kontext (Safari/macOS Autoplay-Schutz).
   */
  unlockAudioOnUserGesture() {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio API wird von diesem Browser nicht unterstützt.');
    }
    if (!this.playbackCtx || this.playbackCtx.state === 'closed') {
      this.playbackCtx = new AudioCtx();
    }
    if (this.playbackCtx.state === 'suspended') {
      this.playbackCtx.resume().catch(() => {});
    }
    // 1-Sample Silent-Buffer im Klick-Kontext abspielen, damit Safari/Chrome die Audioausgabe sicher entsperren
    try {
      const silent = this.playbackCtx.createBuffer(1, 1, this.playbackCtx.sampleRate);
      const src = this.playbackCtx.createBufferSource();
      src.buffer = silent;
      src.connect(this.playbackCtx.destination);
      src.start(0);
    } catch {
      // Ignorieren
    }
  }

  async start(
    context: LiveSessionContextPayload,
    initialPromptText?: string,
    directOptions?: LiveDirectOptions
  ) {
    this.stop(false);
    this.closedManually = false;
    this.reconnectAttempts = 0;
    this.lastContext = context;
    this.directConfig = directOptions?.apiKey ? directOptions : null;
    this.directModelIndex = 0;

    try {
      this.unlockAudioOnUserGesture();
    } catch (err) {
      this.setStatus('error', err instanceof Error ? err.message : 'Audio nicht verfügbar');
      this.callbacks.onError('Dieser Browser unterstützt die benötigte Web-Audio-API nicht.');
      return;
    }

    await this.openConnection(context, initialPromptText);
  }

  private buildDirectSessionUpdatePayload(modelName: string, context: LiveSessionContextPayload) {
    const isPreview = modelName.includes('preview');
    const instructions = buildSystemPrompt({
      ...context,
      isLiveVoice: true
    });
    if (isPreview) {
      return {
        type: 'session.update',
        session: {
          modalities: ['text', 'audio'],
          instructions,
          voice: 'alloy',
          input_audio_format: 'pcm16',
          output_audio_format: 'pcm16',
          input_audio_transcription: { model: 'whisper-1', language: 'de' },
          turn_detection: {
            type: 'server_vad',
            silence_duration_ms: 700
          },
          tools: LIVE_ORDER_TOOLS,
          tool_choice: 'auto'
        }
      };
    }
    return {
      type: 'session.update',
      session: {
        type: 'realtime',
        output_modalities: ['audio'],
        instructions,
        audio: {
          input: {
            format: { type: 'audio/pcm', rate: 24000 },
            transcription: { model: 'gpt-4o-transcribe', language: 'de' },
            turn_detection: {
              type: 'server_vad',
              silence_duration_ms: 700
            }
          },
          output: {
            format: { type: 'audio/pcm', rate: 24000 },
            voice: 'alloy'
          }
        },
        tools: LIVE_ORDER_TOOLS,
        tool_choice: 'auto'
      }
    };
  }

  private playIncomingAudioChunk(base64Data: string, mimeType = 'audio/pcm;rate=24000') {
    if (!this.playbackCtx) return;
    this.flushUserTranscript();
    if (!this.player) {
      this.isAiSpeaking = true;
      this.bargeInLoudFrames = 0;
      this.setStatus('speaking');
      this.player = new ProgressivePcmPlayer(
        this.playbackCtx,
        () => {
          this.isAiSpeaking = false;
          this.muteMicUntilMs = Date.now() + 220;
          this.player = null;
          if (!this.closedManually) {
            this.setStatus(this.muted ? 'muted' : 'listening');
          }
        },
        (lvl) => this.callbacks.onAudioLevel(lvl)
      );
    }
    this.player.pushBase64Chunk(base64Data, mimeType);
  }

  private async openConnection(context: LiveSessionContextPayload, initialPromptText?: string) {
    if (this.closedManually) return;
    this.setupComplete = false;
    this.setStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    // Mikrofon vorab prüfen und anfordern
    const micOk = await this.startMicCapture();
    if (!micOk) {
      this.setStatus('error', 'Mikrofonzugriff verweigert oder kein Mikrofon verfügbar');
      return;
    }
    if (this.closedManually) {
      this.cleanupMic();
      return;
    }

    const directModels = this.directConfig?.models ?? [
      'gpt-realtime',
      'gpt-realtime-mini',
      'gpt-4o-mini-realtime-preview'
    ];
    const directModel = directModels[this.directModelIndex] ?? directModels[0];

    let ws: WebSocket;
    if (this.directConfig) {
      const isPreview = directModel.includes('preview');
      const protocols = isPreview
        ? ['realtime', `openai-insecure-api-key.${this.directConfig.apiKey}`, 'openai-beta.realtime-v1']
        : ['realtime', `openai-insecure-api-key.${this.directConfig.apiKey}`];
      ws = new WebSocket(
        `wss://api.openai.com/v1/realtime?model=${encodeURIComponent(directModel)}`,
        protocols
      );
    } else {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/live`;
      ws = new WebSocket(wsUrl);
    }
    this.ws = ws;

    this.setupTimer = setTimeout(() => {
      if (!this.setupComplete && !this.closedManually && this.ws === ws) {
        this.callbacks.onError('Zeitüberschreitung beim Verbindungsaufbau zur Live-Sprache.');
        this.handleUnexpectedDisconnect();
      }
    }, 8000);

    ws.onopen = () => {
      if (this.closedManually || this.ws !== ws) return;
      this.setStatus('connected', 'Verbindung hergestellt, initialisiere Session…');
      if (!this.directConfig) {
        ws.send(
          JSON.stringify({
            type: 'init',
            context,
            voiceName: 'alloy',
            silenceDurationMs: 700,
            responseModalities: ['AUDIO']
          })
        );
      }
    };

    ws.onmessage = async (ev) => {
      if (this.closedManually || this.ws !== ws) return;
      const rawText = typeof ev.data === 'string' ? ev.data : await (ev.data as Blob).text();
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        return;
      }

      // Direkte OpenAI Realtime WebSocket-Events (Browser-Direktmodus auf GitHub Pages)
      if (this.directConfig) {
        const evtType = typeof msg.type === 'string' ? msg.type : '';
        if (evtType === 'session.created') {
          const activeCtx = this.lastContext ?? context;
          ws.send(JSON.stringify(this.buildDirectSessionUpdatePayload(directModel, activeCtx)));
          return;
        }
        if (evtType === 'session.updated') {
          if (!this.setupComplete) {
            this.setupComplete = true;
            this.reconnectAttempts = 0;
            if (this.setupTimer) {
              clearTimeout(this.setupTimer);
              this.setupTimer = null;
            }
            this.callbacks.onModelMeta?.(directModel);
            this.setStatus(this.muted ? 'muted' : 'listening');
            if (initialPromptText) {
              this.sendTextTurn(initialPromptText);
            }
          }
          return;
        }
        if (evtType === 'error') {
          const errObj = msg.error as { message?: string } | undefined;
          const errMsg = errObj?.message || 'OpenAI Realtime-Fehler.';
          if (!this.setupComplete && this.directModelIndex + 1 < directModels.length) {
            this.directModelIndex++;
            this.cleanupWebSocket();
            void this.openConnection(this.lastContext ?? context, initialPromptText);
            return;
          }
          this.callbacks.onError(errMsg);
          this.setStatus('error', errMsg);
          this.stop(false);
          return;
        }
        if (evtType === 'input_audio_buffer.speech_started') {
          this.stopPlayback();
          this.flushAssistantTranscript(true);
          this.setStatus(this.muted ? 'muted' : 'listening');
          return;
        }
        if (evtType === 'response.output_audio.delta' || evtType === 'response.audio.delta') {
          const delta = typeof msg.delta === 'string' ? msg.delta : '';
          if (delta) {
            this.playIncomingAudioChunk(delta, 'audio/pcm;rate=24000');
          }
          return;
        }
        if (
          evtType === 'response.output_audio_transcript.delta' ||
          evtType === 'response.audio_transcript.delta'
        ) {
          const delta = typeof msg.delta === 'string' ? msg.delta : '';
          if (delta) {
            this.flushUserTranscript();
            this.currentAssistantTranscript = mergeTranscriptDelta(
              this.currentAssistantTranscript,
              delta
            );
            const clean = sanitizeSpokenText(this.currentAssistantTranscript);
            if (clean) {
              this.callbacks.onAssistantTranscript(clean, false);
            }
          }
          return;
        }
        if (evtType === 'conversation.item.input_audio_transcription.completed') {
          const transcript = typeof msg.transcript === 'string' ? msg.transcript : '';
          if (transcript) {
            this.currentUserTranscript = transcript;
            const clean = transcript.replace(/\s+/g, ' ').trim();
            if (clean) {
              this.callbacks.onUserTranscript(clean, false);
            }
          }
          return;
        }
        if (evtType === 'response.function_call_arguments.done') {
          const callId = typeof msg.call_id === 'string' ? msg.call_id : '';
          const fnName = typeof msg.name === 'string' ? msg.name : '';
          let args: Record<string, unknown> = {};
          if (typeof msg.arguments === 'string' && msg.arguments.trim()) {
            try {
              args = JSON.parse(msg.arguments) as Record<string, unknown>;
            } catch {
              args = {};
            }
          }
          if (callId && fnName && this.callbacks.onToolCall) {
            const responses = this.callbacks.onToolCall([{ id: callId, name: fnName, args }]);
            for (const resp of responses) {
              ws.send(
                JSON.stringify({
                  type: 'conversation.item.create',
                  item: {
                    type: 'function_call_output',
                    call_id: resp.id,
                    output: JSON.stringify(resp.response)
                  }
                })
              );
            }
            ws.send(JSON.stringify({ type: 'response.create' }));
          }
          return;
        }
        if (evtType === 'response.done') {
          this.flushUserTranscript();
          this.flushAssistantTranscript(true);
          if (this.player) {
            this.player.finishTurn();
          } else {
            this.isAiSpeaking = false;
            this.setStatus(this.muted ? 'muted' : 'listening');
          }
        }
        return;
      }

      if (msg.type === 'proxyError') {
        const errMsg = typeof msg.message === 'string' ? msg.message : 'Live-Proxy-Fehler';
        this.callbacks.onError(errMsg);
        this.setStatus('error', errMsg);
        this.stop(false);
        return;
      }

      if (msg.setupComplete !== undefined) {
        this.setupComplete = true;
        this.reconnectAttempts = 0;
        if (this.setupTimer) {
          clearTimeout(this.setupTimer);
          this.setupTimer = null;
        }
        const meta = msg.proxyMeta as { modelUsed?: string } | undefined;
        if (meta?.modelUsed) {
          this.callbacks.onModelMeta?.(meta.modelUsed);
        }
        this.setStatus(this.muted ? 'muted' : 'listening');
        if (initialPromptText) {
          this.sendTextTurn(initialPromptText);
        }
        return;
      }

      const tc = msg.toolCall as { functionCalls?: LiveFunctionCall[] } | undefined;
      if (tc?.functionCalls && tc.functionCalls.length > 0 && this.callbacks.onToolCall) {
        const responses = this.callbacks.onToolCall(tc.functionCalls);
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(
            JSON.stringify({
              toolResponse: {
                functionResponses: responses.map((r) => ({
                  id: r.id,
                  name: r.name,
                  response: { output: r.response }
                }))
              }
            })
          );
        }
        return;
      }

      if (msg.toolCallCancellation) {
        return;
      }

      const sc = msg.serverContent as Record<string, unknown> | undefined;
      if (!sc) return;

      if (sc.interrupted) {
        this.stopPlayback();
        this.flushAssistantTranscript(true);
        this.setStatus(this.muted ? 'muted' : 'listening');
      }

      const inTrans = sc.inputTranscription as { text?: string } | undefined;
      if (inTrans?.text) {
        this.currentUserTranscript = mergeTranscriptDelta(this.currentUserTranscript, inTrans.text);
        const clean = this.currentUserTranscript.replace(/\s+/g, ' ').trim();
        if (clean) {
          this.callbacks.onUserTranscript(clean, false);
        }
      }

      const outTrans = sc.outputTranscription as { text?: string } | undefined;
      if (outTrans?.text) {
        this.flushUserTranscript();
        this.currentAssistantTranscript = mergeTranscriptDelta(
          this.currentAssistantTranscript,
          outTrans.text
        );
        const clean = sanitizeSpokenText(this.currentAssistantTranscript);
        if (clean) {
          this.callbacks.onAssistantTranscript(clean, false);
        }
      }

      const modelTurn = sc.modelTurn as { parts?: Array<Record<string, unknown>> } | undefined;
      if (modelTurn?.parts) {
        for (const part of modelTurn.parts) {
          const inlineData = part.inlineData as { data?: string; mimeType?: string } | undefined;
          if (inlineData?.data && this.playbackCtx) {
            this.playIncomingAudioChunk(inlineData.data, inlineData.mimeType || 'audio/pcm;rate=24000');
          } else if (typeof part.text === 'string' && !part.thought && !outTrans) {
            this.flushUserTranscript();
            this.currentAssistantTranscript = mergeTranscriptDelta(
              this.currentAssistantTranscript,
              part.text
            );
            const clean = sanitizeSpokenText(this.currentAssistantTranscript);
            if (clean) {
              this.callbacks.onAssistantTranscript(clean, false);
            }
          }
        }
      }

      if (sc.turnComplete) {
        this.flushUserTranscript();
        this.flushAssistantTranscript(true);
        if (this.player) {
          this.player.finishTurn();
        } else {
          this.isAiSpeaking = false;
          this.setStatus(this.muted ? 'muted' : 'listening');
        }
      }
    };

    ws.onerror = () => {
      if (this.closedManually || this.ws !== ws) return;
      this.handleUnexpectedDisconnect();
    };

    ws.onclose = (ev) => {
      if (this.closedManually || this.ws !== ws) return;
      if (ev.code === 1000) {
        this.stop(true);
        return;
      }
      if (ev.code === 1008) {
        this.setStatus('error', ev.reason || 'Fehlender API-Key');
        this.stop(false);
        return;
      }
      this.handleUnexpectedDisconnect();
    };
  }

  private handleUnexpectedDisconnect() {
    if (this.closedManually) return;
    this.cleanupWebSocket();
    this.stopPlayback();

    if (this.reconnectAttempts < this.maxReconnectAttempts && this.lastContext) {
      this.reconnectAttempts++;
      this.setStatus(
        'reconnecting',
        `Verbindung unterbrochen – Wiederverbindung (${this.reconnectAttempts}/${this.maxReconnectAttempts})…`
      );
      this.reconnectTimer = setTimeout(() => {
        if (!this.closedManually && this.lastContext) {
          this.openConnection(this.lastContext);
        }
      }, 900 * this.reconnectAttempts);
    } else {
      this.cleanupMic();
      this.setStatus('error', 'Live-Verbindung beendet. Du kannst nahtlos im Textmodus fortfahren.');
      this.callbacks.onError('Live-Sprachverbindung wurde unterbrochen. Auftragsdaten bleiben erhalten.');
    }
  }

  private flushUserTranscript() {
    const clean = this.currentUserTranscript.replace(/\s+/g, ' ').trim();
    this.currentUserTranscript = '';
    if (clean) {
      this.callbacks.onUserTranscript(clean, true);
    }
  }

  private flushAssistantTranscript(isFinal: boolean) {
    const clean = sanitizeSpokenText(this.currentAssistantTranscript);
    if (isFinal) this.currentAssistantTranscript = '';
    if (clean) {
      this.callbacks.onAssistantTranscript(clean, isFinal);
    }
  }

  setMuted(mute: boolean) {
    this.muted = mute;
    if (this.status === 'listening' || this.status === 'muted') {
      this.setStatus(mute ? 'muted' : 'listening');
    }
    if (mute) {
      this.callbacks.onAudioLevel(0);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  sendTextTurn(text: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupComplete) {
      return false;
    }
    this.setStatus('processing');
    if (this.directConfig) {
      this.ws.send(
        JSON.stringify({
          type: 'conversation.item.create',
          item: {
            type: 'message',
            role: 'user',
            content: [{ type: 'input_text', text }]
          }
        })
      );
      this.ws.send(JSON.stringify({ type: 'response.create' }));
    } else {
      this.ws.send(
        JSON.stringify({
          clientContent: {
            turns: [{ role: 'user', parts: [{ text }] }],
            turnComplete: true
          }
        })
      );
    }
    return true;
  }

  updateContext(context: LiveSessionContextPayload) {
    this.lastContext = context;
  }

  sendContextUpdate(context: LiveSessionContextPayload): boolean {
    this.lastContext = context;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupComplete) {
      return false;
    }
    try {
      if (this.directConfig) {
        const directModels = this.directConfig.models ?? [
          'gpt-realtime',
          'gpt-realtime-mini',
          'gpt-4o-mini-realtime-preview'
        ];
        const activeModel = directModels[this.directModelIndex] ?? directModels[0];
        const isPreview = activeModel.includes('preview');
        const instructions = buildSystemPrompt({
          ...context,
          isLiveVoice: true
        });
        this.ws.send(
          JSON.stringify({
            type: 'session.update',
            session: {
              ...(isPreview ? {} : { type: 'realtime' }),
              instructions
            }
          })
        );
      } else {
        this.ws.send(
          JSON.stringify({
            type: 'contextUpdate',
            context
          })
        );
      }
      return true;
    } catch {
      return false;
    }
  }

  private stopPlayback() {
    if (this.player) {
      this.player.stopImmediately();
      this.player = null;
    }
    this.isAiSpeaking = false;
    this.muteMicUntilMs = Date.now() + 220;
  }

  private async startMicCapture(): Promise<boolean> {
    if (this.micStream) return true;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      this.callbacks.onError('Kein Mikrofonzugriff in diesem Browser verfügbar.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        }
      });

      if (this.closedManually) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }

      if (!this.micCtx || this.micCtx.state === 'closed') {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.micCtx = new AudioCtx();
      }
      if (this.micCtx.state === 'suspended') {
        await this.micCtx.resume().catch(() => {});
      }

      const src = this.micCtx.createMediaStreamSource(stream);
      const silentGain = this.micCtx.createGain();
      silentGain.gain.value = 0.00001;

      const workletReady = await this.ensureMicWorklet(this.micCtx);
      if (workletReady && !this.closedManually) {
        try {
          const workletNode = new AudioWorkletNode(this.micCtx, 'backstuben-mic-capture', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            channelCount: 1
          });
          workletNode.port.onmessage = (ev) => {
            this.handlePcmSamples(ev.data as Float32Array, this.micCtx?.sampleRate || 48000);
          };
          src.connect(workletNode);
          workletNode.connect(silentGain);
          silentGain.connect(this.micCtx.destination);
          this.micStream = stream;
          this.micSource = src;
          this.workletNode = workletNode;
          this.silentGain = silentGain;
          return true;
        } catch {
          // Fallback zu ScriptProcessorNode unten
        }
      }

      const processor = this.micCtx.createScriptProcessor(2048, 1, 1);
      processor.onaudioprocess = (ev) => {
        const ch = ev.inputBuffer.getChannelData(0);
        this.handlePcmSamples(ch, this.micCtx?.sampleRate || 48000);
      };
      src.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(this.micCtx.destination);

      this.micStream = stream;
      this.micSource = src;
      this.processorNode = processor;
      this.silentGain = silentGain;
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.callbacks.onError('Mikrofonberechtigung wurde verweigert. Bitte im Browser freigeben oder Texteingabe nutzen.');
      } else {
        this.callbacks.onError('Kein Mikrofon gefunden oder Audioaufnahme nicht möglich.');
      }
      return false;
    }
  }

  private async ensureMicWorklet(audioCtx: AudioContext): Promise<boolean> {
    const marker = audioCtx as AudioContext & { _backstubenWorkletLoaded?: boolean };
    if (marker._backstubenWorkletLoaded) return true;
    if (!audioCtx.audioWorklet || typeof AudioWorkletNode !== 'function') return false;

    const code = `
      class BackstubenMicProcessor extends AudioWorkletProcessor {
        constructor() {
          super();
          this._buf = new Float32Array(2048);
          this._idx = 0;
        }
        process(inputs) {
          const ch = inputs[0] && inputs[0][0];
          if (!ch) return true;
          for (let i = 0; i < ch.length; i++) {
            this._buf[this._idx++] = ch[i];
            if (this._idx >= this._buf.length) {
              const out = this._buf.slice();
              this.port.postMessage(out, [out.buffer]);
              this._idx = 0;
            }
          }
          return true;
        }
      }
      registerProcessor('backstuben-mic-capture', BackstubenMicProcessor);
    `;
    const blobUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
    try {
      await audioCtx.audioWorklet.addModule(blobUrl);
      marker._backstubenWorkletLoaded = true;
      return true;
    } catch {
      return false;
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  }

  private handlePcmSamples(samples: Float32Array, sampleRate: number) {
    if (!samples || samples.length === 0 || this.closedManually) return;

    let sq = 0;
    for (let i = 0; i < samples.length; i++) sq += samples[i] * samples[i];
    const rms = Math.sqrt(sq / samples.length);

    if (!this.isAiSpeaking && !this.muted) {
      this.callbacks.onAudioLevel(Math.min(1, rms * 8));
    }

    if (this.muted || !this.setupComplete || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return;
    }

    // Echo-Gate + Barge-In (wie Referenzprojekt)
    const nowMs = Date.now();
    const inEchoWindow = this.isAiSpeaking || nowMs < this.muteMicUntilMs;
    if (inEchoWindow) {
      if (rms >= 0.085) {
        this.bargeInLoudFrames++;
      } else {
        this.bargeInLoudFrames = 0;
      }
      if (this.bargeInLoudFrames < 3) return;
    } else {
      this.bargeInLoudFrames = 0;
    }

    const pcmBytes = downsampleFloat32ToInt16Pcm(samples, sampleRate, 24000);
    const b64 = uint8ToBase64(pcmBytes);
    try {
      if (this.directConfig) {
        this.ws.send(
          JSON.stringify({
            type: 'input_audio_buffer.append',
            audio: b64
          })
        );
      } else {
        this.ws.send(
          JSON.stringify({
            realtimeInput: {
              audio: {
                mimeType: 'audio/pcm;rate=24000',
                data: b64
              }
            }
          })
        );
      }
    } catch {
      // Ignorieren
    }
  }

  private cleanupMic() {
    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {
        // Ignorieren
      }
      this.workletNode = null;
    }
    if (this.processorNode) {
      try {
        this.processorNode.onaudioprocess = null;
        this.processorNode.disconnect();
      } catch {
        // Ignorieren
      }
      this.processorNode = null;
    }
    if (this.silentGain) {
      try {
        this.silentGain.disconnect();
      } catch {
        // Ignorieren
      }
      this.silentGain = null;
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // Ignorieren
      }
      this.micSource = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignorieren
        }
      });
      this.micStream = null;
    }
    if (this.micCtx) {
      try {
        void this.micCtx.close();
      } catch {
        // Ignorieren
      }
      this.micCtx = null;
    }
    this.callbacks.onAudioLevel(0);
  }

  private cleanupWebSocket() {
    if (this.setupTimer) {
      clearTimeout(this.setupTimer);
      this.setupTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
          this.ws.close(1000, 'Client ended session');
        }
      } catch {
        // Ignorieren
      }
      this.ws = null;
    }
  }

  stop(markEnded = true) {
    this.closedManually = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.flushUserTranscript();
    this.flushAssistantTranscript(true);
    this.stopPlayback();
    this.cleanupMic();
    this.cleanupWebSocket();
    if (markEnded) {
      this.setStatus('ended');
    }
  }
}
