const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { promisify } = require("node:util");
const { DatabaseSync } = require("node:sqlite");

const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const webPush = require("web-push");
const {
  TEST_COOLDOWN_SECONDS,
  reminderInterval,
  parseEndpointFilter,
  initializePushReminders,
  registerPushSubscription,
  reserveTestSend,
  reserveDailySend,
  scheduledReminderSubscriptions,
  deliverPushSubscription,
} = require("./push-reminders.js");
const {
  STATE_VERSION,
  createEmptyState,
  migrateStateToV5,
  projectActivitySessions: getActivitySessions,
  isIndependentAttempt,
} = require("./state-v5.js");
const Interviewer = require("./interviewer.js");
const InterviewerReviews = require("./interviewer-reviews.js");
const { isEmailAllowed, parseAllowedEmails, verifiedGoogleEmail } = require("./auth-policy.js");
const { SqliteSessionStore, SESSION_LIFETIME_MS } = require("./sqlite-session-store.js");
const { createVerifiedSnapshot } = require("./sqlite-snapshot.js");
const DbStore = require("./db-store.js");
const ServerInputValidation = require("./server-input-validation.js");
const ServerDbMigrations = require("./server-db-migrations.js");
const PracticeV2Engine = require("./recommendation-engine.js");
const { loadStudyCatalog } = require("./study-catalog.js");
const RELEASE_NOTES = require("./release-notes.js");

const EXPORT_VERSION = STATE_VERSION;
const EMPTY_STATE = createEmptyState();
const STUDY_CATALOG = loadStudyCatalog();

const ENV = process.env.TRACKER_ENV === "qa" ? "qa" : "prod";
const IS_QA = ENV === "qa";
const AUTH_REQUIRED = process.env.AUTH_REQUIRED === "true";
const RECOVERY_ACTIVE = require("./recovery-scheduler.js").isRecoveryEnabled(process.env);
let recoveryReady = false;
const IS_HOSTED = AUTH_REQUIRED;
// QA remains invitation-only unless explicitly enabled in addition to public signup.
const PUBLIC_SIGNUP_ENABLED = IS_HOSTED && process.env.PUBLIC_SIGNUP_ENABLED === "true" &&
  (!IS_QA || process.env.PUBLIC_SIGNUP_QA_ENABLED === "true");
// Public signup stops creating accounts here. Existing accounts and invited emails still get in.
const MAX_PUBLIC_ACCOUNTS = Number(process.env.MAX_PUBLIC_ACCOUNTS || 50);
const PORT = Number(process.env.PORT || (IS_QA ? 5174 : 5173));
const HOST = process.env.HOST || (IS_HOSTED ? "0.0.0.0" : "127.0.0.1");
const GOOGLE_CALLBACK_URL = String(process.env.GOOGLE_CALLBACK_URL || "").trim();
const HOSTED_ORIGIN = IS_HOSTED ? callbackOrigin(GOOGLE_CALLBACK_URL) : "";
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const BACKUP_DIR = path.join(DATA_DIR, IS_QA ? "qa-backups" : "backups");
const STATE_FILE = path.join(DATA_DIR, IS_QA ? "qa-tracker-state.json" : "tracker-state.json");
const QA_FIXTURE_FILE = path.join(DATA_DIR, "fixtures", "qa-state.json");
const MAX_STATE_BYTES = Number(process.env.MAX_STATE_BYTES || 5_000_000);
const BACKUP_RETENTION = Number(process.env.BACKUP_RETENTION || 20);
const SQLITE_PATH = process.env.SQLITE_PATH || path.join(DATA_DIR, "tracker.sqlite");
const SQLITE_STARTUP_SNAPSHOT = String(process.env.SQLITE_STARTUP_SNAPSHOT || "").trim();
let localStateWriteTail = Promise.resolve();
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || "";
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || "";
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || "";
const NOTIFICATION_CHECK_INTERVAL_MS = reminderInterval(process.env.NOTIFICATION_CHECK_INTERVAL_MS);
const FRIEND_PACT_RETRY_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const NOTIFICATIONS_CONFIGURED = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
const FEATURES = Object.freeze({
  friendPulse: readFeatureFlag("FEATURE_FRIEND_PULSE"),
  leetcodeImport: IS_HOSTED && readFeatureFlag("FEATURE_LEETCODE_IMPORT"),
  leetcodeImportWebStore: readFeatureFlag("FEATURE_LEETCODE_IMPORT_WEB_STORE", true),
  phoneReminders: readFeatureFlag("FEATURE_PHONE_REMINDERS"),
  practiceV2: readFeatureFlag("FEATURE_PRACTICE_V2", true),
  practiceV2Shadow: IS_QA || readFeatureFlag("FEATURE_PRACTICE_V2_SHADOW"),
  recommendationV2: readFeatureFlag("FEATURE_RECOMMENDATION_V2", true),
  recommendationV22: readFeatureFlag("FEATURE_RECOMMENDATION_V22", true),
  recommendationV22Shadow: readFeatureFlag("FEATURE_RECOMMENDATION_V22_SHADOW"),
  recommendationV3: readFeatureFlag("FEATURE_RECOMMENDATION_V3", true),
  recommendationV4: readFeatureFlag("FEATURE_RECOMMENDATION_V4"),
  // When on, new problems outside the study lists need a review record. Off by default, in QA too, so QA picks match production.
  reviewedOutsidePicks: readFeatureFlag("FEATURE_REVIEWED_OUTSIDE_PICKS"),
  // The follow-up rules under review: when a hard solve brings a similar problem, and how many. QA only until approved.
  // Off keeps the rules production already uses, so grading and saves can be released without them.
  followUpRules: readFeatureFlag("FEATURE_FOLLOW_UP_RULES", IS_QA),
  // Brings back old imported solves that were never graded, at most 1 in 10 reps. Needs the import and v4.
  memoryChecks: IS_HOSTED && readFeatureFlag("FEATURE_LEETCODE_IMPORT") && readFeatureFlag("FEATURE_RECOMMENDATION_V4") &&
    readFeatureFlag("FEATURE_MEMORY_CHECKS"),
  // Solve inside the app. Runs and submissions need extension 0.5.0 or newer, so this stays off in production until the store has it.
  solveEditor: readFeatureFlag("FEATURE_SOLVE_EDITOR"),
  // Tells people the extension also submits to LeetCode. In production, turn it on only once the store has extension 0.5.0.
  extensionSubmitCopy: readFeatureFlag("FEATURE_SOLVE_EDITOR") && readFeatureFlag("FEATURE_EXTENSION_SUBMIT_COPY", IS_QA),
  // The AI watcher in the editor. It spends money, so it needs sign-in, its own flag and a key.
  interviewer: IS_HOSTED && readFeatureFlag("FEATURE_SOLVE_EDITOR") && readFeatureFlag("FEATURE_INTERVIEWER") && Interviewer.isConfigured(process.env),
  practiceFocus: readFeatureFlag("FEATURE_PRACTICE_FOCUS", true),
  listProgress: readFeatureFlag("FEATURE_LIST_PROGRESS", true),
  recoveryLane: readFeatureFlag("FEATURE_RECOVERY_LANE"),
});
// Prepare once at startup. An incomplete deployment disables only the download.
let localTrackerDownload = null;
if (IS_HOSTED && process.env.LOCAL_TRACKER_DOWNLOAD_ENABLED === "true") {
  try {
    localTrackerDownload = require("./tools/package-local.js").buildBuffer();
  } catch (error) {
    console.error("Local tracker download unavailable: package preparation failed.");
  }
}
// A release tied to a feature flag is only announced where that flag is on.
const VISIBLE_RELEASE_NOTES = RELEASE_NOTES.filter((release) => !release.feature || FEATURES[release.feature])
  .map((release) => ({
    ...release,
    updates: release.updates.flatMap((update) => {
      if (update.hostedOnly && !IS_HOSTED) return [];
      if (!update.hostedFeatures || update.hostedFeatures.every((feature) => FEATURES[feature])) return [update];
      return update.hostedFallbackDescription ? [{ ...update, description: update.hostedFallbackDescription }] : [];
    }),
  })).filter((release) => release.updates.length);
const PUBLIC_FILES = new Set([
  "/index.html",
  "/privacy.html",
  "/policy.css",
  "/terms.html",
  "/app.js",
  "/state-v4.js",
  "/state-v5.js",
  "/hard-learning-paths.js",
  "/recommendation-engine.js",
  "/practice-v2-workflow.js",
  "/practice-ready-layout.js",
  "/solve-editor.js",
  "/solve-editor.css",
  "/solve-debugger.js",
  "/solve-codemirror.js",
  "/solve-interviewer.js",
  "/manifest.webmanifest",
  "/pwa-icon.svg",
  "/service-worker.js",
  "/styles.css",
  "/themes.js",
  "/new-user.css",
  "/new-user.js",
  "/solve-landing.css",
  "/solve-landing.js",
  "/solve-landing-data.js",
  "/instrument-sans.woff2",
  "/research.html",
  "/research.css",
  "/research-theme.js",
  "/data/blind-75.js",
  "/data/neetcode-150.js",
  "/data/neetcode-250.js",
  "/data/leetcode-catalog.js",
  "/data/approach-ladders.js",
  "/data/problem-kinds.js",
  "/data/practice-patterns.js",
  "/data/catalog-review.js",
  "/catalog-memberships.js",
  "/extension/leetcode-history/session-history.js",
  "/hosted-import-history.js",
  "/extension/leetcode-history-0.4.4.zip",
  "/extension/leetcode-history-0.4.5.zip",
  "/extension/leetcode-history-0.4.6.zip",
  "/extension/leetcode-history-0.4.7.zip",
  "/extension/leetcode-history-0.4.8.zip",
  "/extension/leetcode-history-0.4.9.zip",
  "/milestone-celebrations.js",
  "/practice-v2-preview.html",
  "/practice-v2-preview.css",
  "/practice-v2-preview.js",
]);
const APP_ROUTES = new Set([
  "/",
  "/index.html",
  "/library",
  "/library/",
  "/memory",
  "/memory/",
  "/diagnostics",
  "/diagnostics/",
  "/settings",
  "/settings/",
  "/changelog",
  "/changelog/",
  "/data-management",
  "/data-management/",
]);
const POLICY_ROUTES = new Map([["/privacy", "/privacy.html"], ["/privacy/", "/privacy.html"], ["/terms", "/terms.html"], ["/terms/", "/terms.html"], ["/research", "/research.html"], ["/research/", "/research.html"]]);
APP_ROUTES.add("/leaderboard");
APP_ROUTES.add("/leaderboard/");
if (FEATURES.friendPulse) {
  APP_ROUTES.add("/pacts");
  APP_ROUTES.add("/pacts/");
}
const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".woff2": "font/woff2",
  ".zip": "application/zip",
};
const allowedEmails = parseAllowedEmails(process.env.ALLOWED_EMAILS);
const RATE_LIMIT_WINDOW_MS = 60_000;
// The watcher's limits. A long Hard takes about 100 looks and one review.
const INTERVIEWER_PER_DAY = { watch: 600, review: 15 };
const INTERVIEWER_MONTHLY_LIMIT_USD = Number(process.env.INTERVIEWER_MONTHLY_LIMIT_USD || 10);
const INTERVIEWER_ACCOUNT_MONTHLY_LIMIT_USD = Number(process.env.INTERVIEWER_ACCOUNT_MONTHLY_LIMIT_USD || 2);
const ownerEmails = parseAllowedEmails(process.env.OWNER_EMAILS);
const problemsBySlug = new Map(STUDY_CATALOG.catalog.map((problem) => [problem.slug, problem]));
const interviewerTurnsInFlight = new Set();
const MAX_OAUTH_STARTS_PER_WINDOW = 20;
const MAX_ACCOUNT_WRITES_PER_WINDOW = 120;
const oauthStartRateLimits = new Map();
const accountWriteRateLimits = new Map();
const signupRateLimits = new Map();
const signupGlobalRateLimits = new Map();
const leaderboardReadRateLimits = new Map();

validateConfig();

if (FEATURES.phoneReminders && NOTIFICATIONS_CONFIGURED) {
  webPush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

const db = IS_HOSTED ? initDatabase(SQLITE_PATH) : null;
let qaLeaderboardProfile = {
  displayName: "QA You",
  handle: "qayou",
  optedIn: true,
  leaderboardOptedIn: true,
  pactsOptedIn: true,
  timezone: "America/New_York",
};
const qaFriendPulse = {
  nextRequestId: 4,
  nextPactId: 4,
  incoming: [
    { id: "qa-request-1", displayName: "Maya QA", handle: "maya", status: "pending" },
  ],
  outgoing: [
    { id: "qa-request-2", displayName: "Alex QA", handle: "alex", status: "pending" },
  ],
  pacts: [
    { id: "qa-pact-1", displayName: "Sam QA", handle: "sam", completedToday: true, paused: false },
    { id: "qa-pact-2", displayName: "Riya QA", handle: "riya", completedToday: false, paused: true },
  ],
};
const app = express();
if (IS_HOSTED) {
  const launchMonitor = require("./launch-monitor.js").createMonitor();
  app.use(launchMonitor.middleware);
  const checkStorage = () => {
    launchMonitor.checkDisk(path.dirname(path.resolve(SQLITE_PATH)));
    if (RECOVERY_ACTIVE) launchMonitor.checkBackupSize(path.resolve(SQLITE_PATH), require("./recovery-core.js").MAX_BYTES);
  };
  checkStorage();
  const diskMonitorTimer = setInterval(checkStorage, 15 * 60 * 1000);
  diskMonitorTimer.unref();
}
const stateRequestBody = [requireJsonBody, express.json({ limit: MAX_STATE_BYTES, inflate: false })];
const interviewerRequestBody = [requireJsonBody, express.json({ limit: 256 * 1024, inflate: false })];
const controlRequestBody = [requireJsonBody, express.json({ limit: 32 * 1024, inflate: false })];
let httpServer;
const SHUTDOWN_GRACE_MS = 5_000;

app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'", ...inlineScriptHashes()],
      scriptSrcAttr: ["'none'"],
      styleSrc: ["'self'"],
      styleSrcAttr: ["'unsafe-inline'"],
      // Problem statements in the editor show LeetCode's own diagrams.
      imgSrc: ["'self'", "data:", ...(FEATURES.solveEditor ? ["https://assets.leetcode.com"] : [])],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      manifestSrc: ["'self'"],
      workerSrc: ["'self'"],
    },
  },
  frameguard: { action: "deny" },
}));
app.use(["/api", "/auth"], (request, response, next) => {
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("Pragma", "no-cache");
  next();
});
app.use(enforceWriteOrigin);

if (IS_HOSTED) {
  app.use(
    session({
      name: "dsa_tracker.sid",
      secret: process.env.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      store: new SqliteSessionStore(db),
      cookie: {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        maxAge: SESSION_LIFETIME_MS,
      },
    }),
  );
  app.use(passport.initialize());
  app.use(passport.session());
  configurePassport();
}

app.get("/api/health", (request, response) => {
  response.json({ ok: true });
});

app.get("/api/env", (request, response) => {
  response.json({
    env: ENV,
    isQa: IS_QA,
    authRequired: AUTH_REQUIRED,
    publicSignupEnabled: PUBLIC_SIGNUP_ENABLED,
    accountDeletionEnabled: IS_HOSTED,
    storageMode: IS_HOSTED ? "cloud" : "local",
    localTrackerDownloadEnabled: Boolean(localTrackerDownload),
    features: FEATURES,
    interviewerProviders: FEATURES.interviewer ? Interviewer.providerNames(process.env) : [],
    releaseNotes: VISIBLE_RELEASE_NOTES[0] || null,
    pastReleaseNotes: VISIBLE_RELEASE_NOTES.slice(1),
  });
});

app.get("/api/local-tracker.zip", (request, response, next) => {
  if (!IS_HOSTED || !localTrackerDownload) return response.sendStatus(404);
  return requireAllowedUser(request, response, next);
}, (request, response) => {
  response.setHeader("Content-Type", "application/zip");
  response.setHeader("Content-Disposition", 'attachment; filename="DSA-Tracker-Local.zip"');
  response.setHeader("Cache-Control", "private, no-store");
  response.send(localTrackerDownload);
});

app.get("/api/me", (request, response) => {
  if (!IS_HOSTED) {
    response.json({ authRequired: false, authenticated: true, allowed: true, user: null });
    return;
  }

  if (!request.user) {
    response.json({ authRequired: true, authenticated: false, allowed: false, user: null, sessionBinding: null });
    return;
  }

  response.json({
    authRequired: true,
    authenticated: true,
    allowed: Boolean(request.user.is_allowed) && accountEmailAllowed(request.user.email),
    user: publicUser(request.user),
    sessionBinding: createSessionBinding(request.sessionID, request.user.id),
    watcherConsentScope: FEATURES.interviewer && process.env.SESSION_SECRET
      ? crypto.createHmac("sha256", process.env.SESSION_SECRET).update(`watcher-consent:${request.user.id}`).digest("hex")
      : null,
  });
});

app.get("/auth/google", hostedOnly, limitOAuthStart, passport.authenticate("google", { scope: ["profile", "email"] }));

app.get(
  "/auth/google/callback",
  hostedOnly,
  (request, response, next) => {
    passport.authenticate("google", (error, user, info) => {
      if (error) return next(error);
      if (!user) return response.redirect(`/index.html?auth=${info?.message === "signup_full" ? "full" : "failed"}`);
      return request.logIn(user, (loginError) => loginError ? next(loginError) : response.redirect("/index.html"));
    })(request, response, next);
  },
);

app.post("/auth/logout", hostedOnly, (request, response, next) => {
  if (request.user && !matchesSessionBinding(request)) {
    response.status(409).json({ error: "The active account changed in another tab", code: "session_changed" });
    return;
  }
  request.logout((error) => {
    if (error) {
      next(error);
      return;
    }
    request.session.destroy(() => {
      response.clearCookie("dsa_tracker.sid");
      response.json({ ok: true });
    });
  });
});

app.post("/api/account/delete", hostedOnly, requireAuthenticatedSession, controlRequestBody, async (request, response, next) => {
  if (request.body?.confirmation !== "DELETE") {
    return response.status(400).json({ error: "Enter DELETE to confirm account deletion" });
  }
  try {
    let recoveryReceipt;
    if (RECOVERY_ACTIVE) {
      if (!recoveryReady) return response.status(503).json({ error: "Account deletion is temporarily unavailable. Please retry." });
      const row = db.prepare("SELECT recovery_id FROM users WHERE id = ?").get(request.user.id);
      if (!row) return response.status(409).json({ error: "Account no longer exists" });
      try { recoveryReceipt = { id: row.recovery_id, key: await require("./recovery-ledger.js").recordConfigured(row.recovery_id) }; }
      catch (_) { return response.status(503).json({ error: "Account deletion is temporarily unavailable. Please retry." }); }
    }
    if (!DbStore.deleteUserAccount(db, request.user.id, { recoveryReceipt })) return response.status(409).json({ error: "Account no longer exists" });
    request.session = null;
    response.clearCookie("dsa_tracker.sid", { path: "/" });
    return response.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

function rejectPersonalInstance(request, response, next) {
  if (request.get("X-Tracker-Local-Instance") !== undefined) {
    response.status(409).json({ error: "The personal tracker is not running here", code: "local_instance_changed" });
    return;
  }
  next();
}

app.get("/api/state", rejectPersonalInstance, requireAllowedUser, async (request, response, next) => {
  try {
    if (IS_HOSTED) {
      response.json(getHostedState(request.user.id));
      return;
    }

    const state = await getLocalState();
    response.json(state);
  } catch (error) {
    next(error);
  }
});

app.post("/api/state", rejectPersonalInstance, requireAllowedUser, stateRequestBody, async (request, response, next) => {
  try {
    const validation = validateTrackerState(request.body);
    if (!validation.ok) {
      response.status(400).json({ error: validation.error });
      return;
    }

    if (IS_HOSTED) {
      const result = saveHostedState(request.user.id, request.body);
      response.status(result.status).json(result.body);
      return;
    }

    const result = await saveLocalState(request.body);
    response.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
});

app.put("/api/practice-queue", rejectPersonalInstance, requireAllowedUser, stateRequestBody, async (request, response, next) => {
  try {
    const body = request.body || {};
    if (!ServerInputValidation.isPlainObject(body)) {
      response.status(400).json({ error: "Invalid practice queue request" });
      return;
    }
    const revisionValidation = ServerInputValidation.validateRevision(body.revision, { required: true });
    if (!revisionValidation.ok) {
      response.status(400).json({ error: revisionValidation.error });
      return;
    }
    const queue = body.practiceV2Queue ?? null;
    const queueValidation = ServerInputValidation.validatePracticeQueue(queue);
    if (!queueValidation.ok) {
      response.status(400).json({ error: queueValidation.error });
      return;
    }
    const expectedRevision = revisionValidation.revision;
    if (IS_HOSTED) {
      const result = DbStore.savePracticeQueue(db, request.user.id, queue, expectedRevision);
      response.status(result.status).json(result.body);
      return;
    }
    const result = await saveLocalState({ revision: expectedRevision, practiceV2Queue: queue }, { queueOnly: true });
    response.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
});

app.get("/api/leaderboard/profile", requireLeaderboardAccess, (request, response) => {
  if (isQaLeaderboardRequest()) {
    response.json(qaLeaderboardProfile);
    return;
  }

  ensureLeaderboardBaseline(request.user.id);
  response.json(getSocialProfile(request.user.id));
});

app.post("/api/leaderboard/profile", requireLeaderboardAccess, controlRequestBody, (request, response) => {
  handleSaveSocialProfile(request, response);
});

app.get("/api/social/profile", requireLeaderboardAccess, (request, response) => {
  if (isQaLeaderboardRequest()) {
    response.json(qaLeaderboardProfile);
    return;
  }

  ensureLeaderboardBaseline(request.user.id);
  response.json(getSocialProfile(request.user.id));
});

app.post("/api/social/profile", requireLeaderboardAccess, controlRequestBody, (request, response) => {
  handleSaveSocialProfile(request, response);
});

function handleSaveSocialProfile(request, response) {
  const profile = request.body || {};
  const existingProfile = isQaLeaderboardRequest()
    ? qaLeaderboardProfile
    : request.user?.id
      ? getSocialProfile(request.user.id)
      : {};
  const leaderboardOptedIn = profile.leaderboardOptedIn === undefined
    ? profile.optedIn === undefined
      ? Boolean(existingProfile.leaderboardOptedIn || existingProfile.optedIn)
      : Boolean(profile.optedIn)
    : Boolean(profile.leaderboardOptedIn);
  const pactsOptedIn = FEATURES.friendPulse
    ? profile.pactsOptedIn === undefined
      ? Boolean(existingProfile.pactsOptedIn)
      : Boolean(profile.pactsOptedIn)
    : Boolean(existingProfile.pactsOptedIn);
  const displayName = String(profile.displayName ?? existingProfile.displayName ?? "").trim().slice(0, 40);
  const timezone = normalizeNotificationTimezone(profile.timezone);
  const submittedHandle = profile.handle === undefined ? existingProfile.handle || "" : profile.handle || "";
  const handleValidation = FEATURES.friendPulse
    ? normalizeSocialHandle(submittedHandle)
    : { ok: true, handle: existingProfile.handle || "" };
  const handle = handleValidation.handle;
  const shouldValidatePactProfile = FEATURES.friendPulse && pactsOptedIn;

  if ((leaderboardOptedIn || shouldValidatePactProfile) && displayName.length < 2) {
    response.status(400).json({ error: "Display name is required to opt in" });
    return;
  }

  if (!handleValidation.ok) {
    response.status(400).json({ error: handleValidation.error });
    return;
  }

  if (shouldValidatePactProfile && !handle) {
    response.status(400).json({ error: "Handle is required to enable daily pacts" });
    return;
  }

  if (isQaLeaderboardRequest()) {
    qaLeaderboardProfile = {
      displayName: displayName || "QA You",
      handle: handle || qaLeaderboardProfile.handle || "qayou",
      optedIn: leaderboardOptedIn,
      leaderboardOptedIn,
      pactsOptedIn,
      timezone,
    };
    response.json(qaLeaderboardProfile);
    return;
  }

  const existingHandleOwner = handle ? getUserIdBySocialHandle(handle) : null;
  if (existingHandleOwner && existingHandleOwner !== request.user.id) {
    response.status(409).json({ error: "That handle is already taken" });
    return;
  }

  saveSocialProfile(request.user.id, { displayName, handle, leaderboardOptedIn, pactsOptedIn, timezone });
  ensureLeaderboardBaseline(request.user.id);
  response.json(getSocialProfile(request.user.id));
}

app.get("/api/leaderboard", requireLeaderboardAccess, limitLeaderboardReads, async (request, response, next) => {
  try {
    if (isQaLeaderboardRequest()) {
      response.json(await getQaLeaderboard());
      return;
    }

    response.json(getLeaderboard(request.user.id));
  } catch (error) {
    next(error);
  }
});

app.get("/api/friend-pulse", requireFeature("friendPulse"), requireLeaderboardAccess, async (request, response, next) => {
  try {
    if (isQaLeaderboardRequest()) {
      response.json(await getQaFriendPulse());
      return;
    }

    response.json(getFriendPulse(request.user.id));
  } catch (error) {
    next(error);
  }
});

app.get("/api/friend-pulse/search", requireFeature("friendPulse"), requireLeaderboardAccess, (request, response) => {
  const handleValidation = normalizeSocialHandle(request.query.handle || request.query.q || "");
  if (!handleValidation.ok) {
    response.json({ results: [] });
    return;
  }

  if (isQaLeaderboardRequest()) {
    response.json({ results: getQaFriendSearchResults(handleValidation.handle) });
    return;
  }

  response.json({ results: searchFriendByHandle(request.user.id, handleValidation.handle) });
});

app.post("/api/friend-pulse/requests", requireFeature("friendPulse"), requireLeaderboardAccess, controlRequestBody, (request, response) => {
  const body = request.body || {};
  if (isQaLeaderboardRequest()) {
    sendQaPactResult(response, createQaPactRequest(body.handle || ""), 201);
    return;
  }

  const result = createFriendPactRequest(request.user.id, body.handle || "");
  response.status(result.status).json(result.body);
});

app.post("/api/friend-pulse/requests/:id/accept", requireFeature("friendPulse"), requireLeaderboardAccess, (request, response) => {
  if (isQaLeaderboardRequest()) {
    sendQaPactResult(response, updateQaPactRequest(request.params.id, "active"));
    return;
  }

  const result = updateFriendPactRequest(request.user.id, request.params.id, "active");
  response.status(result.status).json(result.body);
});

app.post("/api/friend-pulse/requests/:id/decline", requireFeature("friendPulse"), requireLeaderboardAccess, (request, response) => {
  if (isQaLeaderboardRequest()) {
    sendQaPactResult(response, updateQaPactRequest(request.params.id, "declined"));
    return;
  }

  const result = updateFriendPactRequest(request.user.id, request.params.id, "declined");
  response.status(result.status).json(result.body);
});

app.post("/api/friend-pulse/requests/:id/retract", requireFeature("friendPulse"), requireLeaderboardAccess, (request, response) => {
  if (isQaLeaderboardRequest()) {
    sendQaPactResult(response, retractQaPactRequest(request.params.id));
    return;
  }

  const result = retractFriendPactRequest(request.user.id, request.params.id);
  response.status(result.status).json(result.body);
});

app.post("/api/friend-pulse/pacts/:id/remove", requireFeature("friendPulse"), requireLeaderboardAccess, (request, response) => {
  if (isQaLeaderboardRequest()) {
    sendQaPactResult(response, removeQaPact(request.params.id));
    return;
  }

  const result = removeFriendPact(request.user.id, request.params.id);
  response.status(result.status).json(result.body);
});

app.post("/api/interviewer", requireFeature("interviewer"), requireAllowedUser, interviewerRequestBody, async (request, response, next) => {
  const turn = Interviewer.readTurn(request.body, (slug) => problemsBySlug.get(slug));
  if (!turn) return response.status(400).json({ error: "Invalid watcher request", reason: "problem" });
  // QA only: sends the same moment to a chosen model, to compare them. Nothing is saved, and the daily limits don't apply.
  const { model: requestedModel, effort } = (IS_QA && request.body.compare) || {};
  const model = requestedModel ? String(requestedModel) : undefined;
  if (model && !Interviewer.canUse(model, process.env)) return response.status(400).json({ error: "That model is not available" });
  const providers = Interviewer.providerNames(process.env, model).join(",");
  if (request.get("X-Interviewer-Providers") !== providers) return response.status(409).json({ reason: "providers" });
  const userId = request.user.id;
  const stop = (status, reason) => response.status(status).json({ error: "The watcher is not available", reason });
  const today = new Date().toISOString().slice(0, 10);
  const isReview = turn.moment === "review";
  const used = db.prepare("SELECT turns, reviews FROM interviewer_usage WHERE user_id = ? AND day = ?").get(userId, today) || { turns: 0, reviews: 0 };
  if (!model && (isReview ? used.reviews : used.turns - used.reviews) >= INTERVIEWER_PER_DAY[turn.moment]) return stop(429, isReview ? "reviews" : "turns");
  const spent = db.prepare("SELECT coalesce(sum(cost_micros), 0) AS everyone, coalesce(sum(cost_micros) FILTER (WHERE user_id = ?), 0) AS account FROM interviewer_usage WHERE day >= ?")
    .get(userId, `${today.slice(0, 7)}-01`);
  if (!(spent.everyone < INTERVIEWER_MONTHLY_LIMIT_USD * 1_000_000 && spent.account < INTERVIEWER_ACCOUNT_MONTHLY_LIMIT_USD * 1_000_000)) return stop(429, "limit");
  // Following the code must never make the user wait for the review, so it has its own slot.
  const slot = `${userId}:${turn.moment}`;
  if (interviewerTurnsInFlight.has(slot)) return stop(429, "busy");
  interviewerTurnsInFlight.add(slot);
  const record = (cost) => db.prepare(`
    INSERT INTO interviewer_usage (user_id, day, turns, reviews, cost_micros) VALUES (?, ?, 1, ?, ?)
    ON CONFLICT(user_id, day) DO UPDATE SET turns = turns + 1, reviews = reviews + excluded.reviews, cost_micros = cost_micros + excluded.cost_micros
  `).run(userId, today, isReview ? 1 : 0, Math.ceil(cost * 1_000_000));
  const person = crypto.createHmac("sha256", process.env.SESSION_SECRET).update(`interviewer:${userId}`).digest("hex");
  try {
    const { reply, cost } = await Interviewer.takeTurn(turn, { env: process.env, model, effort, person });
    record(cost);
    if (model) return response.json({ ...reply, cost });
    return response.json(isReview ? { ...reply, id: InterviewerReviews.save(db, userId, turn, reply) } : reply);
  } catch (error) {
    if (!error.reason) return next(error);
    record(error.cost);
    return stop(502, error.reason);
  } finally {
    interviewerTurnsInFlight.delete(slot);
  }
});

app.post("/api/interviewer/reviews/:id/useful", requireFeature("interviewer"), requireAllowedUser, controlRequestBody, (request, response) => {
  if (typeof request.body?.useful !== "boolean") return response.status(400).json({ error: "Invalid rating" });
  const saved = InterviewerReviews.rate(db, request.user.id, Number(request.params.id), request.body.useful);
  return response.status(saved ? 200 : 404).json({ ok: saved });
});

// For the owner only. Everyone else gets the same answer as for a page that doesn't exist.
app.get("/watcher-reviews", (request, response, next) => {
  if (!IS_HOSTED || !request.isAuthenticated?.() || !request.user?.is_allowed || !isEmailAllowed(request.user.email, ownerEmails)) return next();
  response.setHeader("Cache-Control", "private, no-store");
  return response.type("html").send(InterviewerReviews.page(db));
});

app.get("/api/notifications/config", requireAllowedUser, (request, response) => {
  if (!FEATURES.phoneReminders || !IS_HOSTED) {
    response.json({
      available: false,
      configured: false,
      vapidPublicKey: "",
      settings: null,
      reason: FEATURES.phoneReminders
        ? "Phone reminders are available in the hosted app."
        : "Phone reminders are turned off.",
    });
    return;
  }

  response.json({
    available: true,
    configured: NOTIFICATIONS_CONFIGURED,
    vapidPublicKey: NOTIFICATIONS_CONFIGURED ? VAPID_PUBLIC_KEY : "",
    settings: getNotificationSettings(request.user.id, parseEndpointFilter(request.get("x-tracker-push-endpoint"))),
    reason: NOTIFICATIONS_CONFIGURED ? "" : "Server push keys are not configured yet.",
  });
});

app.post("/api/notifications/subscribe", requireAllowedUser, controlRequestBody, (request, response) => {
  if (!FEATURES.phoneReminders || !IS_HOSTED || !NOTIFICATIONS_CONFIGURED) {
    response.status(503).json({ error: "Notifications are not configured" });
    return;
  }

  const result = registerPushSubscription(
    db,
    request.user.id,
    request.body?.subscription,
    normalizeNotificationSettings(request.body || {}),
    request.body?.previousEndpoint,
  );
  if (result.status !== 200) {
    response.status(result.status).json({ error: result.error });
    return;
  }

  response.json({ ok: true, settings: getNotificationSettings(request.user.id, result.endpoint) });
});

app.post("/api/notifications/settings", requireAllowedUser, controlRequestBody, (request, response) => {
  if (!FEATURES.phoneReminders || !IS_HOSTED || !NOTIFICATIONS_CONFIGURED) {
    response.status(503).json({ error: "Notifications are not configured" });
    return;
  }

  const endpoint = parseEndpointFilter(request.body?.endpoint);
  if (!endpoint) {
    response.status(400).json({ error: "Invalid device subscription" });
    return;
  }
  const settings = normalizeNotificationSettings(request.body || {});
  if (!updatePushSubscriptionSettings(request.user.id, endpoint, settings)) {
    response.status(404).json({ error: "This device is not registered to your account" });
    return;
  }
  response.json({ ok: true, settings: getNotificationSettings(request.user.id, endpoint) });
});

app.post("/api/notifications/unsubscribe", requireAllowedUser, controlRequestBody, (request, response) => {
  if (!IS_HOSTED) {
    response.json({ ok: true, settings: null });
    return;
  }

  const endpoint = parseEndpointFilter(request.body?.endpoint);
  if (!endpoint) {
    response.status(400).json({ error: "Invalid device subscription" });
    return;
  }
  deletePushSubscription(request.user.id, endpoint);
  response.json({ ok: true, settings: getNotificationSettings(request.user.id) });
});

app.post("/api/notifications/test", requireAllowedUser, controlRequestBody, async (request, response, next) => {
  try {
    if (!FEATURES.phoneReminders || !IS_HOSTED || !NOTIFICATIONS_CONFIGURED) {
      response.status(503).json({ error: "Notifications are not configured" });
      return;
    }

    const endpoint = parseEndpointFilter(request.body?.endpoint);
    if (!endpoint) {
      response.status(400).json({ error: "Invalid device subscription" });
      return;
    }
    const subscription = db.prepare("SELECT * FROM push_subscriptions WHERE user_id = ? AND endpoint = ? AND enabled = 1")
      .get(request.user.id, endpoint);
    if (!subscription) {
      response.status(404).json({ error: "This device is not registered to your account" });
      return;
    }
    if (!reserveTestSend(db, request.user.id)) {
      response.setHeader("Retry-After", String(TEST_COOLDOWN_SECONDS));
      response.status(429).json({ error: "Wait a minute before sending another test notification" });
      return;
    }
    const result = await sendPracticeTestNotification(subscription);
    response.json({ ok: true, sent: result.sent, failed: result.failed, stale: result.stale });
  } catch (error) {
    next(error);
  }
});

if (!IS_HOSTED) {
  app.post("/api/reset-qa", async (request, response, next) => {
    try {
      await handleResetQa(response);
    } catch (error) {
      next(error);
    }
  });
}

app.use("/api", (request, response) => {
  response.status(404).json({ error: "Not found" });
});

// The debugger runs the user's Python in their own browser, with Pyodide. Only its worker may run WebAssembly,
// and it can reach nothing except these files, so code pasted into the editor can't use the user's account.
const PYODIDE_FOLDER = path.dirname(require.resolve("pyodide/package.json"));
const PYODIDE_VERSION = require("pyodide/package.json").version;
const PYODIDE_FILES = new Map([
  ["pyodide.mjs", "text/javascript"], ["pyodide.asm.mjs", "text/javascript"], ["pyodide.asm.wasm", "application/wasm"],
  ["python_stdlib.zip", "application/zip"], ["pyodide-lock.json", "application/json"],
]);
const pyodideCompressed = new Map();

app.get("/solve-debugger-worker.js", requireFeature("solveEditor"), (request, response) => {
  const files = `${IS_HOSTED ? HOSTED_ORIGIN : `${request.protocol}://${request.get("host")}`}/pyodide/`;
  response.setHeader("Content-Security-Policy", `default-src 'none'; script-src ${files} 'wasm-unsafe-eval'; connect-src ${files}`);
  response.setHeader("Cache-Control", "no-cache");
  response.sendFile(path.join(ROOT, "solve-debugger-worker.js"));
});

app.get("/pyodide/solve-debugger.py", requireFeature("solveEditor"), (request, response) => {
  response.setHeader("Cache-Control", "no-cache");
  response.type("text/plain").sendFile(path.join(ROOT, "solve-debugger.py"));
});

app.get(`/pyodide/${PYODIDE_VERSION}/:file`, requireFeature("solveEditor"), async (request, response, next) => {
  const { file } = request.params;
  if (!PYODIDE_FILES.has(file)) return next();
  // It is a large download, so only for people who are signed in, and once per browser.
  if (IS_HOSTED && !request.isAuthenticated?.()) return response.status(401).send("Sign in first");
  response.setHeader("Cache-Control", "private, max-age=31536000, immutable");
  response.type(PYODIDE_FILES.get(file));
  if (file.endsWith(".zip") || request.acceptsEncodings("br") !== "br") return response.sendFile(path.join(PYODIDE_FOLDER, file));
  try {
    if (!pyodideCompressed.has(file)) {
      pyodideCompressed.set(file, fs.readFile(path.join(PYODIDE_FOLDER, file)).then((contents) => promisify(zlib.brotliCompress)(contents, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 },
      })));
    }
    response.setHeader("Vary", "Accept-Encoding");
    response.setHeader("Content-Encoding", "br");
    response.send(await pyodideCompressed.get(file));
  } catch (error) {
    pyodideCompressed.delete(file);
    next(error);
  }
});

app.use(requirePageAccess, async (request, response, next) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.status(404).send("Not found");
    return;
  }

  try {
    await serveStatic(request, response);
  } catch (error) {
    next(error);
  }
});

app.use((error, request, response, next) => {
  if (response.headersSent) return next(error);
  if (error?.type === "entity.too.large") {
    response.status(413).json({ error: "Request body is too large" });
    return;
  }
  if (["entity.parse.failed", "request.aborted", "request.size.invalid"].includes(error?.type)) {
    response.status(400).json({ error: "Invalid JSON request body" });
    return;
  }
  if (["encoding.unsupported", "charset.unsupported"].includes(error?.type)) {
    response.status(415).json({ error: "Unsupported request body encoding" });
    return;
  }

  console.error("Tracker request failed", {
    method: request.method,
    route: request.route?.path || "",
    category: typeof error?.code === "string" && /^[A-Z][A-Z0-9_]{0,40}$/.test(error.code) ? error.code : "internal_error",
  });
  response.status(500).json({ error: "Internal server error" });
});

function requireJsonBody(request, response, next) {
  if (!request.is("application/json")) {
    response.status(415).json({ error: "Send an application/json request body" });
    return;
  }
  next();
}

httpServer = app.listen(PORT, HOST, () => {
  console.log(`DSA Tracker running at http://127.0.0.1:${httpServer.address().port}/index.html`);
  console.log(`Environment: ${ENV}`);
  console.log(`Storage mode: ${IS_HOSTED ? "cloud" : "local"}`);
  console.log(`Auth required: ${AUTH_REQUIRED}`);
  console.log(`Host: ${HOST}`);
  console.log(`Feature flags: ${JSON.stringify(FEATURES)}`);
  if (recoveryReady) {
    require("./recovery-scheduler.js").startRecovery({ source: SQLITE_PATH });
    require("./recovery-ledger.js").startDrain(db);
  }
  if (IS_HOSTED) console.log(`SQLite path: ${SQLITE_PATH}`);
  else console.log(`State file: ${STATE_FILE}`);
  if (IS_HOSTED) {
    console.log(`Push notifications: ${NOTIFICATIONS_CONFIGURED ? "configured" : "not configured"}`);
    if (NOTIFICATIONS_CONFIGURED) console.log(`VAPID subject: ${describeVapidSubject(VAPID_SUBJECT)}`);
  }
});
httpServer.ref();

// Railway stops the old instance with SIGTERM on every redeploy and when the service sleeps.
// Without a handler Node dies from the signal, npm reports "command failed", and Railway
// emails a "Deployment crashed" alert. Finish in-flight requests, close SQLite, and exit 0.
let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down`);
  const forceExit = setTimeout(() => {
    console.warn("Shutdown took too long; closing open connections");
    httpServer.closeAllConnections?.();
    finish();
  }, SHUTDOWN_GRACE_MS);
  forceExit.unref();
  httpServer.close(finish);
  httpServer.closeIdleConnections?.();
}
let finished = false;
function finish() {
  if (finished) return;
  finished = true;
  try {
    db?.close();
  } catch (error) {
    console.warn("Could not close SQLite cleanly", error?.code || error?.message || error);
  }
  process.exit(0);
}
process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));

if (IS_HOSTED && FEATURES.phoneReminders && NOTIFICATIONS_CONFIGURED) {
  setInterval(() => {
    sendDuePracticeReminders().catch(() => console.warn("Practice reminder check failed"));
  }, NOTIFICATION_CHECK_INTERVAL_MS).unref();
}

function readFeatureFlag(name, defaultValue = false) {
  const raw = String(process.env[name] || "").trim().toLowerCase();
  if (!raw) return defaultValue;
  if (["1", "true", "yes", "on"].includes(raw)) return true;
  if (["0", "false", "no", "off"].includes(raw)) return false;
  return defaultValue;
}

function callbackOrigin(value) {
  try {
    return new URL(value).origin;
  } catch {
    return "";
  }
}

function inlineScriptHashes() {
  const html = fsSync.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)];
  return scripts.map((match) => {
    const source = match[1].replace(/\r\n?/g, "\n");
    const digest = crypto.createHash("sha256").update(source).digest("base64");
    return `'sha256-${digest}'`;
  });
}

function enforceWriteOrigin(request, response, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase())) {
    next();
    return;
  }

  const fetchSite = String(request.get("sec-fetch-site") || "").trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin") {
    response.status(403).json({ error: "Cross-origin request rejected" });
    return;
  }

  const origins = [];
  const originHeader = request.get("origin");
  const refererHeader = request.get("referer");
  if (originHeader !== undefined) origins.push(parseHttpOrigin(originHeader));
  if (refererHeader !== undefined) origins.push(parseHttpOrigin(refererHeader));
  if (origins.some((origin) => !origin)) {
    response.status(403).json({ error: "Invalid request origin" });
    return;
  }

  if (IS_HOSTED) {
    if (origins.length === 0 || origins.some((origin) => origin !== HOSTED_ORIGIN)) {
      response.status(403).json({ error: "Cross-origin request rejected" });
      return;
    }
    next();
    return;
  }

  // Command-line QA clients often have no browser origin metadata. Preserve
  // those requests, while requiring browser-origin metadata to match a local
  // loopback or explicitly configured local host.
  if (origins.length === 0 && !fetchSite) {
    next();
    return;
  }
  const allowedOrigins = localExpectedOrigins();
  if (origins.length === 0 || origins.some((origin) => !allowedOrigins.has(origin))) {
    response.status(403).json({ error: "Cross-origin request rejected" });
    return;
  }
  next();
}

function parseHttpOrigin(value) {
  try {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.origin === "null") return "";
    return parsed.origin;
  } catch {
    return "";
  }
}

function createSessionBinding(sessionId, userId) {
  if (!sessionId || !userId || !IS_HOSTED) return null;
  return crypto.createHmac("sha256", process.env.SESSION_SECRET)
    .update(`${sessionId}\0${userId}`)
    .digest("base64url");
}

function matchesSessionBinding(request) {
  const expected = createSessionBinding(request.sessionID, request.user?.id);
  const provided = request.get("x-tracker-session");
  if (!expected || !provided) return false;
  const expectedBytes = Buffer.from(expected);
  const providedBytes = Buffer.from(provided);
  return expectedBytes.length === providedBytes.length && crypto.timingSafeEqual(expectedBytes, providedBytes);
}

function localExpectedOrigins() {
  const address = httpServer?.address();
  const port = address && typeof address === "object" ? address.port : PORT;
  if (!Number.isInteger(port) || port < 0) return new Set();

  const configuredHost = String(HOST || "127.0.0.1").trim().replace(/^\[|\]$/g, "").toLowerCase();
  const loopbackHosts = ["localhost", "127.0.0.1", "::1"];
  const isWildcard = ["0.0.0.0", "::", ""].includes(configuredHost);
  const isLoopback = loopbackHosts.includes(configuredHost);
  const hosts = new Set(isWildcard || isLoopback ? loopbackHosts : [configuredHost]);
  const suffix = port === 80 ? "" : `:${port}`;
  return new Set([...hosts].map((host) => {
    const urlHost = host.includes(":") ? `[${host}]` : host;
    return new URL(`http://${urlHost}${suffix}`).origin;
  }));
}

function validateConfig() {
  if (!Number.isSafeInteger(MAX_STATE_BYTES) || MAX_STATE_BYTES <= 0) {
    throw new Error("MAX_STATE_BYTES must be a positive integer number of bytes");
  }
  if (!Number.isSafeInteger(BACKUP_RETENTION) || BACKUP_RETENTION < 0) {
    throw new Error("BACKUP_RETENTION must be a non-negative integer");
  }

  if (!IS_HOSTED) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Production mode requires AUTH_REQUIRED=true; refusing to start with unauthenticated file storage.");
    }
    if (!isLoopbackBindHost(HOST)) {
      throw new Error("Unauthenticated local mode must bind to a loopback host.");
    }
    return;
  }

  const required = [
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GOOGLE_CALLBACK_URL",
    "SESSION_SECRET",
    "SQLITE_PATH",
  ];
  const missing = required.filter((key) => !String(process.env[key] || "").trim());
  if (missing.length > 0) {
    throw new Error(`Hosted mode is missing required env vars: ${missing.join(", ")}`);
  }

  if (process.env.NODE_ENV !== "production") {
    throw new Error("Hosted mode requires NODE_ENV=production so session cookies stay secure.");
  }

  let callbackUrl;
  try {
    callbackUrl = new URL(GOOGLE_CALLBACK_URL);
  } catch {
    throw new Error("Hosted mode requires GOOGLE_CALLBACK_URL to be an absolute HTTPS URL.");
  }
  if (callbackUrl.protocol !== "https:" || callbackUrl.username || callbackUrl.password) {
    throw new Error("Hosted mode requires GOOGLE_CALLBACK_URL to be an absolute HTTPS URL.");
  }
  if (!PUBLIC_SIGNUP_ENABLED && allowedEmails.size === 0) {
    throw new Error("Hosted mode requires at least one email in ALLOWED_EMAILS.");
  }
  if (!Number.isSafeInteger(MAX_PUBLIC_ACCOUNTS) || MAX_PUBLIC_ACCOUNTS < 0) {
    throw new Error("MAX_PUBLIC_ACCOUNTS must be a whole number.");
  }
  if (Buffer.byteLength(process.env.SESSION_SECRET, "utf8") < 32) {
    throw new Error("Hosted mode requires SESSION_SECRET to be at least 32 bytes.");
  }

  if (FEATURES.phoneReminders && NOTIFICATIONS_CONFIGURED && !isValidVapidSubject(VAPID_SUBJECT)) {
    throw new Error("Hosted push notifications require VAPID_SUBJECT to be a real mailto: or https:// contact value.");
  }
}

function isLoopbackBindHost(value) {
  const host = String(value || "").trim().replace(/^\[|\]$/g, "").toLowerCase();
  return ["127.0.0.1", "localhost", "::1"].includes(host);
}

function limitOAuthStart(request, response, next) {
  const key = request.ip || request.socket.remoteAddress || "unknown";
  const result = consumeFixedWindow(oauthStartRateLimits, key, MAX_OAUTH_STARTS_PER_WINDOW, RATE_LIMIT_WINDOW_MS);
  if (result.allowed) {
    next();
    return;
  }
  response.setHeader("Retry-After", String(result.retryAfterSeconds));
  response.status(429).json({ error: "Too many sign-in attempts", code: "rate_limited" });
}

function limitLeaderboardReads(request, response, next) {
  if (!IS_HOSTED) return next();
  const result = consumeFixedWindow(leaderboardReadRateLimits, String(request.user.id), 30, RATE_LIMIT_WINDOW_MS);
  if (result.allowed) return next();
  response.setHeader("Retry-After", String(result.retryAfterSeconds));
  return response.status(429).json({ error: "Too many requests", code: "rate_limited" });
}

function consumeFixedWindow(limits, key, maxCount, windowMs) {
  const now = Date.now();
  let entry = limits.get(key);
  if (!entry || entry.expiresAt <= now) {
    if (limits.size >= 10_000) {
      for (const [oldKey, oldEntry] of limits) {
        if (oldEntry.expiresAt <= now) limits.delete(oldKey);
      }
      if (limits.size >= 10_000) limits.delete(limits.keys().next().value);
    }
    entry = { count: 1, expiresAt: now + windowMs };
    limits.set(key, entry);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= maxCount) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.expiresAt - now) / 1000)) };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function requireFeature(feature) {
  return (request, response, next) => {
    if (FEATURES[feature]) {
      next();
      return;
    }
    response.status(404).json({ error: "Feature disabled" });
  };
}

function isValidVapidSubject(value) {
  const subject = String(value || "").trim();
  if (subject.endsWith(".local")) return false;
  return /^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/i.test(subject) || /^https:\/\/[^/\s]+/i.test(subject);
}

function describeVapidSubject(value) {
  const subject = String(value || "").trim();
  if (subject.startsWith("mailto:")) {
    const domain = subject.split("@").pop() || "unknown";
    return `mailto domain ${domain}`;
  }
  try {
    return new URL(subject).origin;
  } catch {
    return "invalid";
  }
}

function configurePassport() {
  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser((id, done) => {
    try {
      done(null, getUserById(id));
    } catch (error) {
      done(error);
    }
  });

  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: GOOGLE_CALLBACK_URL,
        state: true,
        pkce: "S256",
        passReqToCallback: true,
      },
      (request, accessToken, refreshToken, profile, done) => {
        try {
          const email = verifiedGoogleEmail(profile);
          if (!email || !profile.id) {
            console.log("Google login denied: verified email missing");
            done(null, false, { message: "Verified Google email required" });
            return;
          }

          if (!accountEmailAllowed(email)) {
            console.log("Google login denied: email not allowlisted");
            done(null, false, { message: "This account is not invited to the private beta" });
            return;
          }

          const existing = getUserByGoogleSub(profile.id);
          if (existing && !existing.is_allowed) return done(null, false);
          // A callback whose initiating session was revoked cannot recreate an account.
          if (!db.prepare("SELECT 1 FROM sessions WHERE sid = ? AND expires > ?").get(request.sessionID, Date.now())) {
            return done(null, false);
          }
          if (!existing && PUBLIC_SIGNUP_ENABLED) {
            if (!isEmailAllowed(email, allowedEmails) &&
                db.prepare("SELECT count(*) AS n FROM users").get().n >= MAX_PUBLIC_ACCOUNTS) {
              console.warn("Public signup full: account limit reached");
              return done(null, false, { message: "signup_full" });
            }
            const ip = request.ip || request.socket.remoteAddress || "unknown";
            const perIp = consumeFixedWindow(signupRateLimits, ip, 5, 60 * 60_000);
            const global = consumeFixedWindow(signupGlobalRateLimits, "all", 100, 60 * 60_000);
            if (!perIp.allowed || !global.allowed) {
              console.warn("Public signup temporarily rate limited");
              return done(null, false);
            }
          }
          const user = upsertUser({
            googleSub: profile.id,
            email,
            name: profile.displayName || "",
            pictureUrl: profile.photos?.[0]?.value || "",
            isAllowed: true,
          });
          console.log("Google login allowed");
          done(null, user);
        } catch (error) {
          done(error);
        }
      },
    ),
  );
}

function accountEmailAllowed(email) {
  return PUBLIC_SIGNUP_ENABLED || isEmailAllowed(email, allowedEmails);
}

function requireAllowedUser(request, response, next) {
  if (!IS_HOSTED) {
    next();
    return;
  }

  if (!request.isAuthenticated?.() || !request.user) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  if (!request.user.is_allowed || !accountEmailAllowed(request.user.email)) {
    response.status(403).json({ error: "This account is not invited to the private beta" });
    return;
  }

  return requireAuthenticatedSession(request, response, next);
}

function requireAuthenticatedSession(request, response, next) {
  if (!request.isAuthenticated?.() || !request.user) {
    return response.status(401).json({ error: "Authentication required" });
  }
  if (!matchesSessionBinding(request)) {
    return response.status(409).json({ error: "The active account changed in another tab", code: "session_changed" });
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase())) {
    const result = consumeFixedWindow(accountWriteRateLimits, String(request.user.id), MAX_ACCOUNT_WRITES_PER_WINDOW, RATE_LIMIT_WINDOW_MS);
    if (!result.allowed) {
      response.setHeader("Retry-After", String(result.retryAfterSeconds));
      response.status(429).json({ error: "Too many account writes", code: "rate_limited" });
      return;
    }
  }

  next();
}

function requirePageAccess(request, response, next) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.status(404).send("Not found");
    return;
  }

  const pathname = decodedRequestPath(request);
  if (!pathname) {
    response.status(404).send("Not found");
    return;
  }
  const requestedPath = POLICY_ROUTES.get(pathname) || (isAppRoute(pathname) ? "/index.html" : pathname);
  if (isPublicAsset(requestedPath)) {
    request.publicFilePath = requestedPath;
    next();
    return;
  }

  response.status(404).send("Not found");
}

function hostedOnly(request, response, next) {
  if (!IS_HOSTED) {
    response.status(404).send("Not found");
    return;
  }
  next();
}

function requireLeaderboardAccess(request, response, next) {
  if (isQaLeaderboardRequest()) {
    next();
    return;
  }

  if (!IS_HOSTED) {
    response.status(404).send("Not found");
    return;
  }

  requireAllowedUser(request, response, next);
}

function isQaLeaderboardRequest() {
  return IS_QA && !IS_HOSTED;
}

function initDatabase(filePath) {
  const dbPath = path.resolve(filePath);
  const dir = path.dirname(dbPath);
  require("node:fs").mkdirSync(dir, { recursive: true });
  const database = new DatabaseSync(dbPath);
  createStartupSnapshot(database, dbPath, SQLITE_STARTUP_SNAPSHOT);
  database.exec("PRAGMA journal_mode = WAL");
  database.exec("PRAGMA foreign_keys = ON");
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      google_sub TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      name TEXT,
      picture_url TEXT,
      is_allowed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_login_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tracker_state (
      user_id INTEGER PRIMARY KEY,
      version INTEGER NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0,
      state_json TEXT NOT NULL,
      saved_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS state_backups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      revision INTEGER NOT NULL,
      state_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      reason TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      sid TEXT PRIMARY KEY,
      sess TEXT NOT NULL,
      expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);

    CREATE TABLE IF NOT EXISTS leaderboard_profiles (
      user_id INTEGER PRIMARY KEY,
      display_name TEXT NOT NULL DEFAULT '',
      opted_in INTEGER NOT NULL DEFAULT 0,
      handle TEXT NOT NULL DEFAULT '',
      leaderboard_opted_in INTEGER NOT NULL DEFAULT 0,
      pacts_opted_in INTEGER NOT NULL DEFAULT 0,
      timezone TEXT NOT NULL DEFAULT 'America/New_York',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS friend_pacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requester_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (requester_id) REFERENCES users(id),
      FOREIGN KEY (receiver_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS leaderboard_weekly_baselines (
      user_id INTEGER NOT NULL,
      week_start TEXT NOT NULL,
      due_count_start INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, week_start),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    -- What the watcher cost.
    CREATE TABLE IF NOT EXISTS interviewer_usage (
      user_id INTEGER NOT NULL,
      day TEXT NOT NULL,
      turns INTEGER NOT NULL,
      reviews INTEGER NOT NULL DEFAULT 0,
      cost_micros INTEGER NOT NULL,
      PRIMARY KEY (user_id, day),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    ${InterviewerReviews.TABLE}
  `);
  InterviewerReviews.removeOld(database);
  ensureColumn(database, "interviewer_usage", "reviews", "INTEGER NOT NULL DEFAULT 0");
  if (RECOVERY_ACTIVE) {
    try { require("./recovery-ledger.js").ensureIds(database); recoveryReady = true; }
    catch (_) { console.error("Recovery: initialization failed; backups and account deletion unavailable"); }
  }
  initializePushReminders(database);
  ensureColumn(database, "leaderboard_profiles", "handle", "TEXT NOT NULL DEFAULT ''");
  ServerDbMigrations.ensureLeaderboardOptInColumn(database);
  ensureColumn(database, "leaderboard_profiles", "pacts_opted_in", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(database, "leaderboard_profiles", "timezone", "TEXT NOT NULL DEFAULT 'America/New_York'");
  database.exec("CREATE UNIQUE INDEX IF NOT EXISTS leaderboard_profiles_handle_unique ON leaderboard_profiles(handle) WHERE handle <> ''");
  // Older deployments could have two directional rows for one pair. Keep the
  // strongest/current relationship before enforcing one row per unordered pair.
  ServerDbMigrations.ensureFriendPactPairUnique(database);
  database.exec("CREATE INDEX IF NOT EXISTS friend_pacts_participants_idx ON friend_pacts(requester_id, receiver_id, status)");
  reconcilePersistedAllowlist(database);
  DbStore.migratePendingUsersToV5(database, dbPath, {
    catalog: STUDY_CATALOG,
    backupRetention: BACKUP_RETENTION,
  });
  DbStore.applyAutoStudyScopeDefault(database);
  return database;
}

function createStartupSnapshot(database, dbPath, snapshotName) {
  if (!snapshotName) return;
  if (!/^[a-z0-9][a-z0-9._-]{2,79}$/i.test(snapshotName)) {
    throw new Error("SQLITE_STARTUP_SNAPSHOT must be a safe 3-80 character filename");
  }

  const snapshotPath = path.join(path.dirname(dbPath), `${snapshotName}.sqlite`);
  const created = createVerifiedSnapshot(database, dbPath, snapshotPath);
  console.log(`${created ? "Created" : "Verified existing"} SQLite startup snapshot: ${snapshotPath}`);
}

function ensureColumn(database, tableName, columnName, definition) {
  const columns = database.prepare(`PRAGMA table_info(${tableName})`).all();
  if (columns.some((column) => column.name === columnName)) return;
  database.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
}

function reconcilePersistedAllowlist(database) {
  if (PUBLIC_SIGNUP_ENABLED) {
    database.prepare("UPDATE users SET is_allowed = 1").run();
    return;
  }
  const emails = [...allowedEmails];
  if (emails.length === 0) {
    database.prepare("UPDATE users SET is_allowed = 0").run();
    return;
  }
  const placeholders = emails.map(() => "?").join(", ");
  database.prepare(`
    UPDATE users
    SET is_allowed = CASE WHEN lower(email) IN (${placeholders}) THEN 1 ELSE 0 END
  `).run(...emails);
}

function upsertUser({ googleSub, email, name, pictureUrl, isAllowed }) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (google_sub, email, name, picture_url, is_allowed, created_at, last_login_at${recoveryReady ? ", recovery_id" : ""})
    VALUES (?, ?, ?, ?, ?, ?, ?${recoveryReady ? ", ?" : ""})
    ON CONFLICT(google_sub) DO UPDATE SET
      email = excluded.email,
      name = excluded.name,
      picture_url = excluded.picture_url,
      is_allowed = excluded.is_allowed,
      last_login_at = excluded.last_login_at
  `).run(googleSub, email, name, pictureUrl, isAllowed ? 1 : 0, now, now, ...(recoveryReady ? [crypto.randomUUID()] : []));
  return getUserByGoogleSub(googleSub);
}

function getUserByGoogleSub(googleSub) {
  return rowToUser(db.prepare("SELECT * FROM users WHERE google_sub = ?").get(googleSub));
}

function getUserById(id) {
  return rowToUser(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
}

function rowToUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    google_sub: row.google_sub,
    email: row.email,
    name: row.name || "",
    picture_url: row.picture_url || "",
    is_allowed: Boolean(row.is_allowed),
  };
}

function publicUser(user) {
  return {
    email: user.email,
    name: user.name,
    pictureUrl: user.picture_url,
  };
}

function getSocialProfile(userId) {
  const row = db.prepare(`
    SELECT display_name, opted_in, handle, leaderboard_opted_in, pacts_opted_in, timezone
    FROM leaderboard_profiles
    WHERE user_id = ?
  `).get(userId);
  const leaderboardOptedIn = Boolean(row?.leaderboard_opted_in ?? row?.opted_in);
  return {
    displayName: row?.display_name || "",
    handle: row?.handle || "",
    optedIn: leaderboardOptedIn,
    leaderboardOptedIn,
    pactsOptedIn: Boolean(row?.pacts_opted_in),
    timezone: row?.timezone || "America/New_York",
  };
}

function saveSocialProfile(userId, profile) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO leaderboard_profiles (
      user_id,
      display_name,
      opted_in,
      handle,
      leaderboard_opted_in,
      pacts_opted_in,
      timezone,
      created_at,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      display_name = excluded.display_name,
      opted_in = excluded.opted_in,
      handle = excluded.handle,
      leaderboard_opted_in = excluded.leaderboard_opted_in,
      pacts_opted_in = excluded.pacts_opted_in,
      timezone = excluded.timezone,
      updated_at = excluded.updated_at
  `).run(
    userId,
    profile.displayName,
    profile.leaderboardOptedIn ? 1 : 0,
    profile.handle || "",
    profile.leaderboardOptedIn ? 1 : 0,
    profile.pactsOptedIn ? 1 : 0,
    profile.timezone || "America/New_York",
    now,
    now,
  );
}

function getUserIdBySocialHandle(handle) {
  const row = db.prepare("SELECT user_id FROM leaderboard_profiles WHERE handle = ?").get(handle);
  return row ? Number(row.user_id) : null;
}

function normalizeSocialHandle(value) {
  const handle = String(value || "").trim().replace(/^@/, "").toLowerCase();
  if (!handle) return { ok: true, handle: "" };
  if (!/^[a-z]{3,24}$/.test(handle)) {
    return { ok: false, handle, error: "Handle must be 3-24 letters only" };
  }
  return { ok: true, handle };
}

function getLeaderboard(currentUserId) {
  const weekStart = currentWeekStart();
  const weekEnd = addDaysIso(weekStart, 6);
  const today = todayInTimeZone();
  const rows = db.prepare(`
    SELECT
      users.id AS user_id,
      leaderboard_profiles.display_name,
      leaderboard_profiles.handle,
      leaderboard_profiles.pacts_opted_in
    FROM leaderboard_profiles
    JOIN users ON users.id = leaderboard_profiles.user_id
    JOIN tracker_state ON tracker_state.user_id = users.id
    WHERE leaderboard_profiles.leaderboard_opted_in = 1
      AND users.is_allowed = 1
  `).all();

  const leaderboardRows = rows.map((row) => {
    const state = getHostedState(row.user_id);
    ensureLeaderboardBaseline(row.user_id, state, weekStart, today);
    const baseline = getLeaderboardBaseline(row.user_id, weekStart);
    const stats = buildLeaderboardStats(state, baseline?.due_count_start || 0, weekStart, weekEnd, today);
    return {
      userId: row.user_id === currentUserId ? "me" : crypto.createHash("sha256").update(String(row.user_id)).digest("hex").slice(0, 12),
      displayName: row.display_name,
      handle: FEATURES.friendPulse && row.pacts_opted_in ? row.handle || "" : "",
      isCurrentUser: row.user_id === currentUserId,
      weekly: stats.weekly,
      readiness: stats.readiness,
      lifetime: stats.lifetime,
    };
  });

  return {
    weekStart,
    weekEnd,
    today,
    dataProvenance: "self-reported",
    rows: leaderboardRows,
  };
}

async function getQaLeaderboard() {
  const weekStart = currentWeekStart();
  const weekEnd = addDaysIso(weekStart, 6);
  const today = todayInTimeZone();
  const state = await getLocalState();
  const currentDueCount = countDueReviews(state.problems || [], today);
  const currentStats = buildLeaderboardStats(state, currentDueCount + 4, weekStart, weekEnd, today);
  const rows = [
    {
      userId: "qa-alex",
      displayName: "Alex QA",
      handle: FEATURES.friendPulse ? "alex" : "",
      isCurrentUser: false,
      weekly: {
        practiceDays: 5,
        repsCompleted: 24,
        skillBreadth: 6,
        independentReps: 15,
        reviewsCompleted: 18,
        newAttempts: 6,
        backlogReduced: 12,
        cleanRecallRate: 78,
        currentStreak: 4,
      },
      readiness: {
        checkedSkills: 11,
        independentSkills: 8,
        transferSkills: 4,
        blind75CurrentEvidence: 31,
        neetcode150CurrentEvidence: 46,
      },
      lifetime: {
        uniqueGradedProblems: 84,
        independentProblems: 52,
        totalRealReps: 128,
        blind75Graded: 58,
        neetcode150Graded: 84,
        neetcode250Graded: 78,
        otherGraded: 6,
        blind75Evidence: 31,
        neetcode150Evidence: 46,
        neetcode250Evidence: 78,
        otherEvidence: 6,
        durablePlus: 44,
        mastered: 19,
        totalGradedAttempts: 128,
        totalReviewCompletions: 91,
      },
    },
    {
      userId: "qa-maya",
      displayName: "Maya QA",
      handle: FEATURES.friendPulse ? "maya" : "",
      isCurrentUser: false,
      weekly: {
        practiceDays: 3,
        repsCompleted: 20,
        skillBreadth: 9,
        independentReps: 9,
        reviewsCompleted: 11,
        newAttempts: 9,
        backlogReduced: 3,
        cleanRecallRate: 65,
        currentStreak: 2,
      },
      readiness: {
        checkedSkills: 13,
        independentSkills: 7,
        transferSkills: 3,
        blind75CurrentEvidence: 24,
        neetcode150CurrentEvidence: 35,
      },
      lifetime: {
        uniqueGradedProblems: 71,
        independentProblems: 39,
        totalRealReps: 96,
        blind75Graded: 49,
        neetcode150Graded: 71,
        neetcode250Graded: 67,
        otherGraded: 4,
        blind75Evidence: 24,
        neetcode150Evidence: 35,
        neetcode250Evidence: 67,
        otherEvidence: 4,
        durablePlus: 31,
        mastered: 11,
        totalGradedAttempts: 96,
        totalReviewCompletions: 58,
      },
    },
    {
      userId: "qa-sam",
      displayName: "Sam QA",
      handle: FEATURES.friendPulse ? "sam" : "",
      isCurrentUser: false,
      weekly: {
        practiceDays: 6,
        repsCompleted: 9,
        skillBreadth: 5,
        independentReps: 7,
        reviewsCompleted: 7,
        newAttempts: 2,
        backlogReduced: 1,
        cleanRecallRate: 92,
        currentStreak: 6,
      },
      readiness: {
        checkedSkills: 7,
        independentSkills: 6,
        transferSkills: 2,
        blind75CurrentEvidence: 18,
        neetcode150CurrentEvidence: 22,
      },
      lifetime: {
        uniqueGradedProblems: 42,
        independentProblems: 28,
        totalRealReps: 53,
        blind75Graded: 32,
        neetcode150Graded: 42,
        neetcode250Graded: 39,
        otherGraded: 3,
        blind75Evidence: 18,
        neetcode150Evidence: 22,
        neetcode250Evidence: 39,
        otherEvidence: 3,
        durablePlus: 17,
        mastered: 6,
        totalGradedAttempts: 53,
        totalReviewCompletions: 35,
      },
    },
  ];

  if (qaLeaderboardProfile.optedIn) {
    rows.unshift({
      userId: "qa-current",
      displayName: qaLeaderboardProfile.displayName || "QA You",
      handle: FEATURES.friendPulse ? qaLeaderboardProfile.handle || "qayou" : "",
      isCurrentUser: true,
      weekly: currentStats.weekly,
      readiness: currentStats.readiness,
      lifetime: currentStats.lifetime,
    });
  }

  return { weekStart, weekEnd, today, dataProvenance: "self-reported", rows };
}

async function getQaFriendPulse() {
  const state = await getLocalState();
  const today = todayInTimeZone();
  return {
    profile: qaLeaderboardProfile,
    currentUser: {
      displayName: qaLeaderboardProfile.displayName || "QA You",
      handle: qaLeaderboardProfile.handle || "qayou",
      completedToday: getActivitySessions(state).some((session) => isProperGrade(session.grade) && normalizeDate(session.date) === today),
      pactsOptedIn: Boolean(qaLeaderboardProfile.pactsOptedIn),
    },
    incoming: qaLeaderboardProfile.pactsOptedIn ? qaFriendPulse.incoming.filter((request) => request.status === "pending") : [],
    outgoing: qaLeaderboardProfile.pactsOptedIn ? qaFriendPulse.outgoing.filter((request) => request.status === "pending") : [],
    pacts: qaLeaderboardProfile.pactsOptedIn ? qaFriendPulse.pacts.filter((pact) => pact.status !== "removed") : [],
    incomingCount: qaLeaderboardProfile.pactsOptedIn
      ? qaFriendPulse.incoming.filter((request) => request.status === "pending").length
      : 0,
  };
}

function getQaFriendSearchResults(handle) {
  const users = [
    { userId: "qa-alex", displayName: "Alex QA", handle: "alex" },
    { userId: "qa-maya", displayName: "Maya QA", handle: "maya" },
    { userId: "qa-riya", displayName: "Riya QA", handle: "riya" },
    { userId: "qa-sam", displayName: "Sam QA", handle: "sam" },
  ];
  return users
    .filter((user) => user.handle === handle)
    .map((user) => {
      const pact = qaFriendPulse.pacts.find((item) =>
        item.handle === user.handle && !["removed", "declined"].includes(item.status),
      );
      const outgoing = qaFriendPulse.outgoing.find((request) =>
        request.handle === user.handle && request.status === "pending",
      );
      const incoming = qaFriendPulse.incoming.find((request) =>
        request.handle === user.handle && request.status === "pending",
      );
      const status = pact
        ? pact.paused ? "paused" : "active"
        : incoming
          ? "incoming"
          : outgoing
            ? "pending"
            : "available";
      return { ...user, status };
    });
}

function createQaPactRequest(target) {
  const rawTarget = String(target || "").trim();
  const handleValidation = normalizeSocialHandle(rawTarget);
  if (!handleValidation.ok) return { error: "Enter an exact handle with 3-24 letters." };
  const handle = handleValidation.handle;
  const result = getQaFriendSearchResults(handle)[0];
  if (!result) return { error: "User is unavailable" };
  if (result.status && result.status !== "available") return { ok: true, status: result.status };
  const request = {
    id: `qa-request-${qaFriendPulse.nextRequestId++}`,
    displayName: result.displayName,
    handle: result.handle,
    status: "pending",
  };
  qaFriendPulse.outgoing.push(request);
  return request;
}

function updateQaPactRequest(id, status) {
  const request = qaFriendPulse.incoming.find((item) => item.id === id && item.status === "pending");
  if (!request) return { error: "Request not found" };
  request.status = status;
  if (status === "active") {
    qaFriendPulse.pacts.push({
      id: `qa-pact-${qaFriendPulse.nextPactId++}`,
      displayName: request.displayName,
      handle: request.handle,
      completedToday: false,
      paused: false,
      status: "active",
    });
  }
  return { ok: true };
}

function retractQaPactRequest(id) {
  const request = qaFriendPulse.outgoing.find((item) => item.id === id && item.status === "pending");
  if (!request) return { error: "Request not found" };
  request.status = "removed";
  return { ok: true, status: "removed" };
}

function removeQaPact(id) {
  const pact = qaFriendPulse.pacts.find((item) => item.id === id);
  if (!pact) return { error: "Pact not found" };
  pact.status = "removed";
  return { ok: true };
}

function sendQaPactResult(response, result, successStatus = 200) {
  if (result?.error) {
    response.status(404).json(result);
    return;
  }
  response.status(successStatus).json(result);
}

function getFriendPulse(currentUserId) {
  const profile = getSocialProfile(currentUserId);
  const currentUserCompleted = userCompletedToday(currentUserId, profile.timezone);

  if (!profile.pactsOptedIn) {
    return {
      profile,
      currentUser: {
        displayName: profile.displayName,
        handle: profile.handle,
        completedToday: currentUserCompleted,
        pactsOptedIn: false,
      },
      incoming: [],
      outgoing: [],
      pacts: [],
      incomingCount: 0,
    };
  }

  const incoming = db.prepare(`
    SELECT friend_pacts.id, leaderboard_profiles.display_name, leaderboard_profiles.handle
    FROM friend_pacts
    JOIN users ON users.id = friend_pacts.requester_id
    JOIN leaderboard_profiles ON leaderboard_profiles.user_id = users.id
    WHERE friend_pacts.receiver_id = ?
      AND friend_pacts.status = 'pending'
      AND users.is_allowed = 1
      AND leaderboard_profiles.pacts_opted_in = 1
  `).all(currentUserId).map((row) => ({
    id: String(row.id),
    displayName: row.display_name,
    handle: row.handle,
    status: "pending",
  }));

  const outgoing = db.prepare(`
    SELECT friend_pacts.id, leaderboard_profiles.display_name, leaderboard_profiles.handle
    FROM friend_pacts
    JOIN users ON users.id = friend_pacts.receiver_id
    JOIN leaderboard_profiles ON leaderboard_profiles.user_id = users.id
    WHERE friend_pacts.requester_id = ?
      AND friend_pacts.status = 'pending'
      AND users.is_allowed = 1
      AND leaderboard_profiles.pacts_opted_in = 1
  `).all(currentUserId).map((row) => ({
    id: String(row.id),
    displayName: row.display_name,
    handle: row.handle,
    status: "pending",
  }));

  const pactRows = db.prepare(`
    SELECT
      friend_pacts.id,
      other_users.id AS friend_id,
      other_profiles.display_name,
      other_profiles.handle,
      other_profiles.pacts_opted_in,
      other_profiles.timezone
    FROM friend_pacts
    JOIN users AS other_users ON other_users.id = CASE
      WHEN friend_pacts.requester_id = ? THEN friend_pacts.receiver_id
      ELSE friend_pacts.requester_id
    END
    JOIN leaderboard_profiles AS other_profiles ON other_profiles.user_id = other_users.id
    WHERE (friend_pacts.requester_id = ? OR friend_pacts.receiver_id = ?)
      AND friend_pacts.status = 'active'
      AND other_users.is_allowed = 1
  `).all(currentUserId, currentUserId, currentUserId);

  const pacts = pactRows.map((row) => {
    const paused = !Boolean(row.pacts_opted_in);
    return {
      id: String(row.id),
      userId: publicSocialUserId(row.friend_id),
      displayName: row.display_name,
      handle: row.handle,
      completedToday: paused ? false : userCompletedToday(row.friend_id, row.timezone),
      paused,
      status: paused ? "paused" : "active",
    };
  });

  return {
    profile,
    currentUser: {
      displayName: profile.displayName,
      handle: profile.handle,
      completedToday: currentUserCompleted,
      pactsOptedIn: true,
    },
    incoming,
    outgoing,
    pacts,
    incomingCount: incoming.length,
  };
}

function searchFriendByHandle(currentUserId, handle) {
  const row = db.prepare(`
    SELECT users.id, leaderboard_profiles.display_name, leaderboard_profiles.handle
    FROM leaderboard_profiles
    JOIN users ON users.id = leaderboard_profiles.user_id
    WHERE leaderboard_profiles.handle = ?
      AND leaderboard_profiles.pacts_opted_in = 1
      AND users.is_allowed = 1
      AND users.id <> ?
    LIMIT 1
  `).get(handle, currentUserId);

  if (!row) return [];
  return [{
    userId: publicSocialUserId(row.id),
    displayName: row.display_name,
    handle: row.handle,
    status: friendRelationStatus(currentUserId, row.id),
  }];
}

function createFriendPactRequest(currentUserId, rawHandle) {
  const profile = getSocialProfile(currentUserId);
  if (!profile.pactsOptedIn || !profile.handle) {
    return { status: 400, body: { error: "Enable daily pacts and choose a handle first" } };
  }

  const handleValidation = normalizeSocialHandle(rawHandle || "");
  if (!handleValidation.ok) {
    return { status: 400, body: { error: "Enter an exact handle with 3-24 letters." } };
  }

  const targetUserId = getUserIdBySocialHandle(handleValidation.handle);
  if (!targetUserId || targetUserId === currentUserId) {
    return { status: 404, body: { error: "User is unavailable" } };
  }

  const target = getSocialProfile(targetUserId);
  const targetUser = getUserById(targetUserId);
  if (!targetUser?.is_allowed || !target.pactsOptedIn) {
    return { status: 404, body: { error: "User is unavailable" } };
  }

  const nowDate = new Date();
  const now = nowDate.toISOString();
  db.exec("BEGIN IMMEDIATE");
  try {
    const currentProfile = getSocialProfile(currentUserId);
    const targetProfile = getSocialProfile(targetUserId);
    const targetUser = getUserById(targetUserId);
    if (!currentProfile.pactsOptedIn || !currentProfile.handle || !targetUser?.is_allowed ||
        !targetProfile.pactsOptedIn || targetProfile.handle !== handleValidation.handle) {
      db.exec("ROLLBACK");
      return { status: 404, body: { error: "User is unavailable" } };
    }

    const existing = getPactBetweenUsers(currentUserId, targetUserId);
    if (existing && ["pending", "active"].includes(existing.status)) {
      db.exec("ROLLBACK");
      return { status: 409, body: { error: "A pact already exists", status: existing.status } };
    }
    if (existing && ["declined", "removed"].includes(existing.status)) {
      const updatedAt = Date.parse(existing.updated_at);
      if (Number.isFinite(updatedAt) && nowDate.getTime() - updatedAt < FRIEND_PACT_RETRY_COOLDOWN_MS) {
        const retryAt = new Date(updatedAt + FRIEND_PACT_RETRY_COOLDOWN_MS).toISOString();
        db.exec("ROLLBACK");
        return { status: 429, body: { error: "Wait before sending another request", retryAt } };
      }
    }

    if (existing) {
      db.prepare(`
        UPDATE friend_pacts
        SET requester_id = ?, receiver_id = ?, status = 'pending', updated_at = ?
        WHERE id = ?
      `).run(currentUserId, targetUserId, now, existing.id);
      db.exec("COMMIT");
      return { status: 201, body: { ok: true, id: String(existing.id), status: "pending" } };
    }

    const result = db.prepare(`
      INSERT INTO friend_pacts (requester_id, receiver_id, status, created_at, updated_at)
      VALUES (?, ?, 'pending', ?, ?)
    `).run(currentUserId, targetUserId, now, now);
    db.exec("COMMIT");
    return { status: 201, body: { ok: true, id: String(result.lastInsertRowid), status: "pending" } };
  } catch (error) {
    try { db.exec("ROLLBACK"); } catch {}
    throw error;
  }
}

function updateFriendPactRequest(currentUserId, id, status) {
  const row = db.prepare("SELECT * FROM friend_pacts WHERE id = ? AND receiver_id = ? AND status = 'pending'").get(id, currentUserId);
  if (!row) return { status: 404, body: { error: "Request not found" } };
  if (status === "active" && !getSocialProfile(currentUserId).pactsOptedIn) {
    return { status: 400, body: { error: "Enable daily pacts before accepting" } };
  }
  if (status === "active") {
    const requester = getUserById(row.requester_id);
    const requesterProfile = getSocialProfile(row.requester_id);
    if (!requester?.is_allowed || !requesterProfile.pactsOptedIn || !requesterProfile.handle) {
      db.prepare(`
        UPDATE friend_pacts SET status = 'removed', updated_at = ?
        WHERE id = ? AND receiver_id = ? AND status = 'pending'
      `).run(new Date().toISOString(), id, currentUserId);
      return { status: 410, body: { error: "This request is no longer available" } };
    }
  }
  const updated = db.prepare(`
    UPDATE friend_pacts SET status = ?, updated_at = ?
    WHERE id = ? AND receiver_id = ? AND status = 'pending'
  `).run(status, new Date().toISOString(), id, currentUserId);
  if (updated.changes !== 1) return { status: 409, body: { error: "Request has already changed" } };
  return { status: 200, body: { ok: true, status } };
}

function retractFriendPactRequest(currentUserId, id) {
  const row = db.prepare("SELECT * FROM friend_pacts WHERE id = ? AND requester_id = ? AND status = 'pending'").get(id, currentUserId);
  if (!row) return { status: 404, body: { error: "Request not found" } };
  const updated = db.prepare(`
    UPDATE friend_pacts SET status = 'removed', updated_at = ?
    WHERE id = ? AND requester_id = ? AND status = 'pending'
  `).run(new Date().toISOString(), id, currentUserId);
  if (updated.changes !== 1) return { status: 409, body: { error: "Request has already changed" } };
  return { status: 200, body: { ok: true, status: "removed" } };
}

function removeFriendPact(currentUserId, id) {
  const row = db.prepare(`
    SELECT * FROM friend_pacts
    WHERE id = ?
      AND status = 'active'
      AND (requester_id = ? OR receiver_id = ?)
  `).get(id, currentUserId, currentUserId);
  if (!row) return { status: 404, body: { error: "Pact not found" } };
  const updated = db.prepare(`
    UPDATE friend_pacts SET status = 'removed', updated_at = ?
    WHERE id = ? AND status = 'active' AND (requester_id = ? OR receiver_id = ?)
  `).run(new Date().toISOString(), id, currentUserId, currentUserId);
  if (updated.changes !== 1) return { status: 409, body: { error: "Pact has already changed" } };
  return { status: 200, body: { ok: true } };
}

function getPactBetweenUsers(userA, userB) {
  return db.prepare(`
    SELECT *
    FROM friend_pacts
    WHERE (requester_id = ? AND receiver_id = ?)
       OR (requester_id = ? AND receiver_id = ?)
    ORDER BY updated_at DESC, id DESC
    LIMIT 1
  `).get(userA, userB, userB, userA);
}

function friendRelationStatus(currentUserId, targetUserId) {
  const row = getPactBetweenUsers(currentUserId, targetUserId);
  if (!row || ["declined", "removed"].includes(row.status)) return "available";
  if (row.status === "active") return "active";
  if (row.status === "pending" && row.requester_id === currentUserId) return "pending";
  if (row.status === "pending" && row.receiver_id === currentUserId) return "incoming";
  return row.status;
}

function publicSocialUserId(userId) {
  return crypto.createHash("sha256").update(String(userId)).digest("hex").slice(0, 12);
}

function userCompletedToday(userId, timezone) {
  const localDate = todayInTimeZone(normalizeNotificationTimezone(timezone));
  return minimumPracticeComplete(userId, localDate);
}

function ensureLeaderboardBaseline(userId, state = null, weekStart = currentWeekStart(), today = todayInTimeZone()) {
  if (!IS_HOSTED) return;
  const existing = getLeaderboardBaseline(userId, weekStart);
  if (existing) return;

  const effectiveState = state || getHostedState(userId);
  const dueCount = countDueReviews(effectiveState.problems || [], today);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO leaderboard_weekly_baselines (user_id, week_start, due_count_start, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, weekStart, dueCount, now, now);
}

function getLeaderboardBaseline(userId, weekStart) {
  return db.prepare("SELECT due_count_start FROM leaderboard_weekly_baselines WHERE user_id = ? AND week_start = ?").get(userId, weekStart);
}

function safeParseState(stateJson) {
  try {
    return sanitizeState(JSON.parse(stateJson));
  } catch {
    return { ...EMPTY_STATE };
  }
}

function buildLeaderboardStats(state, baselineDueCount, weekStart, weekEnd, today) {
  const problems = Array.isArray(state.problems) ? state.problems : [];
  const sessions = getActivitySessions(state);
  const sessionsWithAttemptTypes = sessions.map((session) => ({
    ...session,
    effectiveAttemptType: session.attemptType || (session.scheduledReview ? "review" : inferSessionAttemptType(session, problems)),
    effectiveTopic:
      session.topic ||
      problems.find((problem) => problem.id === session.problemId)?.topic ||
      "General",
  }));
  const weekSessions = sessionsWithAttemptTypes.filter((session) => isSessionInWeek(session, weekStart, weekEnd < today ? weekEnd : today));
  const gradedWeekSessions = weekSessions.filter((session) => isProperGrade(session.grade));
  const practiceDays = new Set(gradedWeekSessions.map((session) => normalizeDate(session.date)).filter(Boolean)).size;
  const cleanCount = gradedWeekSessions.filter((session) => session.grade === "green").length;
  const totalGraded = gradedWeekSessions.length;
  const currentDueCount = countDueReviews(problems, today);
  const lifetimeAttempts = sessionsWithAttemptTypes.filter((session) => isProperGrade(session.grade));
  const uniqueGradedProblemIds = new Set(lifetimeAttempts.map((attempt) => attempt.problemId).filter(Boolean));
  const independentProblemIds = new Set(
    lifetimeAttempts.filter(isIndependentLeaderboardRep).map((attempt) => attempt.problemId).filter(Boolean),
  );
  const currentEvidenceProblemIds = new Set(
    lifetimeAttempts
      .filter((attempt) => {
        const attemptDate = normalizeDate(attempt.date);
        if (!attemptDate) return false;
        const ageDays = dateDiffDays(attemptDate, today);
        return ageDays >= 0 && ageDays <= PracticeV2Engine.EVIDENCE_WINDOW_DAYS;
      })
      .map((attempt) => attempt.problemId)
      .filter(Boolean),
  );
  const hasMembership = (problem, membership) => STUDY_CATALOG.membershipsFor(problem).includes(membership);
  const blind75CurrentEvidence = problems.filter(
    (problem) => currentEvidenceProblemIds.has(problem.id) && hasMembership(problem, "blind75"),
  ).length;
  const neetcode150CurrentEvidence = problems.filter(
    (problem) => currentEvidenceProblemIds.has(problem.id) && hasMembership(problem, "neetcode150"),
  ).length;
  const blind75Graded = problems.filter(
    (problem) => uniqueGradedProblemIds.has(problem.id) && hasMembership(problem, "blind75"),
  ).length;
  const neetcode150Graded = problems.filter(
    (problem) => uniqueGradedProblemIds.has(problem.id) && hasMembership(problem, "neetcode150"),
  ).length;
  const neetcode250Graded = problems.filter(
    (problem) => uniqueGradedProblemIds.has(problem.id) && hasMembership(problem, "neetcode250"),
  ).length;
  const otherGraded = problems.filter(
    (problem) => uniqueGradedProblemIds.has(problem.id) && STUDY_CATALOG.membershipsFor(problem).length === 0,
  ).length;
  const streakAnchor = latestActivityDate(gradedWeekSessions, today);
  const evidence = PracticeV2Engine.deriveEvidence(state, { today });
  const skillBreadth = new Set(
    gradedWeekSessions.map((session) => PracticeV2Engine.skillIdFor(session.effectiveTopic)),
  ).size;
  const independentReps = gradedWeekSessions.filter(isIndependentLeaderboardRep).length;

  return {
    weekly: {
      practiceDays,
      repsCompleted: totalGraded,
      skillBreadth,
      independentReps,
      reviewsCompleted: gradedWeekSessions.filter((session) => session.effectiveAttemptType === "review").length,
      newAttempts: gradedWeekSessions.filter((session) => session.effectiveAttemptType === "new").length,
      backlogReduced: Math.max(0, Number(baselineDueCount || 0) - currentDueCount),
      cleanRecallRate: totalGraded ? Math.round((cleanCount / totalGraded) * 100) : 0,
      currentStreak: currentPracticeStreak(sessionsWithAttemptTypes, streakAnchor),
    },
    readiness: {
      checkedSkills: evidence.checkedSkillIds.length,
      independentSkills: evidence.independentSkillIds.length,
      transferSkills: evidence.transferSupportedSkillIds.length,
      blind75CurrentEvidence,
      neetcode150CurrentEvidence,
    },
    lifetime: {
      uniqueGradedProblems: uniqueGradedProblemIds.size,
      independentProblems: independentProblemIds.size,
      totalRealReps: lifetimeAttempts.length,
      blind75Graded,
      neetcode150Graded,
      neetcode250Graded,
      otherGraded,
      // Keep the original keys during rollout for clients that still read them.
      blind75Evidence: blind75CurrentEvidence,
      neetcode150Evidence: neetcode150CurrentEvidence,
      neetcode250Evidence: neetcode250Graded,
      otherEvidence: otherGraded,
      durablePlus: problems.filter((problem) => isAttempted(problem) && clampStage(problem.stage) >= 4).length,
      mastered: problems.filter((problem) => isMastered(problem, today)).length,
      totalGradedAttempts: lifetimeAttempts.length,
      totalReviewCompletions: lifetimeAttempts.filter((attempt) => attempt.effectiveAttemptType === "review").length,
    },
  };
}

function isIndependentLeaderboardRep(session) {
  return isIndependentAttempt(session);
}

function latestActivityDate(sessions, fallbackDate) {
  return (sessions || [])
    .map((session) => normalizeDate(session.date))
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a))[0] || fallbackDate;
}

function inferSessionAttemptType(session, problems) {
  const problem = (problems || []).find((item) => item.id === session.problemId);
  if (!problem) return "";

  const sessionDate = normalizeDate(session.date);
  if (!sessionDate) return "";

  const history = Array.isArray(problem.reviewHistory) ? problem.reviewHistory : [];
  const hasEarlierHistory = history.some((entry) => {
    const entryDate = normalizeDate(entry.date);
    return entryDate && entryDate < sessionDate;
  });
  if (hasEarlierHistory) return "review";

  const firstAttemptDate = normalizeDate(problem.firstAttemptAt);
  if (firstAttemptDate && firstAttemptDate < sessionDate) return "review";

  const sameDayProperEntries = history.filter((entry) => normalizeDate(entry.date) === sessionDate && isProperGrade(entry.grade));
  const matchingEntry = sameDayProperEntries.find((entry) => entry.grade === session.grade);
  if (matchingEntry?.scheduledReview) return "review";

  return "new";
}

function isSessionInWeek(session, weekStart, weekEnd) {
  const date = normalizeDate(session.date);
  return date && date >= weekStart && date <= weekEnd;
}

function currentPracticeStreak(sessions, today) {
  const dates = new Set(
    (sessions || [])
      .filter((session) => isProperGrade(session.grade))
      .map((session) => normalizeDate(session.date))
      .filter(Boolean),
  );
  let cursor = today;
  let streak = 0;

  if (!dates.has(cursor)) cursor = addDaysIso(cursor, -1);

  while (dates.has(cursor)) {
    streak += 1;
    cursor = addDaysIso(cursor, -1);
  }

  return streak;
}

function getNotificationSettings(userId, endpoint) {
  const row = endpoint ? db.prepare(`
    SELECT reminder_time, timezone, enabled
    FROM push_subscriptions
    WHERE user_id = ? AND endpoint = ?
  `).get(userId, endpoint) : null;

  const count = db.prepare("SELECT COUNT(*) AS count FROM push_subscriptions WHERE user_id = ?").get(userId)?.count || 0;
  return {
    enabled: Boolean(row?.enabled),
    reminderTime: row?.reminder_time || "20:30",
    timezone: row?.timezone || "America/New_York",
    subscriptionCount: Number(count || 0),
  };
}

function normalizeNotificationSettings(body = {}) {
  const reminderTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(body.reminderTime || ""))
    ? String(body.reminderTime)
    : "20:30";
  const timezone = normalizeNotificationTimezone(body.timezone);
  return {
    reminderTime,
    timezone,
    enabled: body.enabled !== false,
  };
}

function normalizeNotificationTimezone(value) {
  const timezone = String(value || "America/New_York").trim().slice(0, 80) || "America/New_York";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
    return timezone;
  } catch {
    return "America/New_York";
  }
}

function updatePushSubscriptionSettings(userId, endpoint, settings) {
  const now = new Date().toISOString();
  return db.prepare(`
    UPDATE push_subscriptions
    SET reminder_time = ?, timezone = ?, enabled = ?, updated_at = ?
    WHERE user_id = ? AND endpoint = ?
  `).run(settings.reminderTime, settings.timezone, settings.enabled ? 1 : 0, now, userId, endpoint).changes > 0;
}

function deletePushSubscription(userId, endpoint) {
  db.prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?").run(userId, endpoint);
}

let reminderCheckRunning = false;
const sendWebPush = webPush.sendNotification.bind(webPush);

async function sendDuePracticeReminders() {
  if (!FEATURES.phoneReminders || !IS_HOSTED || !NOTIFICATIONS_CONFIGURED || reminderCheckRunning) return;
  reminderCheckRunning = true;

  try {
    const rows = scheduledReminderSubscriptions(db);
    for (const row of rows) {
      if (!allowedEmails.has(String(row.email).trim().toLowerCase())) continue;
      try {
        const local = localDateTimeParts(new Date(), row.timezone);
        if (row.last_sent_date === local.date || row.last_attempt_date === local.date || local.time < row.reminder_time) continue;
        if (minimumPracticeComplete(row.user_id, local.date)) continue;
        const payload = buildReminderPayload(row.user_id, local.date, false);
        if (!reserveDailySend(db, row, local.date)) continue;
        const result = await deliverPushSubscription(db, row, payload, sendWebPush);
        if (result.sent) {
          db.prepare("UPDATE push_subscriptions SET last_sent_date = ? WHERE id = ? AND user_id = ?")
            .run(local.date, row.id, row.user_id);
        }
      } catch (error) {
        console.warn("Practice reminder delivery failed", { subscriptionId: row.id, status: Number(error?.statusCode) || null });
      }
    }
  } finally {
    reminderCheckRunning = false;
  }
}

function minimumPracticeComplete(userId, localDate) {
  if (db) {
    return DbStore.hasGradedAttemptOnDate(db, userId, localDate);
  }
  const state = getHostedState(userId);
  return getActivitySessions(state).some((session) => isProperGrade(session.grade) && normalizeDate(session.date) === localDate);
}

async function sendPracticeTestNotification(row) {
  const body = buildReminderPayload(row.user_id, todayInTimeZone(row.timezone), true);
  try {
    const result = await deliverPushSubscription(db, row, body, sendWebPush);
    return { sent: Number(result.sent), failed: 0, stale: Number(result.stale) };
  } catch (error) {
    console.warn("Test reminder delivery failed", { subscriptionId: row.id, status: Number(error?.statusCode) || null });
    return { sent: 0, failed: 1, stale: 0 };
  }
}

function buildReminderPayload(userId, localDate, isTest = false) {
  const state = getHostedState(userId);
  const problems = Array.isArray(state.problems) ? state.problems : [];
  const sessions = getActivitySessions(state).filter((session) => isProperGrade(session.grade));
  const lastPracticeDate = latestActivityDate(sessions, localDate);
  const daysSincePractice = dateDiffDays(lastPracticeDate, localDate);
  const dueCount = countDueReviews(problems, localDate);
  const overdueCount = problems.filter((problem) => problem.nextReview && normalizeDate(problem.nextReview) < localDate).length;
  const pick = pickReminderCopy({ userId, localDate, daysSincePractice, dueCount, overdueCount, isTest });

  return {
    title: pick.title,
    body: pick.body,
    tag: isTest ? "minimum-practice-test" : "minimum-practice-reminder",
    url: "/index.html",
  };
}

function pickReminderCopy({ userId, localDate, daysSincePractice, dueCount, overdueCount, isTest }) {
  if (isTest) {
    return pickFromList([
      { title: "DSA Tracker", body: "Quick ping: your next rep is ready whenever you are." },
      { title: "DSA Tracker", body: "Small nudge, big payoff. One honest attempt keeps the loop alive." },
      { title: "DSA Tracker", body: "Your tracker is ready for one more clean win." },
    ], userId, localDate, dueCount + overdueCount);
  }

  if (daysSincePractice >= 14) {
    return pickFromList([
      { title: "DSA Tracker", body: "Welcome back. One problem is enough to restart momentum." },
      { title: "DSA Tracker", body: "No guilt, no catch-up marathon. Just one problem to get moving again." },
      { title: "DSA Tracker", body: "Your queue is still here. Take one calm rep and rebuild the rhythm." },
    ], userId, localDate, daysSincePractice + overdueCount);
  }

  if (daysSincePractice >= 3) {
    return pickFromList([
      { title: "DSA Tracker", body: "You’re close. One attempt today keeps the loop warm." },
      { title: "DSA Tracker", body: "One problem now, and future-you gets the payoff." },
      { title: "DSA Tracker", body: "The next rep is waiting. Let’s keep the chain moving." },
    ], userId, localDate, daysSincePractice + dueCount);
  }

  return pickFromList([
    { title: "DSA Tracker", body: "Your next rep is ready." },
    { title: "DSA Tracker", body: "One problem keeps the streak moving." },
    { title: "DSA Tracker", body: "Small dose, big payoff. Let’s keep going." },
    { title: "DSA Tracker", body: "Time for one clean win." },
    { title: "DSA Tracker", body: "All that matters is the next one." },
  ], userId, localDate, dueCount);
}

function pickFromList(items, userId, localDate, salt = 0) {
  if (!Array.isArray(items) || items.length === 0) {
    return { title: "DSA Tracker", body: "All that matters is the next one." };
  }

  const seed = crypto.createHash("sha256").update([userId, localDate, salt, items.length].join("|")).digest();
  const index = seed.readUInt32BE(0) % items.length;
  return items[index];
}

function localDateTimeParts(date, timezone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: normalizeNotificationTimezone(timezone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type) => parts.find((part) => part.type === type)?.value || "";
  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    time: `${value("hour")}:${value("minute")}`,
  };
}

function countDueReviews(problems, today) {
  return (problems || []).filter((problem) => problem.nextReview && normalizeDate(problem.nextReview) <= today).length;
}

function isAttempted(problem) {
  return Number(problem.completionCount || 0) > 0 || Boolean(problem.firstAttemptAt || problem.lastReviewedAt);
}

function isMastered(problem, today) {
  const attempts = countMasteryEligibleAttempts(problem);
  const threshold = masteryAttemptThreshold(problem.difficulty);
  const recent = (problem.reviewHistory || []).filter((entry) => entry.source !== "leetcode-progress").slice(-3);
  const hasRecentRed = recent.some((entry) => entry.grade === "red");
  const firstAttemptAt = problem.firstAttemptAt || problem.reviewHistory?.[0]?.date || "";
  const daysSinceFirstAttempt = firstAttemptAt ? dateDiffDays(normalizeDate(firstAttemptAt), today) : 0;

  return (
    attempts >= threshold &&
    Number(problem.greenStreak || 0) >= 2 &&
    clampStage(problem.stage) >= 4 &&
    !hasRecentRed &&
    daysSinceFirstAttempt >= 14 &&
    Boolean(problem.complexityKnown)
  );
}

function countMasteryEligibleAttempts(problem) {
  const history = Array.isArray(problem.reviewHistory) ? problem.reviewHistory : [];
  if (history.length === 0) return Number(problem.completionCount || 0);

  return history.filter((entry) => {
    if (["red", "yellow", "green"].includes(entry.grade)) return true;
    return entry.grade === "imported" && entry.source !== "leetcode-progress";
  }).length;
}

function masteryAttemptThreshold(difficulty) {
  if (difficulty === "Easy") return 3;
  if (difficulty === "Hard") return 5;
  return 4;
}

function isProperGrade(grade) {
  return ["red", "yellow", "green"].includes(grade);
}

function clampStage(stage) {
  return Math.max(0, Math.min(5, Math.round(Number(stage || 0))));
}

function currentWeekStart() {
  const today = todayInTimeZone();
  const day = dayOfWeek(today);
  const daysSinceMonday = (day + 6) % 7;
  return addDaysIso(today, -daysSinceMonday);
}

function todayInTimeZone(timezone = "America/New_York") {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: normalizeNotificationTimezone(timezone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function dayOfWeek(isoDate) {
  return new Date(`${isoDate}T12:00:00Z`).getUTCDay();
}

function addDaysIso(isoDate, days) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dateDiffDays(fromIsoDate, toIsoDate) {
  if (!fromIsoDate || !toIsoDate) return 0;
  return Math.floor((new Date(`${toIsoDate}T12:00:00Z`) - new Date(`${fromIsoDate}T12:00:00Z`)) / 86400000);
}

function normalizeDate(value) {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function getHostedState(userId) {
  return DbStore.hydrateUserState(db, userId, { catalog: STUDY_CATALOG });
}

function saveHostedState(userId, state) {
  return DbStore.saveUserState(db, userId, state, {
    catalog: STUDY_CATALOG,
    backupRetention: BACKUP_RETENTION,
  });
}

function createHostedBackup(userId, revision, stateJson, reason) {
  db.prepare("INSERT INTO state_backups (user_id, revision, state_json, created_at, reason) VALUES (?, ?, ?, ?, ?)")
    .run(userId, revision, stateJson, new Date().toISOString(), reason);
}

function trimHostedBackups(userId) {
  db.prepare(`
    DELETE FROM state_backups
    WHERE user_id = ?
      AND id NOT IN (
        SELECT id FROM state_backups
        WHERE user_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT ?
      )
  `).run(userId, userId, BACKUP_RETENTION);
}

async function getLocalState() {
  try {
    if (IS_QA) await ensureQaState();
    const raw = await fs.readFile(STATE_FILE, "utf8");
    return normalizeStateResponse(JSON.parse(raw));
  } catch (error) {
    if (error.code === "ENOENT") return createEmptyState();
    throw error;
  }
}

function saveLocalState(state, options = {}) {
  const operation = localStateWriteTail.then(() => writeLocalState(state, options));
  localStateWriteTail = operation.catch(() => {});
  return operation;
}

async function writeLocalState(state, { queueOnly = false }) {
  let previousSerialized = "";
  try {
    if (IS_QA) await ensureQaState();
    previousSerialized = await fs.readFile(STATE_FILE, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const previous = previousSerialized ? JSON.parse(previousSerialized) : createEmptyState();
  const currentRevision = Number(previous.revision || 0);
  if (Number(state.revision || 0) !== currentRevision) {
    return { status: 409, body: { error: "Tracker state changed in another tab or device", currentRevision } };
  }
  if (!queueOnly && Number(state.version || 0) < STATE_VERSION && Number(previous.version) >= STATE_VERSION) {
    return { status: 409, body: { error: "Reload the app to sync this tracker version", currentRevision, requiresReload: true } };
  }
  const savedAt = new Date().toISOString();
  const revision = currentRevision + 1;
  const nextState = queueOnly ? { ...previous, practiceV2Queue: state.practiceV2Queue } : state;
  const queueAlgorithm = queueOnly ? state.practiceV2Queue?.algorithmVersion?.trim() : "";
  const serialized = serializeState({ ...nextState, savedAt, revision }, queueAlgorithm);
  await fs.mkdir(DATA_DIR, { recursive: true });
  if (previousSerialized && (!queueOnly || Number(previous.version) < STATE_VERSION)) {
    await fs.mkdir(BACKUP_DIR, { recursive: true });
    const previousVersion = serializedStateVersion(previousSerialized);
    const reason = previousVersion < STATE_VERSION ? "pre-v5-migration" : "pre-save";
    await fs.writeFile(path.join(BACKUP_DIR, `tracker-state-${reason}-${timestamp()}.json`), previousSerialized);
  }
  const temporary = `${STATE_FILE}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, serialized);
    await fs.rename(temporary, STATE_FILE);
  } finally {
    await fs.rm(temporary, { force: true });
  }
  return { status: 200, body: { ok: true, savedAt, revision } };
}

function serializedStateVersion(serialized) {
  try {
    return Number(JSON.parse(serialized)?.version || 0);
  } catch {
    return 0;
  }
}

async function handleResetQa(response) {
  if (!IS_QA) {
    response.status(403).json({ error: "QA reset is only available in QA mode" });
    return;
  }

  const state = await loadQaFixture();
  const serialized = serializeState({
    ...state,
    savedAt: new Date().toISOString(),
    revision: 0,
  });

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STATE_FILE, serialized);
  response.type("application/json; charset=utf-8").send(serialized);
}

async function ensureQaState() {
  try {
    await fs.access(STATE_FILE);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    const state = await loadQaFixture();
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(STATE_FILE, serializeState(state));
  }
}

async function loadQaFixture() {
  const raw = await fs.readFile(QA_FIXTURE_FILE, "utf8");
  const state = JSON.parse(raw);

  if (!Array.isArray(state.problems) || !Array.isArray(state.sessions)) {
    throw new Error("Invalid QA fixture state");
  }

  return sanitizeState({
    ...state,
    savedAt: state.savedAt || new Date().toISOString(),
    revision: Number(state.revision || 0),
  });
}

function validateTrackerState(state) {
  return ServerInputValidation.validateTrackerState(state, STATE_VERSION);
}

function sanitizeState(state) {
  const normalized = migrateStateToV5(state, { catalog: STUDY_CATALOG });
  if (state.leetcodeImportHistory !== undefined) {
    normalized.leetcodeImportHistory = require("./hosted-import-history").mergeEntries([], state.leetcodeImportHistory);
  }
  return normalized;
}

function normalizeStateResponse(state) {
  return sanitizeState({
    ...state,
    revision: Number(state.revision || 0),
  });
}

function serializeState(state, queueAlgorithm = "") {
  const normalized = sanitizeState(state);
  if (queueAlgorithm) normalized.algorithmVersion = queueAlgorithm;
  return `${JSON.stringify(normalized, null, 2)}\n`;
}

async function serveStatic(request, response) {
  const requestedPath = request.publicFilePath;
  if (!requestedPath || !isPublicAsset(requestedPath)) {
    response.status(404).send("Not found");
    return;
  }

  const filePath = path.resolve(ROOT, `.${requestedPath}`);
  if (path.dirname(filePath) !== ROOT && !filePath.startsWith(`${ROOT}${path.sep}`)) {
    response.status(403).send("Forbidden");
    return;
  }

  try {
    const contents = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    if ([".html", ".js", ".css", ".webmanifest"].includes(ext)) {
      response.setHeader("Cache-Control", "no-cache");
    }
    response.type(MIME_TYPES[ext] || "application/octet-stream").send(contents);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") {
      response.status(404).send("Not found");
      return;
    }
    throw error;
  }
}

function isAppRoute(pathname) {
  return APP_ROUTES.has(pathname);
}

function isPublicAsset(pathname) {
  return PUBLIC_FILES.has(pathname);
}

function decodedRequestPath(request) {
  try {
    return decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    return "";
  }
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}
