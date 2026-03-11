// =======================
// STATE
// =======================
const manuallyMuted = new Set();
let lastActiveAudibleTab = null;

// =======================
// UTIL
// =======================
function mute(tabId) {
  chrome.tabs.update(tabId, { muted: true });
}

function unmute(tabId) {
  chrome.tabs.update(tabId, { muted: false });
}

// =======================
// MANUAL TOGGLE
// =======================
function manualToggle() {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    if (!tabs.length) return;
    const tab = tabs[0];

    if (tab.mutedInfo.muted) {
      manuallyMuted.delete(tab.id);
      unmute(tab.id);
    } else {
      manuallyMuted.add(tab.id);
      mute(tab.id);
    }
  });
}

chrome.action.onClicked.addListener(manualToggle);
chrome.commands.onCommand.addListener(cmd => {
  if (cmd === "mute_toggle") manualToggle();
});

// =======================
// AUTO AUDIO CONTROL
// =======================
function resolveAudioConflict() {
  chrome.tabs.query({ audible: true }, tabs => {

    // 🔥 FIX PENTING:
    // kalau tinggal 1 tab audible → pastikan DIA UNMUTE
    if (tabs.length === 1) {
      const tab = tabs[0];
      if (tab.mutedInfo.muted && !manuallyMuted.has(tab.id)) {
        unmute(tab.id);
      }
      return;
    }

    if (tabs.length <= 1) return;

    // pilih pemenang:
    // 1. tab audible terakhir aktif
    // 2. tab audible pertama yg tidak dimute manual
    let winner =
      tabs.find(t => t.id === lastActiveAudibleTab && !manuallyMuted.has(t.id)) ||
      tabs.find(t => !manuallyMuted.has(t.id)) ||
      tabs[0];

    tabs.forEach(tab => {
      if (tab.id === winner.id) {
        if (tab.mutedInfo.muted && !manuallyMuted.has(tab.id)) {
          unmute(tab.id);
        }
      } else {
        if (!tab.mutedInfo.muted && !manuallyMuted.has(tab.id)) {
          mute(tab.id);
        }
      }
    });
  });
}

// =======================
// EVENT LISTENERS
// =======================

// tab aktif berubah
chrome.tabs.onActivated.addListener(info => {
  chrome.tabs.get(info.tabId, tab => {
    if (tab?.audible) {
      lastActiveAudibleTab = tab.id;
      resolveAudioConflict();
    }
  });
});

// status tab berubah (audible on/off)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.audible !== undefined) {
    if (tab.audible) {
      lastActiveAudibleTab = tab.id;
    }
    resolveAudioConflict();
  }
});

// window focus berubah
chrome.windows.onFocusChanged.addListener(() => {
  resolveAudioConflict();
});

// tab ditutup → cleanup
chrome.tabs.onRemoved.addListener(tabId => {
  manuallyMuted.delete(tabId);
  if (lastActiveAudibleTab === tabId) {
    lastActiveAudibleTab = null;
  }
});
