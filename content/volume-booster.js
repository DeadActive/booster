/**
 * Wraps a video element in a Web Audio API context to allow volume boosting.
 * @param {HTMLVideoElement} videoElement - The target video element.
 * @returns {Object} An object containing the control function.
 */
function createVolumeBooster(videoElement) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  const audioCtx = new AudioContext();

  const source = audioCtx.createMediaElementSource(videoElement);
  const dryGain = audioCtx.createGain();
  const gainNode = audioCtx.createGain();
  let tapCallback = null;

  const tapProcessor = audioCtx.createScriptProcessor(4096, 2, 2);
  tapProcessor.onaudioprocess = (event) => {
    const input = event.inputBuffer;
    const output = event.outputBuffer;
    for (let ch = 0; ch < output.numberOfChannels; ch++) {
      output.getChannelData(ch).set(input.getChannelData(ch));
    }
    if (tapCallback) tapCallback(input);
  };

  source.connect(tapProcessor);
  tapProcessor.connect(dryGain);
  dryGain.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  return {
    setVolume: (multiplier) => {
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      gainNode.gain.value = multiplier;
    },
    setDryMuted: (muted) => {
      dryGain.gain.value = muted ? 0 : 1;
    },
    setAudioTap: (fn) => {
      tapCallback = fn;
    },
    audioCtx,
    gainNode,
    dryGain,
    source,
  };
}
