import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Phone, PhoneOff, Video, Mic, MicOff, VideoOff } from "lucide-react";
import { toast } from "sonner";
import { signalChat, type CallSignal } from "@/lib/chat.functions";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";

type Session = {
  id: string;
  video: boolean;
  caller: boolean;
  phase: "confirm" | "ringing" | "incoming" | "connecting" | "active";
  pc?: RTCPeerConnection;
  stream?: MediaStream;
  remote?: MediaStream;
};
function VideoFeed({
  stream,
  self = false,
  inset = false,
}: {
  stream: MediaStream;
  self?: boolean;
  inset?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current!;
    video.srcObject = stream;
    return () => {
      video.srcObject = null;
    };
  }, [stream]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={self}
      controls={!self}
      className={
        inset
          ? "absolute right-2 top-2 w-1/4 rounded-xl"
          : "w-full max-h-[48dvh] rounded-xl bg-background"
      }
    />
  );
}
// Wait for ICE candidates before sending a single description. No audio or video is stored.
async function description(pc: RTCPeerConnection, offer: boolean) {
  await pc.setLocalDescription(offer ? await pc.createOffer() : await pc.createAnswer());
  if (pc.iceGatheringState !== "complete")
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        pc.onicegatheringstatechange = null;
        resolve();
      };
      const timer = setTimeout(done, 5000);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === "complete") done();
      };
    });
  return pc.localDescription!.sdp;
}
export function CallControls({
  room,
  name,
  enabled,
  quiet = false,
  tr,
}: {
  room: string;
  name: string;
  enabled: boolean;
  quiet?: boolean;
  tr: boolean;
}) {
  const relay = useServerFn(signalChat);
  const current = useRef<Session | null>(null);
  const [view, setView] = useState<Session | null>(null);
  const [muted, setMuted] = useState(false),
    [hidden, setHidden] = useState(false);
  const fail = tr
    ? "Arama bağlanamadı. İkinizin de sohbeti açık tuttuğundan ve cihaz izinlerinden emin ol."
    : "Call failed. Check device permissions and keep this chat open on both devices.";
  function show(s: Session) {
    current.current = s;
    setView({ ...s });
  }
  function transmit(s: Session, type: CallSignal["type"], sdp?: string) {
    return relay({ data: { room, id: s.id, video: s.video, type, ...(sdp ? { sdp } : {}) } });
  }
  function finish(s: Session, notify = true) {
    if (current.current !== s) return;
    current.current = null;
    s.stream?.getTracks().forEach((t) => t.stop());
    s.pc?.close();
    if (notify && s.phase !== "confirm") void transmit(s, "end").catch(() => {});
    setView(null);
    setMuted(false);
    setHidden(false);
  }
  function failed(s: Session) {
    if (current.current !== s) return;
    finish(s);
    toast.error(fail);
  }
  async function media(s: Session) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: s.video });
    if (current.current !== s) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    s.stream = stream;
    const pc = (s.pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    }));
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    pc.ontrack = (e) => {
      if (current.current === s && e.streams[0]) {
        s.remote = e.streams[0];
        show(s);
      }
    };
    pc.onconnectionstatechange = () => {
      if (current.current !== s) return;
      if (pc.connectionState === "connected") {
        s.phase = "active";
        show(s);
      }
      if (["disconnected", "failed", "closed"].includes(pc.connectionState)) failed(s);
    };
    show(s);
    return true;
  }
  async function begin() {
    const s = current.current;
    if (!s || !["confirm", "incoming"].includes(s.phase)) return;
    s.phase = "connecting";
    show(s);
    try {
      if (!(await media(s))) return;
      if (s.caller) {
        s.phase = "ringing";
        show(s);
      }
      await transmit(s, s.caller ? "ring" : "accept");
    } catch {
      failed(s);
    }
  }
  async function receive(e: CallSignal) {
    if (!enabled || e?.room !== room || !e.id) return;
    const s = current.current;
    if (e.type === "ring" && !quiet && !s && document.visibilityState !== "hidden") {
      show({ id: e.id, caller: false, video: e.video, phase: "incoming" });
      return;
    }
    if (!s || e.id !== s.id || s.video !== e.video) return;
    if (e.type === "end") {
      finish(s, false);
      return;
    }
    try {
      if (e.type === "accept" && s.caller && s.phase === "ringing" && s.pc) {
        s.phase = "connecting";
        show(s);
        const offer = await description(s.pc, true);
        if (current.current === s) await transmit(s, "offer", offer);
      } else if (s.phase === "connecting" && s.pc && e.sdp) {
        if (!s.caller && e.type === "offer") {
          await s.pc.setRemoteDescription({ type: "offer", sdp: e.sdp });
          const answer = await description(s.pc, false);
          if (current.current === s) await transmit(s, "answer", answer);
        } else if (s.caller && e.type === "answer")
          await s.pc.setRemoteDescription({ type: "answer", sdp: e.sdp });
      }
    } catch {
      failed(s);
    }
  }
  const actions = useRef({ finish, receive, failed });
  useEffect(() => {
    actions.current = { finish, receive, failed };
  });
  useEffect(() => {
    const stop = () => {
      if (current.current) actions.current.finish(current.current);
    };
    const listener = (event: Event) =>
      void actions.current.receive((event as CustomEvent<CallSignal>).detail);
    window.addEventListener("cinelog-call", listener);
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("cinelog-call", listener);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [room, enabled]);
  useEffect(() => {
    const s = current.current;
    if (!s || s.phase === "active" || s.phase === "confirm") return;
    const timer = setTimeout(() => actions.current.failed(s), 35000);
    return () => clearTimeout(timer);
  }, [view?.id, view?.phase]);
  const audio = tr ? "Sesli ara" : "Voice call",
    video = tr ? "Görüntülü ara" : "Video call";
  const notice = tr
    ? "Arama için iki kişinin de bu sohbeti açık tutması gerekir. Bağlantı için Google STUN kullanılır. Ağ adresin karşı tarafla paylaşılabilir."
    : "Both people must keep this chat open. Connections use Google STUN and may share your network address with the other person.";
  return (
    <>
      {[false, true].map((v) => (
        <Button
          key={String(v)}
          variant="ghost"
          size="icon"
          className="size-9 shrink-0 rounded-full"
          aria-label={v ? video : audio}
          onClick={() => {
            if (!enabled) {
              toast.info(
                tr
                  ? "Aramalar yalnızca kabul edilmiş birebir sohbetlerde açık."
                  : "Calls require an accepted direct chat.",
              );
              return;
            }
            if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) {
              toast.error(
                tr
                  ? "Bu tarayıcı aramayı desteklemiyor."
                  : "Calling is unavailable in this browser.",
              );
              return;
            }
            if (!current.current)
              show({ id: crypto.randomUUID(), caller: true, video: v, phase: "confirm" });
          }}
        >
          {v ? <Video /> : <Phone />}
        </Button>
      ))}
      <Dialog
        open={!!view}
        onOpenChange={(open) => {
          if (!open && current.current) finish(current.current);
        }}
      >
        {view && (
          <DialogContent className="w-[calc(100%-1.5rem)] max-h-[92dvh] overflow-y-auto rounded-2xl">
            <DialogTitle className="pr-6 break-words">
              {name} ·{" "}
              {view.video
                ? tr
                  ? "Görüntülü arama"
                  : "Video call"
                : tr
                  ? "Sesli arama"
                  : "Voice call"}
            </DialogTitle>
            <DialogDescription>
              {view.phase === "incoming"
                ? (tr ? "Gelen arama. " : "Incoming call. ") + notice
                : view.phase === "confirm"
                  ? notice
                  : view.phase === "ringing"
                    ? tr
                      ? "Aranıyor…"
                      : "Calling…"
                    : view.phase === "connecting"
                      ? tr
                        ? "Bağlanıyor…"
                        : "Connecting…"
                      : tr
                        ? "Görüşme başladı"
                        : "Connected"}
            </DialogDescription>
            <div className="relative">
              {view.remote &&
                (view.video ? (
                  <VideoFeed stream={view.remote} />
                ) : (
                  <audio
                    autoPlay
                    controls
                    className="w-full"
                    ref={(el) => {
                      if (el && view.remote) el.srcObject = view.remote;
                    }}
                  />
                ))}
              {view.video && view.stream && !hidden && (
                <VideoFeed stream={view.stream} self inset={!!view.remote} />
              )}
            </div>
            <div className="flex items-center justify-center gap-2">
              {view.stream && (
                <Button
                  variant="outline"
                  aria-label={tr ? "Mikrofon" : "Microphone"}
                  aria-pressed={!muted}
                  onClick={() => {
                    view.stream?.getAudioTracks().forEach((t) => (t.enabled = muted));
                    setMuted(!muted);
                  }}
                >
                  {muted ? <MicOff /> : <Mic />}
                </Button>
              )}
              {view.stream && view.video && (
                <Button
                  variant="outline"
                  aria-label={tr ? "Kamera" : "Camera"}
                  aria-pressed={!hidden}
                  onClick={() => {
                    view.stream?.getVideoTracks().forEach((t) => (t.enabled = hidden));
                    setHidden(!hidden);
                  }}
                >
                  {hidden ? <VideoOff /> : <Video />}
                </Button>
              )}
              {["incoming", "confirm"].includes(view.phase) && (
                <Button onClick={() => void begin()}>
                  {view.caller ? (view.video ? video : audio) : tr ? "Kabul et" : "Accept"}
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => {
                  if (current.current) finish(current.current);
                }}
              >
                <PhoneOff />
                {view.phase === "confirm"
                  ? tr
                    ? "İptal"
                    : "Cancel"
                  : view.phase === "incoming"
                    ? tr
                      ? "Reddet"
                      : "Decline"
                    : tr
                      ? "Kapat"
                      : "End"}
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
