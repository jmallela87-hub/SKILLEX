import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Phone, PhoneOff, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { getProfileCards } from '@/services/profiles';
import {
  respondVoiceCall,
  getVoiceCall,
  endVoiceCall,
  subscribeToIncomingCalls,
  subscribeToCallUpdates,
  createCallSignalChannel,
  waitForCallSignalChannel,
  removeCallChannel,
  type VoiceCall,
} from '@/services/voiceCalls';
import { VoiceCallEngine, type VoiceConnectionState } from '@/services/voiceCallEngine';
import type { ProfileCard } from '@/types';
import type { RealtimeChannel } from '@supabase/supabase-js';

const TERMINAL_CALL_STATUSES = ['rejected', 'missed', 'cancelled', 'ended', 'failed'] as const;
const RING_TIMEOUT_MS = 30_000;

export function VoiceCallManager() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const callId = searchParams.get('call');

  const [incoming, setIncoming] = useState<VoiceCall | null>(null);
  const [caller, setCaller] = useState<ProfileCard | null>(null);
  const [activeCall, setActiveCall] = useState<VoiceCall | null>(null);
  const [connectionState, setConnectionState] = useState<VoiceConnectionState>('new');
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [callStartedAt, setCallStartedAt] = useState<number | null>(null);
  const [callDuration, setCallDuration] = useState(0);
  const callStartedAtRef = useRef<number | null>(null);

  const engineRef = useRef<VoiceCallEngine | null>(null);
  const signalRef = useRef<RealtimeChannel | null>(null);
  const statusRef = useRef<RealtimeChannel | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const outgoingCallRef = useRef<string | null>(null);
  const offerStartedRef = useRef<string | null>(null);

  const cleanup = useCallback(() => {
    engineRef.current?.close();
    engineRef.current = null;

    if (signalRef.current) removeCallChannel(signalRef.current);
    if (statusRef.current) removeCallChannel(statusRef.current);

    signalRef.current = null;
    statusRef.current = null;
    setRemoteStream(null);
    setActiveCall(null);
    setConnectionState('closed');
    setMuted(false);
    setSpeakerOn(true);
    setCallStartedAt(null);
    setCallDuration(0);
    callStartedAtRef.current = null;
  }, []);

  const markCallConnected = useCallback(() => {
    const startedAt = callStartedAtRef.current ?? Date.now();
    callStartedAtRef.current = startedAt;
    setCallStartedAt(startedAt);
  }, []);

  useEffect(() => {
    if (callStartedAt === null) return;

    const updateDuration = () => {
      setCallDuration(Math.floor((Date.now() - callStartedAt) / 1000));
    };

    updateDuration();
    const timer = window.setInterval(updateDuration, 1000);
    return () => window.clearInterval(timer);
  }, [callStartedAt]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!remoteStream) {
      audio.pause();
      audio.srcObject = null;
      return;
    }
    audio.srcObject = remoteStream;
    audio.muted = !speakerOn;
    void audio.play().catch(() => {
      toast('Tap the call screen to enable audio output.', 'error');
    });
  }, [remoteStream, speakerOn, toast]);

  useEffect(() => {
    if (!user) return;

    let mounted = true;

    const channel = subscribeToIncomingCalls(user.id, async (call) => {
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

  // Keep the incoming prompt in sync with the call row. The caller owns the
  // timeout, while this listener ensures a remote cancel/reject closes it.
  useEffect(() => {
    if (!incoming) return;
    let mounted = true;
    const channel = subscribeToCallUpdates(incoming.id, (updated) => {
      if (!mounted) return;
      if (TERMINAL_CALL_STATUSES.includes(updated.status as (typeof TERMINAL_CALL_STATUSES)[number])) {
        setIncoming(null);
        setCaller(null);
        if (updated.status === 'missed') toast('No answer.');
      }
    });
    void waitForCallSignalChannel(channel).then(async () => {
      const latest = await getVoiceCall(incoming.id);
      if (mounted && latest.status !== 'ringing') {
        setIncoming(null);
        setCaller(null);
      }
    }).catch(() => undefined);
    return () => {
      mounted = false;
      removeCallChannel(channel);
    };
  }, [incoming, toast]);

  // A bounded ringing window prevents abandoned calls from remaining active.
  useEffect(() => {
    const ringingCall = activeCall?.status === 'ringing' ? activeCall : incoming;
    if (!ringingCall) return;
    const remaining = Math.max(0, RING_TIMEOUT_MS - (Date.now() - Date.parse(ringingCall.created_at)));
    const timer = window.setTimeout(() => {
      void endVoiceCall(ringingCall.id, 'timeout').catch(() => undefined).finally(() => {
        setIncoming((current) => current?.id === ringingCall.id ? null : current);
        setCaller((current) => activeCall?.id === ringingCall.id ? current : null);
      });
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [activeCall, incoming]);

  useEffect(() => {
    if (!user || !callId || outgoingCallRef.current === callId) return;

    let cancelled = false;
    outgoingCallRef.current = callId;

    const startOutgoingCall = async () => {
      try {
        const call = await getVoiceCall(callId);
        if (cancelled || call.caller_id !== user.id) return;

        const cards = await getProfileCards([call.receiver_id]);
        if (cancelled) return;
        setCaller(cards[call.receiver_id] ?? null);

        const signal = createCallSignalChannel(call.id);
        signalRef.current = signal;
        const engine = new VoiceCallEngine({
          channel: signal,
          onRemoteStream: setRemoteStream,
          canRestartIce: true,
          onStateChange: (state) => {
            setConnectionState(state);
            if (state === 'connected') {
              markCallConnected();
            } else if (state === 'failed') {
              void endVoiceCall(call.id, 'network_error').catch(() => undefined).finally(cleanup);
            }
          },
          onError: (error) => toast(error.message, 'error'),
        });
        engineRef.current = engine;

        await waitForCallSignalChannel(signal);
        if (cancelled) return;

        setActiveCall(call);

        const status = subscribeToCallUpdates(call.id, (updated) => {
          if (updated.status === 'accepted' && offerStartedRef.current !== call.id) {
            setActiveCall(updated);
            offerStartedRef.current = call.id;
            void engine.createOffer().catch((error: unknown) => {
              toast(error instanceof Error ? error.message : 'Could not start the call.', 'error');
            });
          }

          if (['rejected', 'missed', 'cancelled', 'ended', 'failed'].includes(updated.status)) {
            setIncoming(null);
            cleanup();
            outgoingCallRef.current = null;
            offerStartedRef.current = null;
            setSearchParams((current) => {
              const next = new URLSearchParams(current);
              next.delete('call');
              return next;
            });
            toast(updated.status === 'rejected' ? 'Call was rejected.' :
              updated.status === 'missed' ? 'No answer.' : 'Call ended.');
          }
        });
        statusRef.current = status;
        await waitForCallSignalChannel(status);
        if (cancelled) return;

        const latest = await getVoiceCall(call.id);
        if (cancelled) return;

        if (latest.status === 'accepted' && offerStartedRef.current !== call.id) {
          setActiveCall(latest);
          offerStartedRef.current = call.id;
          await engine.createOffer();
        } else if (['rejected', 'missed', 'cancelled', 'ended', 'failed'].includes(latest.status)) {
          cleanup();
          outgoingCallRef.current = null;
          offerStartedRef.current = null;
          setSearchParams((current) => {
            const next = new URLSearchParams(current);
            next.delete('call');
            return next;
          });
          toast(latest.status === 'rejected' ? 'Call was rejected.' : 'Call ended.');
        }
      } catch (error) {
        if (!cancelled) {
          cleanup();
          outgoingCallRef.current = null;
          offerStartedRef.current = null;
          toast(error instanceof Error ? error.message : 'Could not start the call.', 'error');
        }
      }
    };

    void startOutgoingCall();
    return () => {
      cancelled = true;
    };
  }, [user, callId, cleanup, markCallConnected, setSearchParams, toast]);

  const acceptCall = async () => {
    if (!incoming || busy) return;

    setBusy(true);
    const call = incoming;

    try {
      const signal = createCallSignalChannel(call.id);
      signalRef.current = signal;

      const engine = new VoiceCallEngine({
        channel: signal,
        onRemoteStream: setRemoteStream,
        canRestartIce: false,
        onStateChange: (state) => {
          setConnectionState(state);
          if (state === 'connected') {
            markCallConnected();
          } else if (state === 'failed') {
            setIncoming(null);
            setCaller(null);
            void endVoiceCall(call.id, 'network_error').catch(() => undefined).finally(cleanup);
          }
        },
        onError: (error) => toast(error.message, 'error'),
      });

      engineRef.current = engine;

      await waitForCallSignalChannel(signal);
      await engine.startMicrophone();

      const status = subscribeToCallUpdates(call.id, (updated) => {
        if (
          updated.status === 'ended' ||
          updated.status === 'cancelled' ||
          updated.status === 'failed'
        ) {
          cleanup();
          toast('Call ended.');
        }
      });

      statusRef.current = status;
      await waitForCallSignalChannel(status);
      await respondVoiceCall(call.id, true);
      setActiveCall({ ...call, status: 'accepted' });
      setIncoming(null);
    } catch (error) {
      try {
        await respondVoiceCall(call.id, false);
      } catch {
        // The call may already have timed out or been cancelled remotely.
      }
      cleanup();
      setIncoming(null);
      setCaller(null);
      toast(error instanceof Error ? error.message : 'Could not accept call.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const rejectCall = async () => {
    if (!incoming || busy) return;

    setBusy(true);
    try {
      await respondVoiceCall(incoming.id, false);
      setIncoming(null);
      setCaller(null);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not reject call.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const cancelOutgoingCall = async () => {
    if (!activeCall || busy) return;

    setBusy(true);
    try {
      await endVoiceCall(activeCall.id, 'cancelled');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not cancel call.', 'error');
    } finally {
      cleanup();
      outgoingCallRef.current = null;
      offerStartedRef.current = null;
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete('call');
        return next;
      });
      setCaller(null);
      setBusy(false);
    }
  };

  const hangUp = async () => {
    if (!activeCall || busy) return;

    setBusy(true);
    try {
      await endVoiceCall(activeCall.id, 'ended');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not end call.', 'error');
    } finally {
      cleanup();
      setBusy(false);
    }
  };

  const toggleMute = () => {
    const next = !muted;
    engineRef.current?.setMuted(next);
    setMuted(next);
  };

  const toggleSpeaker = () => {
    const next = !speakerOn;
    setSpeakerOn(next);
    if (audioRef.current) {
      audioRef.current.muted = !next;
      if (next) void audioRef.current.play().catch(() => undefined);
    }
  };

  return (
    <>
      <audio ref={audioRef} autoPlay playsInline muted={!speakerOn} />

      <Modal
        open={!!incoming}
        onClose={() => undefined}
        title="Incoming voice call"
        width="max-w-sm"
        contentClassName="!rounded-t-[28px] !border !border-neutral-100 !shadow-[0_24px_80px_rgba(0,0,0,0.22)] sm:!rounded-[28px]"
        hideClose
      >
        <div
          className="text-center"
          onClick={() => {
            void audioRef.current?.play().catch(() => undefined);
          }}
        >
          <div className="mx-auto mb-5 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-neutral-100 to-neutral-200 text-2xl font-bold shadow-[0_8px_24px_rgba(0,0,0,0.12)] ring-1 ring-neutral-200">
            {caller?.avatar_path ? (
              <img
                src={caller.avatar_path}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              (caller?.full_name || 'U').charAt(0).toUpperCase()
            )}
          </div>

          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500">Incoming call</p>
          <h3 className="text-xl font-bold tracking-tight">
            {caller?.full_name || 'Someone'}
          </h3>
          <p className="mt-1 text-sm text-neutral-500">{caller?.username ? `@${caller.username} is calling you` : 'is calling you'}</p>

          <div className="mt-7 grid grid-cols-2 gap-3">
            <Button
              variant="danger"
              full
              icon={<PhoneOff className="h-4 w-4" />}
              onClick={() => void rejectCall()}
              loading={busy}
            >
              Reject
            </Button>
            <Button
              full
              icon={<Phone className="h-4 w-4" />}
              onClick={() => void acceptCall()}
              loading={busy}
            >
              Accept
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!activeCall}
        onClose={() => undefined}
        title="Voice call"
        width="max-w-sm"
        contentClassName="!rounded-t-[28px] !border !border-neutral-100 !shadow-[0_24px_80px_rgba(0,0,0,0.22)] sm:!rounded-[28px]"
        hideClose
      >
        <div
          className="text-center"
          onClick={() => {
            void audioRef.current?.play().catch(() => undefined);
          }}
        >
          <div className="mx-auto mb-5 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-neutral-50 to-neutral-200 shadow-[0_8px_24px_rgba(0,0,0,0.12)] ring-1 ring-neutral-200">
            {caller?.avatar_path ? <img src={caller.avatar_path} alt="" className="h-full w-full object-cover" /> : <span className="text-2xl font-bold">{(caller?.full_name || 'U').charAt(0).toUpperCase()}</span>}
          </div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500">{activeCall?.status === 'ringing' ? 'Outgoing call' : 'Voice call'}</p>
          <p className="text-xl font-bold tracking-tight">{caller?.full_name || 'Connected user'}</p>
          <p className="mx-auto mt-2 inline-flex items-center gap-2 rounded-full bg-neutral-100 px-3 py-1 text-xs font-semibold capitalize text-neutral-600">
            <span className={`h-2 w-2 rounded-full ${connectionState === 'connected' ? 'bg-emerald-500' : connectionState === 'failed' ? 'bg-red-500' : 'bg-amber-500'}`} />
            {activeCall?.status === 'ringing'
              ? 'Ringing…'
              : connectionState === 'connected' ? 'Connected'
                : connectionState === 'reconnecting' || connectionState === 'disconnected' ? 'Reconnecting…'
                  : connectionState === 'failed' ? 'Connection failed' : 'Connecting…'}
          </p>

          {callStartedAt !== null && (
            <p className="mt-3 text-base font-semibold tabular-nums text-neutral-500">
              {String(Math.floor(callDuration / 60)).padStart(2, '0')}:
              {String(callDuration % 60).padStart(2, '0')}
            </p>
          )}

          <div className="mt-8 grid grid-cols-3 gap-2 sm:gap-3">
            {activeCall?.caller_id === user?.id && activeCall?.status === 'ringing' ? (
              <Button
                variant="danger"
                full
                className="col-span-3"
                onClick={() => void cancelOutgoingCall()}
                loading={busy}
                icon={<PhoneOff className="h-4 w-4" />}
              >Cancel call</Button>
            ) : (
              <>
                <Button full
                  variant="secondary"
                  onClick={toggleMute}
                  icon={muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                >{muted ? 'Unmute' : 'Mute'}</Button>
                <Button full
                  variant="secondary"
                  onClick={toggleSpeaker}
                  icon={speakerOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                >{speakerOn ? 'Speaker on' : 'Speaker off'}</Button>
                <Button full
                  variant="danger"
                  onClick={() => void hangUp()}
                  loading={busy}
                  icon={<PhoneOff className="h-4 w-4" />}
                >End call</Button>
              </>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
