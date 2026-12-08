/**
 * Fotoaparát priamo v stránke cez getUserMedia (CLAUDE.md – API prehliadača iba cez
 * src/lib/platform, aby sa dalo neskôr nahradiť Capacitor pluginom).
 *
 * Prečo nie `<input capture>`: na Androide otvorí samostatnú aplikáciu fotoaparátu a systém
 * medzitým často ukončí kartu prehliadača – po návrate sa stránka načíta odznova a odfotená
 * fotka sa stratí. Kamera v stránke kartu neopúšťa.
 *
 * Snímka žije iba v pamäti (Blob z canvasu, bez EXIF) – nikam sa neukladá. Kamera sa po
 * odfotení alebo zrušení hneď vypne, aby na telefóne nesvietil indikátor.
 */

export type CameraFacing = 'user' | 'environment';

export function isCameraSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

/**
 * Spustí kameru a pripojí ju k <video>. Pri zamietnutí/nedostupnosti hodí výnimku.
 *
 * `wide`: celé zorné pole snímača (pomer 4:3 ako natívny režim väčšiny kamier). Požiadavka na iný
 * pomer (napr. na výšku) núti telefón orezať snímač – najmä predná kamera potom pôsobí priblížene.
 */
export async function startCamera(
  video: HTMLVideoElement,
  facing: CameraFacing = 'user',
  options: { wide?: boolean } = {},
): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: options.wide
      ? { facingMode: facing, width: { ideal: 1920 }, aspectRatio: { ideal: 4 / 3 } }
      : {
          facingMode: facing,
          width: { ideal: 1280 },
          height: { ideal: 1600 },
        },
  });
  if (options.wide) await resetZoom(stream);
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  try {
    await video.play();
  } catch (error) {
    stopCamera(stream, video);
    throw error;
  }
  return stream;
}

/** Niektoré Androidy štartujú s digitálnym zoomom > 1 – nastav najmenší, ak ho kamera podporuje. */
async function resetZoom(stream: MediaStream) {
  const [track] = stream.getVideoTracks();
  if (!track || typeof track.getCapabilities !== 'function') return;
  const zoom = (track.getCapabilities() as { zoom?: { min?: number } }).zoom;
  if (typeof zoom?.min !== 'number') return;
  try {
    await track.applyConstraints({ advanced: [{ zoom: zoom.min } as MediaTrackConstraintSet] });
  } catch {
    // Zoom je iba vylepšenie – kamera funguje aj bez neho.
  }
}

export function stopCamera(stream: MediaStream | null, video?: HTMLVideoElement | null) {
  stream?.getTracks().forEach((track) => track.stop());
  if (video) video.srcObject = null;
}

/** Aktuálny snímok z videa ako JPEG (canvas → žiadne metadáta). */
export function captureFrame(video: HTMLVideoElement): Promise<Blob> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) return Promise.reject(new Error('camera_not_ready'));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('canvas_unavailable'));
  context.drawImage(video, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('encode_failed'))),
      'image/jpeg',
      0.9,
    );
  });
}
