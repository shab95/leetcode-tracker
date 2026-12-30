// New accounts are asked the setup questions once, then shown the import walkthrough once. Specs
// about something else report both as already seen, whatever the account's ID;
// new-user-setup.spec.js and first-visit-orientation.spec.js cover them.
function markSeen(context, prefixes) {
  return context.addInitScript((seen) => {
    const { getItem } = Storage.prototype;
    Storage.prototype.getItem = function (key) {
      return seen.some((prefix) => String(key).startsWith(prefix)) ? "true" : getItem.call(this, key);
    };
  }, prefixes);
}

const SETUP = "leetcode-tracker.dismissed-setup.v1.";
const TOUR = "leetcode-tracker.seen-import-tour.v1.";
const skipSetupQuestions = (context) => markSeen(context, [SETUP]);
const skipImportTour = (context) => markSeen(context, [SETUP, TOUR]);

module.exports = { skipImportTour, skipSetupQuestions };
