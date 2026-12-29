const MESSAGES = {
  NotAllowedError: 'Falta el permiso de la cámara. Actívalo en los ajustes del navegador para esta página y vuelve a intentarlo.',
  NotFoundError: 'No se encontró ninguna cámara en este dispositivo.',
  NotReadableError: 'La cámara está ocupada por otra aplicación. Ciérrala y vuelve a intentarlo.',
  InsecureContext: 'El navegador solo permite usar la cámara en una dirección que empiece con https.',
};

export const cameraErrorMessage = (error) =>
  MESSAGES[error?.name] ?? 'No se pudo abrir la cámara. Recarga la página y vuelve a intentarlo.';

/** Abre la cámara trasera, sin audio, y espera al primer cuadro. */
export async function startCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error('Contexto no seguro'), { name: 'InsecureContext' });
  }
  stopCamera(video);
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 },
    },
  });
  video.srcObject = stream;
  await video.play();
}

/** Enciende o apaga el flash. false: este teléfono o navegador no lo permite. */
export async function setTorch(video, on) {
  const [track] = video.srcObject?.getVideoTracks() ?? [];
  // Según la versión del navegador, `torch` es un sí o no, o la lista de lo que admite.
  if (![track?.getCapabilities?.().torch].flat().includes(true)) return false;
  try {
    await track.applyConstraints({ advanced: [{ torch: on }] });
    return true;
  } catch {
    return false;
  }
}

export function stopCamera(video) {
  video.srcObject?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
}
