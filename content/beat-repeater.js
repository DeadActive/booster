const BEAT_DIVISIONS = [
  { label: '1/256', quarters: 1 / 256 },
  { label: '1/128', quarters: 1 / 128 },
  { label: '1/64', quarters: 1 / 64 },
  { label: '1/32', quarters: 1 / 32 },
  { label: '1/16', quarters: 1 / 16 },
  { label: '1/8', quarters: 1 / 8 },
  { label: '1/4', quarters: 1 / 4 },
  { label: '1/2', quarters: 1 / 2 },
  { label: '1 bar', quarters: 4 },
  { label: '2 bars', quarters: 8 },
];

/**
 * Creates a beat repeater that captures slices and replaces the dry signal.
 * Repeater output is routed through the booster's gain node.
 * @param {Object} booster - Volume booster instance.
 */
function createBeatRepeater(booster) {
  const { audioCtx, gainNode, setAudioTap, setDryMuted } = booster;

  let params = {
    bpm: 120,
    divisionIndex: 4,
    speed: 1,
    holdBuffer: false,
  };
  let active = false;
  let loopSource = null;
  let scheduleTimer = null;
  let capturing = false;
  let captureBufferL = null;
  let captureBufferR = null;
  let captureIndex = 0;
  let captureTargetSamples = 0;

  function getSliceDuration() {
    const quarters = BEAT_DIVISIONS[params.divisionIndex].quarters;
    return (60 / params.bpm) * quarters;
  }

  function stopLoop() {
    if (!loopSource) return;
    try {
      loopSource.stop();
    } catch {
      /* already stopped */
    }
    loopSource.disconnect();
    loopSource = null;
  }

  function playCapturedBuffer(left, right, numSamples) {
    stopLoop();

    const buffer = audioCtx.createBuffer(2, numSamples, audioCtx.sampleRate);
    buffer.getChannelData(0).set(left.subarray(0, numSamples));
    buffer.getChannelData(1).set(right.subarray(0, numSamples));

    loopSource = audioCtx.createBufferSource();
    loopSource.buffer = buffer;
    loopSource.loop = true;
    loopSource.playbackRate.value = params.speed;
    loopSource.connect(gainNode);
    loopSource.start();
  }

  function startCapture() {
    const samples = Math.max(
      128,
      Math.ceil(getSliceDuration() * audioCtx.sampleRate),
    );
    captureBufferL = new Float32Array(samples);
    captureBufferR = new Float32Array(samples);
    captureIndex = 0;
    captureTargetSamples = samples;
    capturing = true;
  }

  setAudioTap((inputBuffer) => {
    if (!capturing || !active) return;

    const channels = Math.min(2, inputBuffer.numberOfChannels);
    for (let ch = 0; ch < channels; ch++) {
      const input = inputBuffer.getChannelData(ch);
      const target = ch === 0 ? captureBufferL : captureBufferR;
      let i = 0;
      while (i < input.length && captureIndex < captureTargetSamples) {
        target[captureIndex] = input[i];
        captureIndex += 1;
        i += 1;
      }
    }

    if (captureIndex >= captureTargetSamples) {
      capturing = false;
      playCapturedBuffer(
        captureBufferL,
        captureBufferR,
        captureTargetSamples,
      );
    }
  });

  function scheduleGrid() {
    clearTimeout(scheduleTimer);
    if (!active) return;

    const interval = Math.max(20, getSliceDuration() * 1000);
    scheduleTimer = setTimeout(() => {
      startCapture();
      scheduleGrid();
    }, interval);
  }

  function startRepeating() {
    setDryMuted(true);
    startCapture();
    if (!params.holdBuffer) {
      scheduleGrid();
    }
  }

  function stopRepeating() {
    clearTimeout(scheduleTimer);
    capturing = false;
    stopLoop();
    setDryMuted(false);
  }

  function setActive(on) {
    active = on;

    if (on) {
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      startRepeating();
      return;
    }

    stopRepeating();
  }

  function setParams(next) {
    const holdChanged =
      next.holdBuffer !== undefined && next.holdBuffer !== params.holdBuffer;

    if (next.bpm !== undefined) params.bpm = next.bpm;
    if (next.divisionIndex !== undefined) {
      params.divisionIndex = Math.max(
        0,
        Math.min(BEAT_DIVISIONS.length - 1, Math.round(next.divisionIndex)),
      );
    }
    if (next.speed !== undefined) params.speed = next.speed;
    if (next.holdBuffer !== undefined) params.holdBuffer = next.holdBuffer;

    if (loopSource) loopSource.playbackRate.value = params.speed;

    if (holdChanged && active) {
      clearTimeout(scheduleTimer);
      if (!params.holdBuffer) {
        scheduleGrid();
      }
    }
  }

  return {
    setActive,
    setParams,
    getParams: () => ({
      ...params,
      active,
      divisionLabel: BEAT_DIVISIONS[params.divisionIndex].label,
    }),
    getDivisions: () => BEAT_DIVISIONS,
  };
}
