// The import walkthrough opens once for a new account. Specs about something else report it as
// already seen, whatever the account's ID; first-visit-orientation.spec.js covers the walkthrough.
function skipImportTour(context) {
  return context.addInitScript(() => {
    const { getItem } = Storage.prototype;
    Storage.prototype.getItem = function (key) {
      return String(key).startsWith("leetcode-tracker.seen-import-tour.v1.") ? "true" : getItem.call(this, key);
    };
  });
}

module.exports = { skipImportTour };
