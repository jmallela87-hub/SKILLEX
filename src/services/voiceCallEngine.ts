import type { RealtimeChannel } from '@supabase/supabase-js';
import { sendCallSignal } from '@/services/voiceCalls';
import { supabase } from '@/lib/supabase';

export type VoiceConnectionState =
  | 'new'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'reconnecting'
  | 'failed'
  | 'closed';

interface VoiceCallEngineOptions {
  channel: RealtimeChannel;
  onRemoteStream: (stream: MediaStream) => void;
  onStateChange?: (state: VoiceConnectionState) => void;
  onError?: (error: Error) => void;
  canRestartIce?: boolean;
}

export class VoiceCallEngine {
  private peer: RTCPeerConnection;
  private localStream: MediaStream | null = null;
  private remoteDescriptionSet = false;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private closed = false;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private turnConfig: Promise<void> | null = null;

  constructor(private options: VoiceCallEngineOptions) {
    this.peer = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });

    this.peer.ontrack = (event) => {
      const stream = event.streams[0];
      if (stream) this.options.onRemoteStream(stream);
    };

    this.peer.onicecandidate = (event) => {
      if (!event.candidate || this.closed) return;

      void sendCallSignal(
        this.options.channel,
        'ice-candidate',
        event.candidate.toJSON(),
      ).catch((error: unknown) => this.reportError(error));
    };

    this.peer.onconnectionstatechange = () => {
      const state = this.peer.connectionState;
      if (state === 'connected') {
        this.reconnectAttempts = 0;
        if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
        this.options.onStateChange?.('connected');
        return;
      }

      if (state === 'disconnected' || state === 'failed') {
        this.options.onStateChange?.('reconnecting');
        if (this.options.canRestartIce) this.scheduleIceRestart(state === 'failed' ? 0 : 1800);
        return;
      }

      this.options.onStateChange?.(state);
    };

    this.options.channel
      .on('broadcast', { event: 'offer' }, ({ payload }) => {
        void this.handleOffer(payload?.description).catch((error: unknown) =>
          this.reportError(error),
        );
      })
      .on('broadcast', { event: 'answer' }, ({ payload }) => {
        void this.handleAnswer(payload?.description).catch((error: unknown) =>
          this.reportError(error),
        );
      })
      .on('broadcast', { event: 'ice-candidate' }, ({ payload }) => {
        void this.handleIceCandidate(payload).catch((error: unknown) =>
          this.reportError(error),
        );
      });
  }

  private async configureTurn(): Promise<void> {
    if (!this.turnConfig) {
      this.turnConfig = (async () => {
        const { data, error } = await supabase.functions.invoke('turnix-ice');
        if (error) throw error;
        if (!Array.isArray(data?.iceServers) || data.iceServers.length === 0) {
          throw new Error('Turnix returned no ICE servers.');
        }
        this.peer.setConfiguration({
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            ...data.iceServers,
          ],
        });
      })();
    }
    try {
      await this.turnConfig;
    } catch (error) {
      console.warn('Turnix unavailable; continuing with STUN:', error);
      this.turnConfig = Promise.resolve();
    }
  }

  private scheduleIceRestart(delay: number): void {
    if (this.closed || !this.options.canRestartIce || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.peer.connectionState === 'connected') return;
      if (this.reconnectAttempts >= 2) {
        this.options.onStateChange?.('failed');
        this.reportError(new Error('Voice connection could not be restored.'));
        return;
      }
      void this.restartIce();
    }, delay);
  }

  private async restartIce(): Promise<void> {
    if (this.closed || !this.options.canRestartIce) return;
    this.reconnectAttempts += 1;
    try {
      await this.configureTurn();
      this.peer.restartIce();
      const offer = await this.peer.createOffer({ iceRestart: true });
      await this.peer.setLocalDescription(offer);
      await sendCallSignal(this.options.channel, 'offer', {
        description: this.peer.localDescription?.toJSON(),
      });
      this.scheduleIceRestart(7000);
    } catch (error) {
      this.reportError(error);
      this.scheduleIceRestart(1500);
    }
  }

  async startMicrophone(): Promise<void> {
    if (this.closed) throw new Error('Call engine is closed.');
    if (this.localStream) return;

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access requires HTTPS or localhost.');
    }

    this.localStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    for (const track of this.localStream.getAudioTracks()) {
      this.peer.addTrack(track, this.localStream);
    }
  }

  async createOffer(): Promise<void> {
    await this.startMicrophone();
    await this.configureTurn();

    const offer = await this.peer.createOffer();
    await this.peer.setLocalDescription(offer);

    await sendCallSignal(this.options.channel, 'offer', {
      description: this.peer.localDescription?.toJSON(),
    });
  }

  async handleOffer(description: RTCSessionDescriptionInit): Promise<void> {
    if (this.closed || !description) return;

    await this.startMicrophone();
    await this.configureTurn();
    await this.peer.setRemoteDescription(description);
    this.remoteDescriptionSet = true;
    await this.flushPendingCandidates();

    const answer = await this.peer.createAnswer();
    await this.peer.setLocalDescription(answer);

    await sendCallSignal(this.options.channel, 'answer', {
      description: this.peer.localDescription?.toJSON(),
    });
  }

  async handleAnswer(description: RTCSessionDescriptionInit): Promise<void> {
    if (this.closed || !description) return;

    await this.peer.setRemoteDescription(description);
    this.remoteDescriptionSet = true;
    await this.flushPendingCandidates();
  }

  async handleIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (this.closed || !candidate) return;

    if (!this.remoteDescriptionSet || !this.matchesRemoteIceGeneration(candidate)) {
      this.pendingCandidates.push(candidate);
      return;
    }

    await this.peer.addIceCandidate(candidate);
  }

  private async flushPendingCandidates(): Promise<void> {
    const candidates = this.pendingCandidates.splice(0);
    for (const candidate of candidates.filter((item) => this.matchesRemoteIceGeneration(item))) {
      await this.peer.addIceCandidate(candidate);
    }
  }

  private matchesRemoteIceGeneration(candidate: RTCIceCandidateInit): boolean {
    const usernameFragment = candidate.usernameFragment
      ?? (candidate.candidate ?? '').match(/\bufrag\s+(\S+)/)?.[1];
    if (!usernameFragment) return true;
    const remoteSdp = this.peer.remoteDescription?.sdp;
    if (!remoteSdp) return false;
    const remoteFragments = [...remoteSdp.matchAll(/^a=ice-ufrag:(\S+)/gm)].map((match) => match[1]);
    return remoteFragments.length === 0 || remoteFragments.includes(usernameFragment);
  }

  setMuted(muted: boolean): void {
    this.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;

    this.localStream?.getTracks().forEach((track) => track.stop());
    this.localStream = null;

    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;

    this.peer.ontrack = null;
    this.peer.onicecandidate = null;
    this.peer.onconnectionstatechange = null;
    this.peer.close();

    this.options.onStateChange?.('closed');
  }

  private reportError(error: unknown): void {
    const normalized =
      error instanceof Error ? error : new Error(String(error));
    this.options.onError?.(normalized);
  }
}
