# Bring your LeetCode history to DSA Tracker

Already doing problems on LeetCode? Bring that history into your tracker so you can see what you’ve worked on.

## Get the extension

Open the [Chrome Web Store listing](https://chromewebstore.google.com/detail/hfhdijamelapjkljbfahhghnlklfmige) in desktop Chrome and choose **Add to Chrome**.

## Bring over your practice history

1. Open [LeetCode Progress](https://leetcode.com/progress/) and sign in on LeetCode.
2. Click the extension and choose **Scan my history**. Keep the Progress tab open. You can close the popup and check back while Chrome goes through your submissions.
3. Choose **Review in DSA Tracker**. If the tracker asks you to sign in, use Google on the tracker website. Then open **Settings**, reopen the extension, and choose **Review in DSA Tracker** again. Your scan is still in Chrome.
4. Check what we found and which account you’re saving to. Choose **Save import** on the tracker website when you’re ready. Find your problems in **Library** and open one to see its history. The **Other** filter shows problems outside the study lists.

Saving an import requires a signed-in DSA Tracker account with import enabled.

## What gets saved?

- The scan reads your signed-in LeetCode Progress tab and opens its submission lists. Your LeetCode password, cookies, and submitted code stay in LeetCode.
- Chrome prepares the practice summary on your device. It includes problem titles and links, dates, counts, and whether you got an acceptance. Your pending scan stays in Chrome until you replace it or the tracker confirms it was saved.
- When LeetCode shows exact times, submissions to the same problem stay in one session until there’s a gap longer than 24 hours. Dates-only entries appear as dated activity in the Library. Recommendations use reps you log in DSA Tracker.
- **Review in DSA Tracker** opens a preview in the tracker tab. **Save import** on the website saves the practice summary to your private tracker account. The extension has no analytics or AI integrations. The shared catalog holds public problem titles and URLs, while your history is saved to your account.

## See how it works

The release’s Git tag matches the version in `manifest.json`. The extension uses `activeTab` and `scripting` to read the LeetCode tab you choose, `storage` to keep the scan while you review it, and the hosted tracker origin to open the preview. The tracker checks your signed-in account when you save.

[MIT license](LICENSE)
