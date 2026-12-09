const LeetcodeCaptureStorage = (() => {
  const legacyKey = "leetcodeProgressCapture";
  const currentKey = "leetcodeProgressCaptureId";
  const keyFor = (id) => `${legacyKey}:${id}`;

  async function read() {
    const stored = await chrome.storage.local.get([currentKey, legacyKey]);
    const id = stored[currentKey];
    if (!id) return { capture: stored[legacyKey], key: legacyKey };
    const key = keyFor(id);
    return { capture: (await chrome.storage.local.get(key))[key], key };
  }

  async function save(capture) {
    const previousId = (await chrome.storage.local.get(currentKey))[currentKey];
    await chrome.storage.local.set({ [currentKey]: capture.captureId, [keyFor(capture.captureId)]: capture });
    if (previousId && previousId !== capture.captureId) await chrome.storage.local.remove(keyFor(previousId));
    if (!previousId) await chrome.storage.local.remove(legacyKey);
  }

  return { read, save };
})();
