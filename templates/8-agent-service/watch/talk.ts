// A call with an agent, in a browser. It needs nothing but this file, so an app can copy it. The sound goes straight to
// the voice. Our service only passes on what the two need to find each other, and listens to what the voice wants.

export interface Talk {
  /** With true nobody hears you. */
  mute: (on: boolean) => void;
  end: () => void;
}

/** `offer` hands our side to the service: `(sdp) => client.call(task, sdp, agent)`. Call it from a click, or the browser plays no sound. */
export async function talk(
  offer: (sdp: string) => Promise<{ sdp: string }>,
  heard: (state: "on" | "over") => void,
): Promise<Talk> {
  const microphone = await navigator.mediaDevices.getUserMedia({ audio: true }).catch((error: Error) => {
    if (error.name === "NotAllowedError") throw new Error("This page may not hear you. Allow it the microphone first");
    throw error;
  });
  const line = new RTCPeerConnection();
  const ear = new Audio();
  let isOver = false;
  function end() {
    if (isOver) return;
    isOver = true;
    // The light of the microphone goes out.
    for (const track of microphone.getTracks()) track.stop();
    line.close();
    ear.srcObject = null;
    heard("over");
  }
  line.addEventListener("track", ({ streams }) => {
    ear.srcObject = streams[0]!;
    void ear.play().catch(() => {});
  });
  line.addEventListener("connectionstatechange", () => {
    if (line.connectionState === "connected") heard("on");
    if (line.connectionState === "failed") end();
  });
  for (const track of microphone.getAudioTracks()) line.addTrack(track, microphone);
  // The voice tells its news here. We hear them on the server, and here only that the other side has hung up.
  line.createDataChannel("oai-events").addEventListener("close", end);
  try {
    await line.setLocalDescription();
    const { sdp } = await offer(line.localDescription!.sdp);
    await line.setRemoteDescription({ type: "answer", sdp });
  } catch (error) {
    end();
    throw error;
  }
  return { end, mute: (on) => microphone.getAudioTracks().forEach((track) => (track.enabled = !on)) };
}
