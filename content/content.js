(function () {
  const videoStore = new Map();
  let isActive = false;
  let currentBoost = 1;

  function getAllVideos() {
    return Array.from(document.querySelectorAll('video'));
  }

  function attachBooster(video) {
    if (videoStore.has(video)) return;

    try {
      const booster = createVolumeBooster(video);
      booster.setVolume(isActive ? currentBoost : 1);
      videoStore.set(video, booster);
    } catch (err) {
      console.warn('[Video Booster] Could not attach to video:', err);
    }
  }

  function scanAndStoreVideos() {
    const videos = getAllVideos();
    videos.forEach(attachBooster);
    return videos;
  }

  function applyBoost(boost) {
    currentBoost = boost;
    videoStore.forEach((booster) => {
      booster.setVolume(isActive ? currentBoost : 1);
    });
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

  const observer = new MutationObserver(() => {
    if (isActive) {
      scanAndStoreVideos();
      applyBoost(currentBoost);
    }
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
      default:
        sendResponse({ success: false });
    }
    return true;
  });
})();
