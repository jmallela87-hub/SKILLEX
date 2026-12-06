import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Video, VideoOff, Mic, MicOff, PhoneOff,
  Maximize2, SwitchCamera, Volume2, VolumeX,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { getProfileCards } from '@/services/profiles';
import {
  respondVideoCall, getVideoCall, endVideoCall,
  subscribeToIncomingVideoCalls, subscribeToVideoCallUpdates,
  createVideoCallSignalChannel, waitForVideoCallSignalChannel,
  removeVideoCallChannel, type VideoCall,
} from '@/services/videoCalls';
import { VideoCallEngine, type VideoConnectionState, type VideoQuality } from '@/services/videoCallEngine';
import type { ProfileCard } from '@/types';
import type { RealtimeChannel } from '@supabase/supabase-js';

const TERMINAL = ['rejected', 'missed', 'cancelled', 'ended', 'failed'];
const RING_TIMEOUT_MS = 30_000;
const MEDIA_START_TIMEOUT_MS = 25_000;

export function VideoCallManager() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const callId = params.get('videoCall');

  const [incoming, setIncoming] = useState<VideoCall | null>(null);
  const [caller, setCaller] = useState<ProfileCard | null>(null);
  const [activeCall, setActiveCall] = useState<VideoCall | null>(null);
  const [outgoingCall, setOutgoingCall] = useState<VideoCall | null>(null);
  const [connection, setConnection] = useState<VideoConnectionState>('new');
  const [quality, setQuality] = useState<VideoQuality>('high');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteVideoSize, setRemoteVideoSize] = useState<{ width: number; height: number } | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);

  const engineRef = useRef<VideoCallEngine | null>(null);
  const signalRef = useRef<RealtimeChannel | null>(null);
  const statusRef = useRef<RealtimeChannel | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const outgoingRef = useRef<string | null>(null);
  const offerRef = useRef<string | null>(null);
  const callConnectedAtRef = useRef<number | null>(null);

  const cleanup = useCallback(() => {
    engineRef.current?.close();
    engineRef.current = null;
    if (signalRef.current) removeVideoCallChannel(signalRef.current);
    if (statusRef.current) removeVideoCallChannel(statusRef.current);
    signalRef.current = null;
    statusRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setActiveCall(null);
    setOutgoingCall(null);
    setConnection('closed');
    setQuality('high');
    setMuted(false);
    setCameraOn(true);
    setSpeakerOn(false);
    setSeconds(0);
    callConnectedAtRef.current = null;
  }, []);

  useEffect(() => {
    if (!localStream || !localVideoRef.current) return;
    localVideoRef.current.srcObject = localStream;
    void localVideoRef.current.play().catch(() => undefined);
  }, [localStream]);

  useEffect(() => {
    if (!remoteStream || !remoteVideoRef.current) return;
    const video = remoteVideoRef.current;
    video.srcObject = remoteStream;
    const updateDimensions = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setRemoteVideoSize({ width: video.videoWidth, height: video.videoHeight });
      }
    };
    video.addEventListener('loadedmetadata', updateDimensions);
    video.addEventListener('resize', updateDimensions);
    updateDimensions();
    void video.play().catch(() => undefined);
    return () => {
      video.removeEventListener('loadedmetadata', updateDimensions);
      video.removeEventListener('resize', updateDimensions);
    };
  }, [remoteStream]);

  useEffect(() => {
    if (!remoteStream) setRemoteVideoSize(null);
  }, [remoteStream]);

  useEffect(() => {
    if (connection !== 'connected') return;
    callConnectedAtRef.current ??= Date.now();
    const timer = window.setInterval(() => {
      setSeconds(Math.floor((Date.now() - (callConnectedAtRef.current ?? Date.now())) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [connection]);

  useEffect(() => {
    if (!user) return;
    let mounted = true;

    const channel = subscribeToIncomingVideoCalls(user.id, async (call) => {
      if (!mounted || call.caller_id === user.id) return;
      setIncoming(call);
      try {
        const cards = await getProfileCards([call.caller_id]);
        if (mounted) setCaller(cards[call.caller_id] ?? null);
      } catch {
        if (mounted) setCaller(null);
      }
    });

    return () => {
      mounted = false;
      void channel.unsubscribe();
      cleanup();
    };
  }, [user, cleanup]);

  useEffect(() => {
    if (!incoming) return;
    const channel = subscribeToVideoCallUpdates(incoming.id, (updated) => {
      if (updated.status === 'accepted') {
        setIncoming(null);
        setCaller(null);
        return;
      }
      if (TERMINAL.includes(updated.status)) {
        setIncoming(null);
        setCaller(null);
        if (updated.status === 'missed') toast('Video call: no answer.');
      }
    });
    return () => removeVideoCallChannel(channel);
  }, [incoming, toast]);

  // Expire unanswered calls so a dropped tab cannot leave participants busy.
  useEffect(() => {
    const ringingCall = outgoingCall?.status === 'ringing' ? outgoingCall : incoming;
    if (!ringingCall) return;

    const remaining = Math.max(
      0,
      RING_TIMEOUT_MS - (Date.now() - Date.parse(ringingCall.created_at)),
    );
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const latest = await getVideoCall(ringingCall.id);
          if (latest.status === 'ringing') {
            await endVideoCall(ringingCall.id, 'timeout');
          } else if (!TERMINAL.includes(latest.status)) {
            return;
          }
        } catch {
          // A remote caller may already have ended the call.
        }

        cleanup();
        setIncoming((current) => current?.id === ringingCall.id ? null : current);
        setOutgoingCall((current) => current?.id === ringingCall.id ? null : current);
        setCaller(null);
        setBusy(false);
        if (outgoingCall?.id === ringingCall.id) {
          outgoingRef.current = null;
          offerRef.current = null;
          setParams((current) => {
            const next = new URLSearchParams(current);
            next.delete('videoCall');
            return next;
          });
        }
      })();
    }, remaining);

    return () => window.clearTimeout(timer);
  }, [outgoingCall, incoming, cleanup, setParams]);

  useEffect(() => {
    if (!user || !callId || outgoingRef.current === callId) return;
    let cancelled = false;
    outgoingRef.current = callId;

    const start = async () => {
      try {
        const call = await getVideoCall(callId);
        if (cancelled || call.caller_id !== user.id) return;

        const cards = await getProfileCards([call.receiver_id]);
        if (cancelled) return;
        setCaller(cards[call.receiver_id] ?? null);
        if (call.status === 'ringing') setOutgoingCall(call);

        const signal = createVideoCallSignalChannel(call.id);
        signalRef.current = signal;
        const engine = new VideoCallEngine({
          channel: signal,
          onRemoteStream: setRemoteStream,
          onVideoQualityChange: setQuality,
          canRestartIce: true,
          onStateChange: (state) => {
            setConnection(state);
            if (state === 'failed') {
              void endVideoCall(call.id, 'network_error').catch(() => undefined);
            }
          },
          onError: (error) => toast(error.message, 'error'),
        });
        engineRef.current = engine;

        await waitForVideoCallSignalChannel(signal);
        if (cancelled) return;

        const status = subscribeToVideoCallUpdates(call.id, (updated) => {
          if (updated.status === 'accepted' && offerRef.current !== call.id) {
            offerRef.current = call.id;
            setOutgoingCall(null);
            setActiveCall(updated);
            void engine.createOffer().then(() => {
              setLocalStream(engine.getLocalStream());
            }).catch((error: unknown) => {
              toast(error instanceof Error ? error.message : 'Could not start video.', 'error');
              void endVideoCall(call.id, 'network_error');
            });
          }
          if (TERMINAL.includes(updated.status)) {
            cleanup();
            setOutgoingCall(null);
            setIncoming(null);
            outgoingRef.current = null;
            offerRef.current = null;
            setParams((current) => {
              const next = new URLSearchParams(current);
              next.delete('videoCall');
              return next;
            });
            toast(updated.status === 'rejected' ? 'Video call rejected.' : 'Video call ended.');
          }
        }, false);
        statusRef.current = status;
        await waitForVideoCallSignalChannel(status);
        if (cancelled) return;

        const latest = await getVideoCall(call.id);
        if (latest.status === 'accepted' && offerRef.current !== call.id) {
          offerRef.current = call.id;
          setOutgoingCall(null);
          setActiveCall(latest);
          await engine.createOffer();
          setLocalStream(engine.getLocalStream());
        } else if (latest.status === 'ringing') {
          setOutgoingCall(latest);
        } else if (TERMINAL.includes(latest.status)) {
          cleanup();
          setOutgoingCall(null);
          outgoingRef.current = null;
          offerRef.current = null;
          setParams((current) => {
            const next = new URLSearchParams(current);
            next.delete('videoCall');
            return next;
          });
        }
      } catch (error) {
        if (!cancelled) {
          // If setup failed while the call was still ringing, close the server
          // row too. The backend timeout remains the fallback if this request
          // cannot reach Supabase.
          void getVideoCall(callId).then((latest) => {
            if (latest.status === 'ringing') {
              return endVideoCall(callId, 'timeout');
            }
            return undefined;
          }).catch(() => undefined);
          cleanup();
          outgoingRef.current = null;
          offerRef.current = null;
          toast(error instanceof Error ? error.message : 'Could not start video call.', 'error');
        }
      }
    };

    void start();
    return () => { cancelled = true; };
  }, [user, callId, cleanup, setParams, toast]);

  const acceptCall = async () => {
    if (!incoming || busy) return;
    const call = incoming;
    setBusy(true);
    try {
      const signal = createVideoCallSignalChannel(call.id);
      signalRef.current = signal;
      const engine = new VideoCallEngine({
        channel: signal,
        onRemoteStream: setRemoteStream,
        onVideoQualityChange: setQuality,
        canRestartIce: false,
        onStateChange: (state) => {
          setConnection(state);
          if (state === 'failed') {
            void endVideoCall(call.id, 'network_error').catch(() => undefined);
          }
        },
        onError: (error) => toast(error.message, 'error'),
      });
      engineRef.current = engine;

      // Request camera and microphone immediately from the Accept tap. Waiting
      // for Realtime first can lose the browser's user-activation window.
      const mediaReady = engine.startMedia().then(
        () => ({ ok: true as const }),
        (error: unknown) => ({ ok: false as const, error }),
      );

      await waitForVideoCallSignalChannel(signal);

      const status = subscribeToVideoCallUpdates(call.id, (updated) => {
        if (TERMINAL.includes(updated.status)) {
          cleanup();
          toast('Video call ended.');
        }
      }, false);
      statusRef.current = status;
      await waitForVideoCallSignalChannel(status);
      await respondVideoCall(call.id, true);
      setActiveCall({ ...call, status: 'accepted' });
      setIncoming(null);
      const mediaTimer = window.setTimeout(() => {
        if (engineRef.current !== engine || engine.getLocalStream()) return;
        toast('Camera access did not finish. Check camera and microphone permissions, then try again.', 'error');
        void endVideoCall(call.id, 'network_error').catch(() => undefined);
        cleanup();
        setCaller(null);
      }, MEDIA_START_TIMEOUT_MS);
      void mediaReady.then((result) => {
        window.clearTimeout(mediaTimer);
        if (engineRef.current !== engine) return;
        if (result.ok) {
          setLocalStream(engine.getLocalStream());
          return;
        }
        const error = result.error;
        toast(error instanceof Error ? error.message : 'Camera and microphone access failed.', 'error');
        void endVideoCall(call.id, 'network_error').catch(() => undefined);
        cleanup();
        setCaller(null);
      });
    } catch (error) {
      try { await respondVideoCall(call.id, false); } catch { /* Call may have ended. */ }
      cleanup();
      setIncoming(null);
      setCaller(null);
      toast(error instanceof Error ? error.message : 'Could not accept video call.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const rejectCall = async () => {
    if (!incoming || busy) return;
    setBusy(true);
    try {
      await respondVideoCall(incoming.id, false);
      setIncoming(null);
      setCaller(null);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not reject call.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const hangUp = async () => {
    const call = activeCall ?? outgoingCall;
    if (!call) return;
    const id = call.id;
    try { await endVideoCall(id, activeCall ? 'ended' : 'cancelled'); }
    catch (error) { toast(error instanceof Error ? error.message : 'Could not end call.', 'error'); }
    cleanup();
    outgoingRef.current = null;
    offerRef.current = null;
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('videoCall');
      return next;
    });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };

  const toggleCamera = () => {
    const next = !cameraOn;
    setCameraOn(next);
    engineRef.current?.setVideoEnabled(next);
  };

  const toggleSpeaker = () => {
    const next = !speakerOn;
    setSpeakerOn(next);
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = !next;
      void remoteVideoRef.current.play().catch(() => undefined);
    }
  };

  const switchCamera = async () => {
    try {
      await engineRef.current?.switchCamera();
      setLocalStream(engineRef.current?.getLocalStream() ?? null);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not switch camera.', 'error');
    }
  };

  const fullscreen = () => {
    const element = remoteVideoRef.current?.parentElement;
    if (element?.requestFullscreen) void element.requestFullscreen().catch(() => undefined);
  };

  const formatTime = (value: number) =>
    `${Math.floor(value / 60).toString().padStart(2, '0')}:${(value % 60).toString().padStart(2, '0')}`;

  const remoteAspect = remoteVideoSize
    ? remoteVideoSize.width / remoteVideoSize.height
    : 16 / 9;
  const portraitRemote = remoteAspect < 1;

  return (
    <>
      <Modal open={!!incoming && !activeCall} onClose={rejectCall} title="Incoming video call" contentClassName="!rounded-t-[28px] !border !border-neutral-100 !shadow-[0_24px_80px_rgba(0,0,0,0.22)] sm:!rounded-[28px]">
        <div className="py-4 text-center">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full border border-neutral-200 bg-gradient-to-br from-neutral-50 to-neutral-200 shadow-inner">
            <Video className="h-8 w-8" />
          </div>
          <p className="text-xl font-bold tracking-tight">{caller?.full_name || caller?.username || 'Someone'}</p>
          <p className="mt-1 text-sm text-neutral-500">is inviting you to a video call</p>
          <div className="mt-6 flex justify-center gap-3">
            <Button variant="danger" onClick={rejectCall} disabled={busy} icon={<PhoneOff className="h-4 w-4" />}>Decline</Button>
            <Button onClick={acceptCall} loading={busy} icon={<Video className="h-4 w-4" />}>Accept</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!outgoingCall && !activeCall} onClose={hangUp} title="Calling" contentClassName="!rounded-t-[28px] !border !border-neutral-100 !shadow-[0_24px_80px_rgba(0,0,0,0.22)] sm:!rounded-[28px]">
        <div className="py-4 text-center">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full border border-neutral-200 bg-gradient-to-br from-neutral-50 to-neutral-200 shadow-inner">
            <Video className="h-8 w-8" />
          </div>
          <p className="text-xl font-bold tracking-tight">{caller?.full_name || caller?.username || 'Your contact'}</p>
          <p className="mt-1 text-sm text-neutral-500">Waiting for them to answer…</p>
          <div className="mt-6 flex justify-center">
            <Button variant="danger" onClick={hangUp} icon={<PhoneOff className="h-4 w-4" />}>Cancel call</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!activeCall} onClose={hangUp} title="Video call" width={portraitRemote ? 'max-w-3xl' : 'max-w-5xl'} contentClassName="!h-[100dvh] !max-h-[100dvh] !rounded-none !border-0 !bg-[#101114] !p-3 !text-white !shadow-none !overflow-hidden !flex !flex-col sm:!h-auto sm:!max-h-[94vh] sm:!rounded-[28px] sm:!border sm:!border-neutral-700 sm:!p-5 sm:!shadow-[0_28px_100px_rgba(0,0,0,0.4)]">
        <div className="video-call-stage relative mx-auto min-h-0 max-w-full flex-none overflow-hidden rounded-[22px] bg-[radial-gradient(ellipse_at_center,_#25272d_0%,_#111216_72%)] ring-1 ring-white/10" style={{ aspectRatio: remoteVideoSize ? `${remoteVideoSize.width} / ${remoteVideoSize.height}` : '16 / 9', width: portraitRemote ? 'auto' : '100%', height: portraitRemote ? 'min(68dvh, 640px)' : 'auto', maxHeight: 'min(68dvh, 640px)' }}>
          <video ref={remoteVideoRef} autoPlay muted={!speakerOn} playsInline className="absolute inset-0 h-full w-full object-contain scale-x-[-1]" />
          {!remoteStream && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white">
              <Video className="h-12 w-12 opacity-60" />
              <p>{connection === 'connected' ? 'Waiting for video...' : 'Connecting...'}</p>
            </div>
          )}
          <div className="absolute right-3 top-3 h-32 w-24 overflow-hidden rounded-2xl border border-white/30 bg-neutral-800 shadow-[0_8px_30px_rgba(0,0,0,0.38)] sm:right-5 sm:top-5 sm:h-48 sm:w-36">
            <video ref={localVideoRef} autoPlay muted playsInline className={`h-full w-full object-cover scale-x-[-1] ${cameraOn ? '' : 'hidden'}`} />
            {!cameraOn && <div className="flex h-full items-center justify-center text-white"><VideoOff /></div>}
            {cameraOn && !localStream && <div className="absolute inset-0 flex items-center justify-center px-2 text-center text-xs text-white">Starting camera…</div>}
          </div>
          <div className="absolute left-3 top-3 flex max-w-[calc(100%_-_8rem)] items-center gap-2 rounded-full border border-white/10 bg-black/45 px-3 py-2 text-white shadow-sm backdrop-blur-md sm:left-5 sm:top-5">
            <span className={`h-2 w-2 shrink-0 rounded-full ${connection === 'connected' ? 'bg-emerald-400' : connection === 'failed' ? 'bg-red-400' : 'bg-amber-300'}`} />
            <span className="truncate text-sm font-semibold">{caller?.full_name || caller?.username || 'Video call'}</span>
            <span className="shrink-0 border-l border-white/20 pl-2 text-[11px] font-medium text-white/75">
              {connection === 'reconnecting' || connection === 'disconnected'
                ? 'Reconnecting'
                : quality === 'limited' ? 'Low bandwidth' : quality === 'balanced' ? 'Optimizing' : 'HD'}
            </span>
          </div>
          <button onClick={fullscreen} aria-label="Fullscreen" className="absolute bottom-3 right-3 rounded-full border border-white/10 bg-black/55 p-2.5 text-white shadow-sm backdrop-blur-md transition hover:bg-black/75">
            <Maximize2 className="h-5 w-5" />
          </button>
          <div className="absolute bottom-3 left-3 rounded-full border border-white/10 bg-black/50 px-3 py-1.5 text-xs font-medium capitalize text-white backdrop-blur-md sm:bottom-5 sm:left-5">
            {connection === 'connected' ? formatTime(seconds) : connection === 'failed' ? 'Connection failed' : connection === 'reconnecting' || connection === 'disconnected' ? 'Reconnecting…' : 'Connecting…'}
          </div>
        </div>
        <div className="mt-3 flex shrink-0 flex-wrap items-center justify-center gap-2 pb-2 sm:mt-5 sm:gap-3 sm:pb-0">
          <Button variant="secondary" onClick={toggleMute} icon={muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}>
            {muted ? 'Unmute' : 'Mute'}
          </Button>
          <Button variant="secondary" onClick={toggleSpeaker} icon={speakerOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}>
            {speakerOn ? 'Speaker off' : 'Speaker on'}
          </Button>
          <Button variant="secondary" onClick={toggleCamera} icon={cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}>
            {cameraOn ? 'Camera off' : 'Camera on'}
          </Button>
          <Button variant="secondary" onClick={switchCamera} disabled={!localStream} icon={<SwitchCamera className="h-4 w-4" />}>Flip camera</Button>
          <Button variant="danger" onClick={hangUp} icon={<PhoneOff className="h-4 w-4" />}>End call</Button>
        </div>
      </Modal>
    </>
  );
}
