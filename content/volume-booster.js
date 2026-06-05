/**
 * Wraps a video element in a Web Audio API context to allow volume boosting.
 * @param {HTMLVideoElement} videoElement - The target video element.
 * @returns {Object} An object containing the control function.
 */
function createVolumeBooster(videoElement) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  const audioCtx = new AudioContext();

  const source = audioCtx.createMediaElementSource(videoElement);
  const gainNode = audioCtx.createGain();

  source.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  return {
    /**
     * Sets the volume multiplier.
     * @param {number} multiplier - 1.0 is normal, 2.0 is double, etc.
     */
    setVolume: (multiplier) => {
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      gainNode.gain.value = multiplier;
    },
    audioCtx,
    gainNode,
  };
}
