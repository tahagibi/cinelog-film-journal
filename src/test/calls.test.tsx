import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
import { CallControls } from "@/components/call-controls";
const signal = vi.hoisted(() =>
  vi.fn(async (_input: { data: { type: string; id: string } }) => {}),
);
vi.mock("@tanstack/react-start", () => ({ useServerFn: (f: unknown) => f }));
vi.mock("@/lib/chat.functions", () => ({ signalChat: signal }));
it.each([false, true])(
  "waits for confirmation, exchanges an offer and releases devices (video=%s)",
  async (video) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const stop = vi.fn(),
      close = vi.fn(),
      remote = vi.fn();
    const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }] }));
    const original = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    vi.stubGlobal(
      "RTCPeerConnection",
      class {
        iceGatheringState = "complete";
        localDescription = { sdp: "v=0" };
        createOffer = vi.fn();
        setLocalDescription = vi.fn();
        setRemoteDescription = remote;
        addTrack = vi.fn();
        close = close;
      },
    );
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    signal.mockClear();
    try {
      await act(async () => root.render(<CallControls tr room="one" name="Ada" enabled />));
      const label = video ? "Görüntülü ara" : "Sesli ara";
      await act(async () =>
        container.querySelector<HTMLButtonElement>('[aria-label="' + label + '"]')!.click(),
      );
      expect(getUserMedia).not.toHaveBeenCalled();
      const click = async (text: string) =>
        act(async () => {
          Array.from(document.querySelectorAll('[role="dialog"] button'))
            .find((b) => b.textContent === text)!
            .dispatchEvent(new MouseEvent("click", { bubbles: true }));
        });
      await click(label);
      expect(getUserMedia).toHaveBeenCalledWith({ audio: true, video });
      const ring = signal.mock.calls[0]![0].data;
      expect(ring.type).toBe("ring");
      async function receive(type: string) {
        await act(async () => {
          window.dispatchEvent(
            new CustomEvent("cinelog-call", { detail: { ...ring, type, sdp: "v=0" } }),
          );
        });
      }
      await receive("accept");
      expect(signal.mock.calls[1]![0].data.type).toBe("offer");
      await receive("answer");
      expect(remote).toHaveBeenCalledWith({ type: "answer", sdp: "v=0" });
      await click("Kapat");
      expect(stop).toHaveBeenCalled();
      expect(close).toHaveBeenCalled();
      expect(signal.mock.calls.at(-1)![0].data.type).toBe("end");
    } finally {
      act(() => root.unmount());
      container.remove();
      if (original) Object.defineProperty(navigator, "mediaDevices", original);
      else Reflect.deleteProperty(navigator, "mediaDevices");
      vi.unstubAllGlobals();
    }
  },
);
