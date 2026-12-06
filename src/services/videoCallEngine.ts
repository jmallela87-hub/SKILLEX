import type { RealtimeChannel } from '@supabase/supabase-js';
import { sendVideoCallSignal } from '@/services/videoCalls';
import { supabase } from '@/lib/supabase';

export type VideoConnectionState =
  | 'new'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'reconnecting'
  | 'failed'
  | 'closed';

export type VideoQuality = 'high' | 'balanced' | 'limited';

interface VideoCallEngineOptions {
  channel: RealtimeChannel;
  onRemoteStream: (stream: MediaStream) => void;
  onStateChange?: (state: VideoConnectionState) => void;
  onVideoQualityChange?: (quality: VideoQuality) => void;
  onError?: (error: Error) => void;
  canRestartIce?: boolean;
}

export class VideoCallEngine {
  private peer: RTCPeerConnection;
  private localStream: MediaStream | null = null;
  private remoteStream = new MediaStream();
  private mediaStart: Promise<void> | null = null;
  private remoteDescriptionSet = false;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private closed = false;
  private muted = false;
  private videoEnabled = true;
  private facingMode: 'user' | 'environment' = 'user';
  private turnixConfig: Promise<void> | null = null;
  private qualityTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private bandwidthLimitedPolls = 0;
  private recoveryPolls = 0;
  private quality: VideoQuality = 'high';

  constructor(private options: VideoCallEngineOptions) {
    this.peer = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });

    this.peer.ontrack = (event) => {
      const stream = event.streams[0] ?? this.remoteStream;
      if (!event.streams[0] && !stream.getTracks().some((track) => track.id === event.track.id)) {
        stream.addTrack(event.track);
      }
      this.options.onRemoteStream(stream);
    };

    this.peer.onicecandidate = (event) => {
      if (!event.candidate || this.closed) return;

      void sendVideoCallSignal(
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
        this.startQualityMonitor();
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

  private scheduleIceRestart(delay: number): void {
    if (this.closed || !this.options.canRestartIce || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.peer.connectionState === 'connected') return;
      if (this.reconnectAttempts >= 2) {
        this.options.onStateChange?.('failed');
        this.reportError(new Error('Video connection could not be restored.'));
        return;
      }
      void this.restartIce();
    }, delay);
  }

  private async restartIce(): Promise<void> {
    if (this.closed || !this.options.canRestartIce) return;
    this.reconnectAttempts += 1;
    try {
      this.peer.restartIce();
      const offer = await this.peer.createOffer({ iceRestart: true });
      await this.peer.setLocalDescription(offer);
      await sendVideoCallSignal(this.options.channel, 'offer', {
        description: this.peer.localDescription?.toJSON(),
      });
      // Give ICE a few seconds to recover before trying once more.
      this.scheduleIceRestart(7000);
    } catch (error) {
      this.reportError(error);
      this.scheduleIceRestart(1500);
    }
  }

  private startQualityMonitor(): void {
    if (this.qualityTimer !== null || this.closed) return;
    const update = () => { void this.updateVideoQuality(); };
    update();
    this.qualityTimer = window.setInterval(update, 5000);
  }

  private async updateVideoQuality(): Promise<void> {
    const sender = this.peer.getSenders().find((item) => item.track?.kind === 'video');
    if (!sender?.track || this.closed) return;

    try {
      const stats = await this.peer.getStats(sender.track);
      let availableBitrate: number | null = null;
      let bandwidthLimited = false;
      stats.forEach((report) => {
        if (report.type === 'candidate-pair' && report.state === 'succeeded'
          && (report.selected || report.nominated)
          && typeof report.availableOutgoingBitrate === 'number') {
          availableBitrate = Math.max(availableBitrate ?? 0, report.availableOutgoingBitrate);
        }
        if (report.type === 'outbound-rtp' && (report.kind === 'video' || report.mediaType === 'video')
          && report.qualityLimitationReason === 'bandwidth') {
          bandwidthLimited = true;
        }
      });

      this.bandwidthLimitedPolls = bandwidthLimited
        ? this.bandwidthLimitedPolls + 1
        : 0;
      let next: VideoQuality = this.quality;
      if (availableBitrate !== null && availableBitrate > 2_700_000) {
        this.recoveryPolls += 1;
        if (this.recoveryPolls >= 2) next = 'high';
      } else {
        this.recoveryPolls = 0;
        // Don't reduce resolution based on a single noisy bandwidth estimate.
        // Wait for repeated reports that the encoder is actually bandwidth-limited.
        if (this.bandwidthLimitedPolls >= 3) {
          next = availableBitrate !== null && availableBitrate < 1_000_000
            ? 'limited'
            : 'balanced';
        }
      }
      if (next === this.quality) return;

      const parameters = sender.getParameters();
      const encoding = parameters.encodings[0];
      if (!encoding) return;
      const profile = next === 'high'
        ? { bitrate: 3_000_000, scale: 1 }
        : next === 'balanced'
          ? { bitrate: 1_800_000, scale: 1.5 }
          : { bitrate: 900_000, scale: 2 };
      const networkCap = this.bandwidthLimitedPolls < 3 || availableBitrate === null
        ? profile.bitrate
        : Math.max(500_000, Math.floor(availableBitrate * 0.8));
      encoding.maxBitrate = Math.min(profile.bitrate, networkCap);
      encoding.maxFramerate = next === 'limited' ? 24 : 30;
      encoding.scaleResolutionDownBy = profile.scale;
      parameters.degradationPreference = 'maintain-resolution';
      await sender.setParameters(parameters);
      this.quality = next;
      this.options.onVideoQualityChange?.(next);
    } catch (error) {
      console.warn('Could not adapt video quality to current network:', error);
    }
  }

  private async configureTurnix(): Promise<void> {
    if (!this.turnixConfig) {
      this.turnixConfig = (async () => {
        const { data, error } = await supabase.functions.invoke('turnix-ice');

        if (error) throw error;

        const turnServers = data?.iceServers;
        if (!Array.isArray(turnServers) || turnServers.length === 0) {
          throw new Error('Turnix returned no ICE servers.');
        }

        this.peer.setConfiguration({
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            ...turnServers,
          ],
        });
      })();
    }

    try {
      await this.turnixConfig;
    } catch (error) {
      console.warn('Turnix unavailable; continuing with STUN:', error);
      this.turnixConfig = Promise.resolve();
    }
  }

  async startMedia(): Promise<void> {
    if (this.closed) throw new Error('Call engine is closed.');
    if (this.localStream) return;
    if (this.mediaStart) return this.mediaStart;

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera and microphone access requires HTTPS or localhost.');
    }

    const start = (async () => {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
        video: {
          facingMode: this.facingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30, max: 30 },
        },
      });

      if (this.closed) {
        stream.getTracks().forEach((track) => track.stop());
        throw new Error('Call ended before camera access completed.');
      }

      this.localStream = stream;
      for (const track of stream.getTracks()) {
        if (track.kind === 'audio') track.enabled = !this.muted;
        if (track.kind === 'video') {
          track.enabled = this.videoEnabled;
          track.contentHint = 'detail';
        }
        const sender = this.peer.addTrack(track, stream);
        if (track.kind === 'video') await this.optimizeVideoSender(sender);
      }
    })();
    this.mediaStart = start;
    try {
      await start;
    } finally {
      if (this.mediaStart === start) this.mediaStart = null;
    }
  }

  private async optimizeVideoSender(sender: RTCRtpSender): Promise<void> {
    try {
      const parameters = sender.getParameters();
      const encoding = parameters.encodings[0];
      if (!encoding) return;

      // Allow enough bandwidth for a detailed 1080p stream. WebRTC's congestion
      // control still lowers the bitrate automatically on slower connections.
      encoding.maxBitrate = 3_000_000;
      encoding.maxFramerate = 30;
      parameters.degradationPreference = 'maintain-resolution';
      await sender.setParameters(parameters);
    } catch (error) {
      // Some browsers reject optional sender tuning; the call can still proceed
      // with its normal negotiated video settings.
      console.warn('Could not apply enhanced video quality settings:', error);
    }
  }

  async createOffer(): Promise<void> {
    await this.startMedia();
    await this.configureTurnix();

    const offer = await this.peer.createOffer();
    await this.peer.setLocalDescription(offer);

    await sendVideoCallSignal(this.options.channel, 'offer', {
      description: this.peer.localDescription?.toJSON(),
    });
  }

  async handleOffer(description: RTCSessionDescriptionInit): Promise<void> {
    if (this.closed || !description) return;

    await this.startMedia();
    await this.configureTurnix();
    await this.peer.setRemoteDescription(description);
    this.remoteDescriptionSet = true;
    await this.flushPendingCandidates();

    const answer = await this.peer.createAnswer();
    await this.peer.setLocalDescription(answer);

    await sendVideoCallSignal(this.options.channel, 'answer', {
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
    this.muted = muted;
    this.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }

  setVideoEnabled(enabled: boolean): void {
    this.videoEnabled = enabled;
    this.localStream?.getVideoTracks().forEach((track) => {
      track.enabled = enabled;
    });
  }

  async switchCamera(): Promise<void> {
    if (this.closed) throw new Error('Call engine is closed.');
    if (!this.localStream) throw new Error('Camera is not started.');

    const nextFacingMode = this.facingMode === 'user' ? 'environment' : 'user';

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: nextFacingMode },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
        frameRate: { ideal: 30, max: 30 },
      },
    });

    const nextTrack = stream.getVideoTracks()[0];
    if (!nextTrack) {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error('The selected camera is unavailable.');
    }

    const sender = this.peer.getSenders().find(
      (item) => item.track?.kind === 'video',
    );

    if (!sender) {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error('Video track is unavailable.');
    }

    try {
      nextTrack.contentHint = 'detail';
      await sender.replaceTrack(nextTrack);

      const oldTrack = this.localStream.getVideoTracks()[0];
      if (oldTrack) {
        this.localStream.removeTrack(oldTrack);
        oldTrack.stop();
      }

      nextTrack.enabled = this.videoEnabled;
      this.localStream.addTrack(nextTrack);
      this.facingMode = nextFacingMode;
    } catch (error) {
      nextTrack.stop();
      throw error;
    }
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;

    this.localStream?.getTracks().forEach((track) => track.stop());
    this.localStream = null;

    if (this.qualityTimer !== null) window.clearInterval(this.qualityTimer);
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.qualityTimer = null;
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
