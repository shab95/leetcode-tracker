// Passes editor requests between the Solve page and the extension's worker.
window.addEventListener("message", (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  const message = event.data;
  if (message?.source !== "solve-app" || message.type !== "SOLVE_EDITOR_REQUEST" || typeof message.id !== "string") return;
  const reply = (result) => window.postMessage({ source: "solve-extension", type: "SOLVE_EDITOR_RESPONSE", id: message.id, result }, window.location.origin);
  if (message.action === "hello") {
    reply({ ok: true });
    return;
  }
  try {
    chrome.runtime.sendMessage({ type: "SOLVE_EDITOR_REQUEST", action: message.action, payload: message.payload })
      .then((result) => reply(result || { ok: false, reason: "extension" }), () => reply({ ok: false, reason: "extension" }));
  } catch {
    // The extension was updated or reloaded while this page stayed open.
    reply({ ok: false, reason: "extension" });
  }
});
