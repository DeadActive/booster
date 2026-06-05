(function () {
  const videoStore = new Map();
  let isActive = false;
  let currentBoost = 1;
  let repeatParams = {
    bpm: 120,
    divisionIndex: 4,
    speed: 1,
    holdBuffer: false,
  };
  let repeatActive = false;

  function getAllVideos() {
    return Array.from(document.querySelectorAll('video'));
  }

  function attachBooster(video) {
    if (videoStore.has(video)) return;

    try {
      const booster = createVolumeBooster(video);
      const repeater = createBeatRepeater(booster);
      booster.setVolume(isActive ? currentBoost : 1);
      repeater.setParams(repeatParams);
      repeater.setActive(repeatActive);
      videoStore.set(video, { booster, repeater });
    } catch (err) {
      console.warn('[Video Booster] Could not attach to video:', err);
    }
  }

  function scanAndStoreVideos() {
    const videos = getAllVideos();
    videos.forEach(attachBooster);
    return videos;
  }

  function forEachRepeater(fn) {
    videoStore.forEach(({ repeater }) => fn(repeater));
  }

  function applyBoost(boost) {
    currentBoost = boost;
    videoStore.forEach(({ booster }) => {
      booster.setVolume(isActive ? currentBoost : 1);
    });
  }

  function applyRepeatParams() {
    forEachRepeater((repeater) => repeater.setParams(repeatParams));
  }

  function applyRepeatActive() {
    forEachRepeater((repeater) => repeater.setActive(repeatActive));
  }

  function activate(boost) {
    isActive = true;
    currentBoost = boost;
    scanAndStoreVideos();
    applyBoost(currentBoost);
  }

  function deactivate() {
    isActive = false;
    applyBoost(1);
  }

  function setBoost(boost) {
    currentBoost = boost;
    if (isActive) {
      scanAndStoreVideos();
      applyBoost(currentBoost);
    }
  }

  function setRepeatParams(params) {
    repeatParams = { ...repeatParams, ...params };
    scanAndStoreVideos();
    applyRepeatParams();
  }

  function triggerRepeat(active) {
    repeatActive = active;
    scanAndStoreVideos();
    applyRepeatActive();
  }

  const observer = new MutationObserver(() => {
    scanAndStoreVideos();
    if (isActive) applyBoost(currentBoost);
    applyRepeatParams();
    applyRepeatActive();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  scanAndStoreVideos();

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    switch (message.type) {
      case 'GET_STATE':
        sendResponse({
          videoCount: getAllVideos().length,
          boostedCount: videoStore.size,
          isActive,
          boost: currentBoost,
          repeat: {
            active: repeatActive,
            ...repeatParams,
          },
        });
        break;
      case 'ACTIVATE':
        activate(message.boost);
        sendResponse({ success: true, videoCount: videoStore.size });
        break;
      case 'DEACTIVATE':
        deactivate();
        sendResponse({ success: true });
        break;
      case 'SET_BOOST':
        setBoost(message.boost);
        sendResponse({ success: true });
        break;
      case 'SET_REPEAT_PARAMS':
        setRepeatParams(message.params);
        sendResponse({ success: true });
        break;
      case 'TRIGGER_REPEAT':
        triggerRepeat(message.active);
        sendResponse({ success: true });
        break;
      default:
        sendResponse({ success: false });
    }
    return true;
  });
})();
