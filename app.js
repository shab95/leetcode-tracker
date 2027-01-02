const STORAGE_KEY = "leetcode-tracker.problems.v3";
const LEGACY_STORAGE_KEYS = ["leetcode-tracker.problems.v2", "leetcode-tracker.problems.v1"];
const IMPORT_META_KEY = "leetcode-tracker.import.v1";
const SESSION_KEY = "leetcode-tracker.sessions.v1";
const PRACTICE_TELEMETRY_KEY = "leetcode-tracker.practice-telemetry.v1";
const RECOVERY_LANE_KEY = "leetcode-tracker.recovery.v1";
const COLD_WORKFLOW_SESSION_KEY = "leetcode-tracker.cold-workflow.v1";
const NOTIFICATION_BANNER_KEY = "leetcode-tracker.notification-banner-seen.v1";
const Themes = globalThis.SolveThemes;
const LEADERBOARD_TAB_KEY = "leetcode-tracker.show-leaderboard-tab.v1";
const LEETCODE_IMPORT_SIGN_IN_KEY = "leetcode-tracker.resume-leetcode-import.v1";
const SEEN_RELEASE_NOTES_KEY = "leetcode-tracker.seen-release.v1";
const SEEN_IMPORT_TOUR_KEY = "leetcode-tracker.seen-import-tour.v1";
const DISMISSED_SETUP_KEY = "leetcode-tracker.dismissed-setup.v1";
const MEMORY_DETAIL_PROBLEMS = 5;
const ACCOUNT_DELETED_NOTICE_KEY = "leetcode-tracker.account-deleted-notice.v1";
const PERSONAL_SHELL = document.documentElement.hasAttribute("data-tracker-personal-shell");
const LOCAL_START_HELP = "Run node local-tracker.js from the tracker folder, then try again.";
const STATE_V5 = window.TrackerStateV5 || window.TrackerStateV4;
const STATE_V4 = STATE_V5;
const APPROACH_LADDERS = window.ApproachLadders || null;
const PRACTICE_V2_ENGINE = window.PracticeV2Engine;
const PRACTICE_V2_WORKFLOW = window.PracticeV2Workflow;
const MILESTONE_CELEBRATIONS = window.MilestoneCelebrations;
const PRACTICE_V2_EVIDENCE_WINDOW_DAYS = PRACTICE_V2_ENGINE?.EVIDENCE_WINDOW_DAYS || 30;
const PRACTICE_FEEDBACK_FORM_VERSION = 3;
const EXPORT_VERSION = STATE_V5?.STATE_VERSION || 5;
const API_STATE_URL = "/api/state";
const API_PRACTICE_QUEUE_URL = "/api/practice-queue";
const API_ENV_URL = "/api/env";
const API_ACCOUNT_DELETE_URL = "/api/account/delete";
const API_LOCAL_TRACKER_DOWNLOAD_URL = "/api/local-tracker.zip";
const API_RESET_QA_URL = "/api/reset-qa";
const API_LEADERBOARD_URL = "/api/leaderboard";
const API_LEADERBOARD_PROFILE_URL = "/api/leaderboard/profile";
const API_SOCIAL_PROFILE_URL = "/api/social/profile";
const API_FRIEND_PULSE_URL = "/api/friend-pulse";
const API_FRIEND_PULSE_SEARCH_URL = "/api/friend-pulse/search";
const API_NOTIFICATIONS_CONFIG_URL = "/api/notifications/config";
const API_NOTIFICATIONS_SUBSCRIBE_URL = "/api/notifications/subscribe";
const API_NOTIFICATIONS_SETTINGS_URL = "/api/notifications/settings";
const API_NOTIFICATIONS_UNSUBSCRIBE_URL = "/api/notifications/unsubscribe";
const API_NOTIFICATIONS_TEST_URL = "/api/notifications/test";
const DEFAULT_FEATURES = {
  friendPulse: false,
  leetcodeImport: false,
  phoneReminders: false,
  practiceV2: true,
  practiceV2Shadow: false,
  recommendationV2: true,
  recommendationV22: true,
  recommendationV22Shadow: false,
  recommendationV3: true,
  recommendationV4: false,
  reviewedOutsidePicks: false,
  followUpRules: false,
  memoryChecks: false,
  solveEditor: false,
  interviewer: false,
  practiceFocus: true,
  listProgress: true,
  recoveryLane: false,
};

const BLIND_75 = window.BLIND_75 || [];
const NEETCODE_150 = window.NEETCODE_150 || [];
const NEETCODE_250 = window.NEETCODE_250 || [];
const LEETCODE_CATALOG = window.LEETCODE_CATALOG || [];
const BUILT_IN_CATALOG = window.CatalogMemberships?.buildCatalog({
  blind75: BLIND_75,
  neetcode150: NEETCODE_150,
  neetcode250: NEETCODE_250,
  leetcode: LEETCODE_CATALOG,
}) || { catalog: [] };
// Long lists (All LeetCode) show this many rows at first; "Show more" adds another page.
// Lists up to LIBRARY_FULL_LIST_MAX rows (every study list) still show in full.
const LIBRARY_PAGE_SIZE = 100;
const LIBRARY_FULL_LIST_MAX = 300;
let libraryRowLimit = LIBRARY_PAGE_SIZE;
const STUDY_LISTS = {
  blind75: { label: "Blind 75", membership: "blind75", problems: BLIND_75 },
  neetcode150: { label: "NeetCode 150", membership: "neetcode150", problems: NEETCODE_150 },
  neetcode250: { label: "NeetCode 250", membership: "neetcode250", problems: NEETCODE_250 },
};
const GRADED_ATTEMPT_GRADES = ["red", "yellow", "green"];
const VELOCITY_WEEKS = 12;
const VELOCITY_PACE_DAYS = 28;
// Fewer recent firsts than this say too little to put a date on.
const VELOCITY_MIN_FIRSTS = 3;
const VELOCITY_MAX_DAYS = 730;
const MEMORY_ACTIVITY_OUTCOMES = ["Independent", "With help or friction", "Needs repair"];
const DIFFICULTIES = ["Easy", "Medium", "Hard"];
const STATUSES = ["todo", "solving", "solved", "review"];
const STAGES = [
  { label: "Learning", intervalDays: 1 },
  { label: "First Recall", intervalDays: 3 },
  { label: "Pattern", intervalDays: 7 },
  { label: "Transfer", intervalDays: 14 },
  { label: "Durable", intervalDays: 30 },
  { label: "Maintenance", intervalDays: 60 },
];
const MASTERY_ATTEMPT_THRESHOLDS = {
  Easy: 3,
  Medium: 4,
  Hard: 5,
};
const NEW_ATTEMPT_TIMEBOX_MINUTES = {
  Easy: 20,
  Medium: 30,
  Hard: 45,
};
const WEEKLY_PRACTICE_TARGET = 4;
const RECOVERY_LANE_LIMIT = 3;
const RECOVERY_GRADUATION_STAGE = 3;
const LEARNING_SIGNAL_LABELS = {
  "wrong-pattern": "Wrong pattern",
  "missed-invariant": "Missed invariant",
  "edge-case": "Edge case",
  "implementation-bug": "Syntax / implementation bug",
  "needed-hint": "Needed hint",
  "too-slow": "Too slow",
};
const LEARNING_SIGNAL_KEYS = Object.keys(LEARNING_SIGNAL_LABELS);

const els = {
  applyLeetcodeImportBtn: document.querySelector("#applyLeetcodeImportBtn"),
  accountLabel: document.querySelector("#accountLabel"),
  accountMenu: document.querySelector("#accountMenu"),
  accountPopover: document.querySelector("#accountPopover"),
  personalSessionChangedView: document.querySelector("#personalSessionChangedView"),
  personalSessionChangedRetryBtn: document.querySelector("#personalSessionChangedRetryBtn"),
  personalSessionChangedStatus: document.querySelector("#personalSessionChangedStatus"),
  personalFirstVisit: document.querySelector("#personalFirstVisit"),
  personalFirstVisitTip: document.querySelector("#personalFirstVisitTip"),
  personalRestoreBtn: document.querySelector("#personalRestoreBtn"),
  personalProfileLocation: document.querySelector("#personalProfileLocation"),
  personalSaveStatus: document.querySelector("#personalSaveStatus"),
  appTopbar: document.querySelector("#appTopbar"),
  workspaceHeading: document.querySelector("#workspaceHeading"),
  workspaceTitle: document.querySelector("#workspaceTitle"),
  practiceDate: document.querySelector("#practiceDate"),
  themeShortcut: document.querySelector("#themeShortcut"),
  authView: document.querySelector("#authView"),
  authFailureStatus: document.querySelector("#authFailureStatus"),
  attentionDialog: document.querySelector("#attentionDialog"),
  backfillDialog: document.querySelector("#backfillDialog"),
  openBackfillBtn: document.querySelector("#openBackfillBtn"),
  backfillForm: document.querySelector("#backfillForm"),
  backfillProblemContext: document.querySelector("#backfillProblemContext"),
  backfillError: document.querySelector("#backfillError"),
  backfillDate: document.querySelector("#backfillDate"),
  backfillDateHint: document.querySelector("#backfillDateHint"),
  backfillGrade: document.querySelector("#backfillGrade"),
  backfillReflection: document.querySelector("#backfillReflection"),
  backfillElapsed: document.querySelector("#backfillElapsed"),
  backfillAssistance: document.querySelector("#backfillAssistance"),
  backfillBlocker: document.querySelector("#backfillBlocker"),
  backfillSlipField: document.querySelector("#backfillSlipField"),
  backfillFriction: document.querySelector("#backfillFriction"),
  backfillSlip: document.querySelector("#backfillSlip"),
  backfillApproachGroup: document.querySelector("#backfillApproachGroup"),
  backfillLadderPicker: document.querySelector("#backfillLadderPicker"),
  backfillSolutionQualityField: document.querySelector("#backfillSolutionQualityField"),
  backfillSolutionQuality: document.querySelector("#backfillSolutionQuality"),
  backfillCustomApproachDetails: document.querySelector("#backfillCustomApproachDetails"),
  backfillApproachTitle: document.querySelector("#backfillApproachTitle"),
  backfillApproachTime: document.querySelector("#backfillApproachTime"),
  backfillApproachSpace: document.querySelector("#backfillApproachSpace"),
  backfillComplexity: document.querySelector("#backfillComplexity"),
  backfillNote: document.querySelector("#backfillNote"),
  backfillNoteLabel: document.querySelector("#backfillNoteLabel"),
  backfillSaveBtn: document.querySelector("#backfillSaveBtn"),
  backfillCancelBtn: document.querySelector("#backfillCancelBtn"),
  closeBackfillDialogBtn: document.querySelector("#closeBackfillDialogBtn"),
  backfillHelp: document.querySelector("#backfillHelp"),
  listProgressPanel: document.querySelector("#listProgressPanel"),
  listProgressCards: document.querySelector("#listProgressCards"),
  listProgressPeriod: document.querySelector("#listProgressPeriod"),
  checkedSkillCount: document.querySelector("#checkedSkillCount"),
  independentSkillCount: document.querySelector("#independentSkillCount"),
  transferSkillCount: document.querySelector("#transferSkillCount"),
  attentionTopics: document.querySelector("#attentionTopics"),
  attentionTopicRows: document.querySelector("#attentionTopicRows"),
  cancelBtn: document.querySelector("#cancelBtn"),
  cancelLeetcodeImportBtn: document.querySelector("#cancelLeetcodeImportBtn"),
  closeDialogBtn: document.querySelector("#closeDialogBtn"),
  closeAttentionDialogBtn: document.querySelector("#closeAttentionDialogBtn"),
  closeLeetcodeImportDialogBtn: document.querySelector("#closeLeetcodeImportDialogBtn"),
  clearFilterBtn: document.querySelector("#clearFilterBtn"),
  completionInput: document.querySelector("#completionInput"),
  completionField: document.querySelector("#completionField"),
  complexityInput: document.querySelector("#complexityInput"),
  problemComplexityField: document.querySelector("#problemComplexityField"),
  problemCatalogLock: document.querySelector("#problemCatalogLock"),
  dashboardQaTools: document.querySelector("#dashboardQaTools"),
  dashboardView: document.querySelector("#dashboardView"),
  dataBackupDir: document.querySelector("#dataBackupDir"),
  dataEnvLabel: document.querySelector("#dataEnvLabel"),
  dataManagementView: document.querySelector("#dataManagementView"),
  accountPrivacyCard: document.querySelector("#accountPrivacyCard"),
  openDeleteAccountBtn: document.querySelector("#openDeleteAccountBtn"),
  deleteDeniedAccountBtn: document.querySelector("#deleteDeniedAccountBtn"),
  deleteAccountDialog: document.querySelector("#deleteAccountDialog"),
  deleteAccountForm: document.querySelector("#deleteAccountForm"),
  deleteAccountExport: document.querySelector("#deleteAccountExport"),
  deleteAccountExportBtn: document.querySelector("#deleteAccountExportBtn"),
  deleteAccountConfirmation: document.querySelector("#deleteAccountConfirmation"),
  deleteAccountError: document.querySelector("#deleteAccountError"),
  deleteAccountPendingStatus: document.querySelector("#deleteAccountPendingStatus"),
  cancelDeleteAccountBtn: document.querySelector("#cancelDeleteAccountBtn"),
  confirmDeleteAccountBtn: document.querySelector("#confirmDeleteAccountBtn"),
  localTrackerDownload: document.querySelector("#localTrackerDownload"),
  localTrackerDownloadBtn: document.querySelector("#localTrackerDownloadBtn"),
  localTrackerDownloadStatus: document.querySelector("#localTrackerDownloadStatus"),
  dataStateFile: document.querySelector("#dataStateFile"),
  deleteBtn: document.querySelector("#deleteBtn"),
  diagnosticsView: document.querySelector("#diagnosticsView"),
  dialogTitle: document.querySelector("#dialogTitle"),
  dialogProblemName: document.querySelector("#dialogProblemName"),
  difficultyFilter: document.querySelector("#difficultyFilter"),
  difficultyInput: document.querySelector("#difficultyInput"),
  emptyState: document.querySelector("#emptyState"),
  emptyLibraryImportBtn: document.querySelector("#emptyLibraryImportBtn"),
  resetLibraryFiltersBtn: document.querySelector("#resetLibraryFiltersBtn"),
  enableNotificationsBtn: document.querySelector("#enableNotificationsBtn"),
  exportBtn: document.querySelector("#exportBtn"),
  releaseNotesBtn: document.querySelector("#releaseNotesBtn"),
  releaseNotesDialog: document.querySelector("#releaseNotesDialog"),
  releaseNotesLabel: document.querySelector("#releaseNotesLabel"),
  releaseNotesUpdates: document.querySelector("#releaseNotesUpdates"),
  releaseNotesSummary: document.querySelector("#releaseNotesSummary"),
  releaseNotesChangelogLink: document.querySelector("#releaseNotesChangelogLink"),
  changelogView: document.querySelector("#changelogView"),
  filterBanner: document.querySelector("#filterBanner"),
  filterBannerText: document.querySelector("#filterBannerText"),
  importMeta: document.querySelector("#importMeta"),
  gradeResult: document.querySelector("#gradeResult"),
  historyList: document.querySelector("#historyList"),
  jsonImportInput: document.querySelector("#jsonImportInput"),
  leaderboardDisplayNameInput: document.querySelector("#leaderboardDisplayNameInput"),
  leaderboardEmpty: document.querySelector("#leaderboardEmpty"),
  leaderboardHead: document.querySelector("#leaderboardHead"),
  leaderboardNavLink: document.querySelector("#leaderboardNavLink"),
  leaderboardOptInInput: document.querySelector("#leaderboardOptInInput"),
  leaderboardOptInHelp: document.querySelector("#leaderboardOptInHelp"),
  leaderboardProfileHelp: document.querySelector("#leaderboardProfileHelp"),
  leaderboardRows: document.querySelector("#leaderboardRows"),
  leaderboardPosition: document.querySelector("#leaderboardPosition"),
  leaderboardPositionRank: document.querySelector("#leaderboardPositionRank"),
  leaderboardPositionContext: document.querySelector("#leaderboardPositionContext"),
  leaderboardPositionStats: document.querySelector("#leaderboardPositionStats"),
  leaderboardStandings: document.querySelector("#leaderboardStandings"),
  leaderboardVisibility: document.querySelector("#leaderboardVisibility"),
  leaderboardSortSelect: document.querySelector("#leaderboardSortSelect"),
  leaderboardTabStatus: document.querySelector("#leaderboardTabStatus"),
  leaderboardTabToggle: document.querySelector("#leaderboardTabToggle"),
  leetcodePremiumToggle: document.querySelector("#leetcodePremiumToggle"),
  leetcodePremiumStatus: document.querySelector("#leetcodePremiumStatus"),
  leaderboardView: document.querySelector("#leaderboardView"),
  leaderboardViewNote: document.querySelector("#leaderboardViewNote"),
  leetcodeImportDialog: document.querySelector("#leetcodeImportDialog"),
  leetcodeImportBody: document.querySelector("#leetcodeImportBody"),
  leetcodeImportCard: document.querySelector("#leetcodeImportCard"),
  leetcodeImportTitle: document.querySelector("#leetcodeImportTitle"),
  leetcodeImportDestination: document.querySelector("#leetcodeImportDestination"),
  leetcodeImportError: document.querySelector("#leetcodeImportError"),
  leetcodeImportPracticeLink: document.querySelector("#leetcodeImportPracticeLink"),
  leetcodeImportPreview: document.querySelector("#leetcodeImportPreview"),
  leetcodeImportResumeHint: document.querySelector("#leetcodeImportResumeHint"),
  recentImportHistoryBtn: document.querySelector("#recentImportHistoryBtn"),
  leetcodeImportReviewBtn: document.querySelector("#leetcodeImportReviewBtn"),
  leetcodeImportStatus: document.querySelector("#leetcodeImportStatus"),
  leetcodeImportCardCopy: document.querySelector("#leetcodeImportCardCopy"),
  leetcodeImportMismatch: document.querySelector("#leetcodeImportMismatch"),
  leetcodeImportMismatchConfirm: document.querySelector("#leetcodeImportMismatchConfirm"),
  leetcodeImportSummary: document.querySelector("#leetcodeImportSummary"),
  leetcodeImportActions: document.querySelector("#leetcodeImportActions"),
  leetcodeImportRemoveConfirm: document.querySelector("#leetcodeImportRemoveConfirm"),
  leetcodeImportRemoveText: document.querySelector("#leetcodeImportRemoveText"),
  removeLeetcodeHistoryBtn: document.querySelector("#removeLeetcodeHistoryBtn"),
  keepLeetcodeHistoryBtn: document.querySelector("#keepLeetcodeHistoryBtn"),
  confirmRemoveLeetcodeHistoryBtn: document.querySelector("#confirmRemoveLeetcodeHistoryBtn"),
  milestoneCelebration: document.querySelector("#milestoneCelebration"),
  milestoneCloseBtn: document.querySelector("#milestoneCloseBtn"),
  milestoneEmblem: document.querySelector("#milestoneEmblem"),
  milestoneTitle: document.querySelector("#milestoneTitle"),
  milestoneSummary: document.querySelector("#milestoneSummary"),
  milestoneAchievements: document.querySelector("#milestoneAchievements"),
  milestoneTotal: document.querySelector("#milestoneTotal"),
  pactDisplayNameInput: document.querySelector("#pactDisplayNameInput"),
  pactsNavLink: document.querySelector("#pactsNavLink"),
  pactsView: document.querySelector("#pactsView"),
  friendIncomingList: document.querySelector("#friendIncomingList"),
  friendOutgoingSummary: document.querySelector("#friendOutgoingSummary"),
  friendPactList: document.querySelector("#friendPactList"),
  friendPactManager: document.querySelector("#friendPactManager"),
  friendPulseList: document.querySelector("#friendPulseList"),
  friendPulseManageBtn: document.querySelector("#friendPulseManageBtn"),
  friendPulseNavBadge: document.querySelector("#friendPulseNavBadge"),
  friendPulsePanel: document.querySelector("#friendPulsePanel"),
  friendPulseSummary: document.querySelector("#friendPulseSummary"),
  friendRequestCount: document.querySelector("#friendRequestCount"),
  friendSearchBtn: document.querySelector("#friendSearchBtn"),
  friendSearchInput: document.querySelector("#friendSearchInput"),
  friendSearchResult: document.querySelector("#friendSearchResult"),
  libraryView: document.querySelector("#libraryView"),
  listFilter: document.querySelector("#listFilter"),
  logoutBtn: document.querySelector("#logoutBtn"),
  logoutDeniedBtn: document.querySelector("#logoutDeniedBtn"),
  newCard: document.querySelector("#newCard"),
  newMeta: document.querySelector("#newMeta"),
  newAttemptState: document.querySelector("#newAttemptState"),
  newSourceSelect: document.querySelector("#newSourceSelect"),
  newOpenLink: document.querySelector("#newOpenLink"),
  newStartAttemptBtn: document.querySelector("#newStartAttemptBtn"),
  newTitle: document.querySelector("#newTitle"),
  notInvitedCopy: document.querySelector("#notInvitedCopy"),
  notInvitedView: document.querySelector("#notInvitedView"),
  notificationControls: document.querySelector("#notificationControls"),
  notificationSettingsCard: document.querySelector("#notificationSettingsCard"),
  notificationStatus: document.querySelector("#notificationStatus"),
  notificationTimeInput: document.querySelector("#notificationTimeInput"),
  notesInput: document.querySelector("#notesInput"),
  pactsOptInInput: document.querySelector("#pactsOptInInput"),
  postGradeNote: document.querySelector("#postGradeNote"),
  postGradeComplexityField: document.querySelector("#postGradeComplexityField"),
  postGradeComplexityInput: document.querySelector("#postGradeComplexityInput"),
  postGradeBadge: document.querySelector("#postGradeBadge"),
  postGradeFeedback: document.querySelector("#postGradeFeedback"),
  postGradeHelper: document.querySelector("#postGradeHelper"),
  postGradeNotesInput: document.querySelector("#postGradeNotesInput"),
  postGradeTags: document.querySelector("#postGradeTags"),
  postGradeTitle: document.querySelector("#postGradeTitle"),
  postGradeBenchmarkFields: document.querySelector("#postGradeBenchmarkFields"),
  postGradeDraftGradeInput: document.querySelector("#postGradeDraftGradeInput"),
  postGradeDurationInput: document.querySelector("#postGradeDurationInput"),
  postGradeResultInput: document.querySelector("#postGradeResultInput"),
  postGradeAssistanceInput: document.querySelector("#postGradeAssistanceInput"),
  postGradeBlockerInput: document.querySelector("#postGradeBlockerInput"),
  postGradeColdScoreInput: document.querySelector("#postGradeColdScoreInput"),
  postGradeBenchmarkError: document.querySelector("#postGradeBenchmarkError"),
  practiceV0Content: document.querySelector("#practiceV0Content"),
  practiceV2Experience: document.querySelector("#practiceV2Experience"),
  practiceV2ReadyTitle: document.querySelector("#practiceV2ReadyTitle"),
  practiceV2Difficulty: document.querySelector("#practiceV2Difficulty"),
  practiceV2GoalBadgeWrap: document.querySelector("#practiceV2GoalBadgeWrap"),
  practiceV2GoalBadge: document.querySelector("#practiceV2GoalBadge"),
  practiceV2Evidence: document.querySelector("#practiceV2Evidence"),
  practiceV2Reason: document.querySelector("#practiceV2Reason"),
  practiceV2Scope: document.querySelector("#practiceV2Scope"),
  practiceStudyList: document.querySelector("#practiceStudyList"),
  practiceScopeHint: document.querySelector("#practiceScopeHint"),
  practiceV2Source: document.querySelector("#practiceV2Source"),
  practiceV2ActionStatus: document.querySelector("#practiceV2ActionStatus"),
  practiceV2BeginBtn: document.querySelector("#practiceV2BeginBtn"),
  practiceV2RefreshBtn: document.querySelector("#practiceV2RefreshBtn"),
  practiceV2DismissGoalBtn: document.querySelector("#practiceV2DismissGoalBtn"),
  practiceV2ChangeBtn: document.querySelector("#practiceV2ChangeBtn"),
  practiceV2SkipDialog: document.querySelector("#practiceV2SkipDialog"),
  practiceV2SkipForm: document.querySelector("#practiceV2SkipForm"),
  practiceV2SkipFamiliarReason: document.querySelector("#practiceV2SkipFamiliarReason"),
  practiceV2SkipSubmitBtn: document.querySelector("#practiceV2SkipSubmitBtn"),
  practiceV2SkipOtherField: document.querySelector("#practiceV2SkipOtherField"),
  practiceV2SkipFitHint: document.querySelector("#practiceV2SkipFitHint"),
  practiceV2SkipOtherInput: document.querySelector("#practiceV2SkipOtherInput"),
  practiceV2RestoreBtn: document.querySelector("#practiceV2RestoreBtn"),
  practiceV2ReviewDeferredBtn: document.querySelector("#practiceV2ReviewDeferredBtn"),
  practiceV2AttemptTitle: document.querySelector("#practiceV2AttemptTitle"),
  practiceV2AttemptGoalBanner: document.querySelector("#practiceV2AttemptGoalBanner"),
  practiceV2OpenLink: document.querySelector("#practiceV2OpenLink"),
  practiceV2WatcherGrade: document.querySelector("#practiceV2WatcherGrade"),
  practiceV2WatcherReflection: document.querySelector("#practiceV2WatcherReflection"),
  practiceV2FinishBtn: document.querySelector("#practiceV2FinishBtn"),
  practiceV2CancelBtn: document.querySelector("#practiceV2CancelBtn"),
  practiceV2GradeElapsed: document.querySelector("#practiceV2GradeElapsed"),
  practiceV2GradeTiming: document.querySelector("#practiceV2GradeTiming"),
  practiceV2RecallTarget: document.querySelector("#practiceV2RecallTarget"),
  practiceV2YellowTimeHint: document.querySelector("#practiceV2YellowTimeHint"),
  practiceV2GreenTimeHint: document.querySelector("#practiceV2GreenTimeHint"),
  practiceV2ContinueGradeBtn: document.querySelector("#practiceV2ContinueGradeBtn"),
  practiceV2BackAttemptBtn: document.querySelector("#practiceV2BackAttemptBtn"),
  practiceV2ReflectionForm: document.querySelector("#practiceV2ReflectionForm"),
  practiceV2PickFeedback: document.querySelector("#practiceV2PickFeedback"),
  practiceV2PickFitHint: document.querySelector("#practiceV2PickFitHint"),
  practiceV2PickOtherField: document.querySelector("#practiceV2PickOtherField"),
  practiceV2PickOtherInput: document.querySelector("#practiceV2PickOtherInput"),
  practiceV2PickEnergy: document.querySelector("#practiceV2PickEnergy"),
  practiceV2SelectedGrade: document.querySelector("#practiceV2SelectedGrade"),
  practiceV2GoalOutcomeField: document.querySelector("#practiceV2GoalOutcomeField"),
  practiceV2GoalOutcome: document.querySelector("#practiceV2GoalOutcome"),
  practiceV2GoalRevealHint: document.querySelector("#practiceV2GoalRevealHint"),
  practiceV2Assistance: document.querySelector("#practiceV2Assistance"),
  practiceV2Blocker: document.querySelector("#practiceV2Blocker"),
  practiceV2SlipField: document.querySelector("#practiceV2SlipField"),
  practiceV2Friction: document.querySelector("#practiceV2Friction"),
  practiceV2Slip: document.querySelector("#practiceV2Slip"),
  practiceV2LadderPicker: document.querySelector("#practiceV2LadderPicker"),
  practiceV2SolutionQualityField: document.querySelector("#practiceV2SolutionQualityField"),
  practiceV2SolutionQuality: document.querySelector("#practiceV2SolutionQuality"),
  practiceV2SaveGoalBox: document.querySelector("#practiceV2SaveGoalBox"),
  practiceV2SaveGoalToggle: document.querySelector("#practiceV2SaveGoalToggle"),
  practiceV2SaveGoalLabel: document.querySelector("#practiceV2SaveGoalLabel"),
  practiceV2SaveGoalTarget: document.querySelector("#practiceV2SaveGoalTarget"),
  practiceV2CustomApproachDetails: document.querySelector("#practiceV2CustomApproachDetails"),
  practiceV2ApproachTitle: document.querySelector("#practiceV2ApproachTitle"),
  practiceV2ApproachTime: document.querySelector("#practiceV2ApproachTime"),
  practiceV2ApproachSpace: document.querySelector("#practiceV2ApproachSpace"),
  practiceV2Note: document.querySelector("#practiceV2Note"),
  practiceV2Complexity: document.querySelector("#practiceV2Complexity"),
  practiceV2Elapsed: document.querySelector("#practiceV2Elapsed"),
  practiceV2ElapsedAutoHint: document.querySelector("#practiceV2ElapsedAutoHint"),
  practiceV2GradeOmitTime: document.querySelector("#practiceV2GradeOmitTime"),
  practiceV2OmitTime: document.querySelector("#practiceV2OmitTime"),
  practiceV2StaleBanner: document.querySelector("#practiceV2StaleBanner"),
  practiceV2ResetStaleBtn: document.querySelector("#practiceV2ResetStaleBtn"),
  practiceV2Error: document.querySelector("#practiceV2Error"),
  practiceV2ErrorResetBtn: document.querySelector("#practiceV2ErrorResetBtn"),
  practiceV2SaveBtn: document.querySelector("#practiceV2SaveBtn"),
  practiceV2BackGradeBtn: document.querySelector("#practiceV2BackGradeBtn"),
  practiceV2CompleteTitle: document.querySelector("#practiceV2CompleteTitle"),
  practiceV2CompleteSummary: document.querySelector("#practiceV2CompleteSummary"),
  practiceV2CompleteKicker: document.querySelector("#practiceV2CompleteKicker"),
  practiceV2CompleteEvidenceLabel: document.querySelector("#practiceV2CompleteEvidenceLabel"),
  practiceV2CompleteReviewLabel: document.querySelector("#practiceV2CompleteReviewLabel"),
  practiceV2CompleteSkill: document.querySelector("#practiceV2CompleteSkill"),
  practiceV2CompleteEvidence: document.querySelector("#practiceV2CompleteEvidence"),
  practiceV2CompleteReview: document.querySelector("#practiceV2CompleteReview"),
  practiceV2CompleteGoalRow: document.querySelector("#practiceV2CompleteGoalRow"),
  practiceV2CompleteGoal: document.querySelector("#practiceV2CompleteGoal"),
  practiceV2NextBtn: document.querySelector("#practiceV2NextBtn"),
  practiceV2UndoBtn: document.querySelector("#practiceV2UndoBtn"),
  toggleFiltersBtn: document.querySelector("#toggleFiltersBtn"),
  secondaryFiltersRow: document.querySelector("#secondaryFiltersRow"),
  approachDepthCount: document.querySelector("#approachDepthCount"),
  problemApproachesList: document.querySelector("#problemApproachesList"),
  problemGoalsList: document.querySelector("#problemGoalsList"),
  problemLadderList: document.querySelector("#problemLadderList"),
  solutionTabPanel: document.querySelector("#solutionTabPanel"),
  solutionTierInput: document.querySelector("#solutionTierInput"),
  problemDialog: document.querySelector("#problemDialog"),
  problemIntro: document.querySelector("#problemIntro"),
  problemTabs: document.querySelector("#problemTabs"),
  problemFacts: document.querySelector("#problemFacts"),
  problemSolveBtn: document.querySelector("#problemSolveBtn"),
  problemSolveNote: document.querySelector("#problemSolveNote"),
  problemDialogActions: document.querySelector("#problemDialogActions"),
  historyTabPanel: document.querySelector("#historyTabPanel"),
  problemDialogStatus: document.querySelector("#problemDialogStatus"),
  catalogProblemList: document.querySelector("#catalogProblemList"),
  problemForm: document.querySelector("#problemForm"),
  problemId: document.querySelector("#problemId"),
  problemRows: document.querySelector("#problemRows"),
  problemsPanel: document.querySelector("#problemsPanel"),
  libraryActionStatus: document.querySelector("#libraryActionStatus"),
  qaTools: document.querySelector("#qaTools"),
  resultCount: document.querySelector("#resultCount"),
  resetQaBtn: document.querySelector("#resetQaBtn"),
  recoveryCount: document.querySelector("#recoveryCount"),
  recoveryList: document.querySelector("#recoveryList"),
  recoveryPanel: document.querySelector("#recoveryPanel"),
  recoverySummary: document.querySelector("#recoverySummary"),
  reviewAttemptState: document.querySelector("#reviewAttemptState"),
  reviewCard: document.querySelector("#reviewCard"),
  reviewInput: document.querySelector("#reviewInput"),
  reviewField: document.querySelector("#reviewField"),
  reviewInputLabel: document.querySelector("#reviewInputLabel"),
  reviewMeta: document.querySelector("#reviewMeta"),
  reviewOpenLink: document.querySelector("#reviewOpenLink"),
  reviewReason: document.querySelector("#reviewReason"),
  reviewRecoveryBtn: document.querySelector("#reviewRecoveryBtn"),
  reviewStartAttemptBtn: document.querySelector("#reviewStartAttemptBtn"),
  reviewSummaryStats: document.querySelector("#reviewSummaryStats"),
  reviewSummary: document.querySelector("#reviewSummary"),
  reviewSummaryLabel: document.querySelector("#reviewSummaryLabel"),
  reviewTitle: document.querySelector("#reviewTitle"),
  memoryActivityPeriod: document.querySelector("#memoryActivityPeriod"),
  memoryActivityDates: document.querySelector("#memoryActivityDates"),
  memoryActivityRepCount: document.querySelector("#memoryActivityRepCount"),
  memoryActivityIndependent: document.querySelector("#memoryActivityIndependent"),
  memoryActivityDayCount: document.querySelector("#memoryActivityDayCount"),
  memoryActivityPeak: document.querySelector("#memoryActivityPeak"),
  memoryActivityMidpoint: document.querySelector("#memoryActivityMidpoint"),
  memoryActivityPlot: document.querySelector("#memoryActivityPlot"),
  memoryActivityBars: document.querySelector("#memoryActivityBars"),
  memoryActivityLabels: document.querySelector("#memoryActivityLabels"),
  memoryActivityEmpty: document.querySelector("#memoryActivityEmpty"),
  memoryActivityDetail: document.querySelector("#memoryActivityDetail"),
  velocityPeriod: document.querySelector("#velocityPeriod"),
  velocityEmpty: document.querySelector("#velocityEmpty"),
  velocityContent: document.querySelector("#velocityContent"),
  velocityNewPace: document.querySelector("#velocityNewPace"),
  velocityIndependentPace: document.querySelector("#velocityIndependentPace"),
  velocityReviewPace: document.querySelector("#velocityReviewPace"),
  velocityPeak: document.querySelector("#velocityPeak"),
  velocityMidpoint: document.querySelector("#velocityMidpoint"),
  velocityBars: document.querySelector("#velocityBars"),
  velocityLabels: document.querySelector("#velocityLabels"),
  velocityDetail: document.querySelector("#velocityDetail"),
  velocityChart: document.querySelector("#velocityChart"),
  velocityReadout: document.querySelector("#velocityReadout"),
  velocityWaiting: document.querySelector("#velocityWaiting"),
  velocityGoals: document.querySelector("#velocityGoals"),
  velocityMilestones: document.querySelector("#velocityMilestones"),
  velocityTarget: document.querySelector("#velocityTarget"),
  velocityTargetResult: document.querySelector("#velocityTargetResult"),
  velocityAbout: document.querySelector("#velocityAbout"),
  velocityTable: document.querySelector("#velocityTable"),
  masteryBlockers: document.querySelector("#masteryBlockers"),
  savePostGradeNoteBtn: document.querySelector("#savePostGradeNoteBtn"),
  saveLeaderboardOnlyProfileBtn: document.querySelector("#saveLeaderboardOnlyProfileBtn"),
  saveLeaderboardProfileBtn: document.querySelector("#saveLeaderboardProfileBtn"),
  saveProblemBtn: document.querySelector("#saveProblemBtn"),
  saveStatus: document.querySelector("#saveStatus"),
  saveStatusLabel: document.querySelector("#saveStatusLabel"),
  saveStatusTime: document.querySelector("#saveStatusTime"),
  searchInput: document.querySelector("#searchInput"),
  settingsNotificationNudge: document.querySelector("#settingsNotificationNudge"),
  setupImportJsonBtn: document.querySelector("#setupImportJsonBtn"),
  firstPracticeSetup: document.querySelector("#firstPracticeSetup"),
  firstPracticeTitle: document.querySelector("#firstPracticeTitle"),
  firstPracticeCopy: document.querySelector("#firstPracticeCopy"),
  firstPracticeImportBtn: document.querySelector("#firstPracticeImportBtn"),
  practiceV2HarderBtn: document.querySelector("#practiceV2HarderBtn"),
  memoryStarter: document.querySelector("#memoryStarter"),
  importTourDialog: document.querySelector("#importTourDialog"),
  habitActionBtn: document.querySelector("#habitActionBtn"),
  habitCopy: document.querySelector("#habitCopy"),
  habitRhythm: document.querySelector("#habitRhythm"),
  habitTitle: document.querySelector("#habitTitle"),
  habitToday: document.querySelector("#habitToday"),
  habitWeek: document.querySelector("#habitWeek"),
  practiceWeekDays: document.querySelector("#practiceWeekDays"),
  recentPracticeRows: document.querySelector("#recentPracticeRows"),
  recentPracticeEmpty: document.querySelector("#recentPracticeEmpty"),
  solutionApproachInput: document.querySelector("#solutionApproachInput"),
  solutionExplanationInput: document.querySelector("#solutionExplanationInput"),
  skipNewBtn: document.querySelector("#skipNewBtn"),
  skipPostGradeNoteBtn: document.querySelector("#skipPostGradeNoteBtn"),
  skipReviewBtn: document.querySelector("#skipReviewBtn"),
  socialHandleInput: document.querySelector("#socialHandleInput"),
  sortSelect: document.querySelector("#sortSelect"),
  stageReference: document.querySelector("#stageReference"),
  stageReferenceSummary: document.querySelector("#stageReferenceSummary"),
  stageSortBtn: document.querySelector("#stageSortBtn"),
  statusFilter: document.querySelector("#statusFilter"),
  statusField: document.querySelector("#statusField"),
  statusFilterLabel: document.querySelector("#statusFilterLabel"),
  statusInput: document.querySelector("#statusInput"),
  titleInput: document.querySelector("#titleInput"),
  todayPanel: document.querySelector("#todayPanel"),
  todaySummary: document.querySelector("#todaySummary"),
  topicFilter: document.querySelector("#topicFilter"),
  topicInput: document.querySelector("#topicInput"),
  timeComplexityInput: document.querySelector("#timeComplexityInput"),
  testNotificationBtn: document.querySelector("#testNotificationBtn"),
  themeStatus: document.querySelector("#themeStatus"),
  paletteGroups: document.querySelector("#paletteGroups"),
  disableNotificationsBtn: document.querySelector("#disableNotificationsBtn"),
  undoGradeBtn: document.querySelector("#undoGradeBtn"),
  urlInput: document.querySelector("#urlInput"),
  viewAllTopicsBtn: document.querySelector("#viewAllTopicsBtn"),
  spaceComplexityInput: document.querySelector("#spaceComplexityInput"),
  listFilterLabel: document.querySelector("#listFilterLabel"),
  legacyProblemTableHead: document.querySelector("#legacyProblemTableHead"),
  practiceV2ProblemTableHead: document.querySelector("#practiceV2ProblemTableHead"),
};
const routeLinks = document.querySelectorAll("[data-route]");
const dialogTabButtons = [...document.querySelectorAll("[data-dialog-tab]")];
const dialogTabPanels = document.querySelectorAll("[data-dialog-panel]");
const tableSortButtons = document.querySelectorAll("[data-table-sort]");
const tableSortHeaders = document.querySelectorAll("[data-sort-column]");
const themeModeInputs = document.querySelectorAll("input[name='themeMode']");

let problems = [];
let importMeta = null;
let sessions = [];
let practiceGoals = [];
let migratedFromRevision = 0;
let practiceTelemetry = [];
let practiceV2Queue = null;
let recoveryProblemIds = [];
let algorithmVersion = PRACTICE_V2_ENGINE?.ALGORITHM_VERSION || STATE_V4?.ALGORITHM_VERSION || "readiness-v1";
let trainingProfile = cloneState(STATE_V5?.DEFAULT_TRAINING_PROFILE || {});
let practicePlan = cloneState(STATE_V5?.DEFAULT_PRACTICE_PLAN || {});
let trackerStateExtras = {};
let dailyPicks = { review: null, newProblem: null };
let skippedDailyPicks = { review: new Set(), new: new Set() };
let lastServerSavedAt = "";
let currentRevision = 0;
let remoteSaveTail = Promise.resolve();
let remoteSavePendingCount = 0;
let remoteStateRefreshInFlight = false;
let authoritativeStateLoaded = false;
let hostedSessionBinding = "";
let hostedLegacyDraftSession = "";
let accountDeletionPending = false;
let hostedAccountDeleted = false;
let hostedAccountChannel = null;
let sessionChanged = false;
let isPageUnloading = false;
let lastRemoteStateRefreshAt = 0;
let appEnv = { env: "prod", isQa: false, authRequired: false, storageMode: "local", features: { ...DEFAULT_FEATURES } };
let currentUser = null;
let watcherConsentScope = null;
const dismissedReleaseNotes = new Set();
let pendingReleaseNotes = false;
let isHostedAllowed = true;
let diagnosticsTopicFilter = "";
let pendingNoteProblemId = "";
let pendingNoteHistoryEntryId = "";
let pendingAttemptContext = "";
let coldPracticeProblemId = "";
let activeAttempt = null;
let coldGradeDraft = null;
let lastGradeUndo = null;
let undoInFlight = false;
let problemMutationInFlight = false;
let recoveryMutationInFlight = false;
let settingsDataMutationInFlight = false;
let postGradeMutationInFlight = false;
let milestoneDismissTimer = 0;
let problemDialogInitialValues = null;
let problemDialogShown = null;
let backfillTarget = null;
let backfillDraft = null;
let backfillReturnTarget = "history";
let catalogOptionsRendered = false;
let practiceV2Runtime = PRACTICE_V2_WORKFLOW?.createRuntime() || null;
let practiceV2FamiliarMutationInFlight = false;
let practiceV2QueueSyncInFlight = null;
let practiceV2BeginWaiting = false;
let currentNewSourceId = els.newSourceSelect.value || "blind75";
let tableSort = { column: "nextReview", direction: "asc" };
let leaderboardProfile = {
  displayName: "",
  handle: "",
  optedIn: false,
  leaderboardOptedIn: false,
  pactsOptedIn: false,
  timezone: "America/New_York",
};
let leaderboardData = { rows: [], weekStart: "", today: "" };
let friendPulseData = {
  profile: leaderboardProfile,
  currentUser: { completedToday: false, pactsOptedIn: false },
  incoming: [],
  outgoing: [],
  pacts: [],
  incomingCount: 0,
};
let friendSearchNonce = 0;
let leaderboardViewMode = "weekly";
let pendingLeetcodeImport = null;
let importTourStep = 0;
let importTourDismissed = false;
let setupDismissed = false;
let lastImportSummary = "";
let savingLeetcodeImport = false;
let leetcodeHistoryRemoved = false;
let importTabChannel = null;
let leaderboardSort = {
  weekly: { column: "practiceDays", direction: "desc" },
  readiness: { column: "independentSkills", direction: "desc" },
  lifetime: { column: "uniqueGradedProblems", direction: "desc" },
};
let memoryActivityDays = 30; // 7, 30, or "all"
let velocityModel = null;
let listProgressRange = "all"; // "recent" (evidence window) or "all"
const LIST_PROGRESS_ALL_TIME_DAYS = 36500;
let notificationConfig = { available: false, configured: false, vapidPublicKey: "", settings: null, reason: "" };
let currentPushSubscription = null;
let notificationMutationInFlight = false;
const themeMedia = window.matchMedia?.("(prefers-color-scheme: dark)");

renderPalettes();
showTheme(loadTheme());

els.openBackfillBtn?.addEventListener("click", () => (problemDialogShown && !els.problemId.value
  ? openBackfillDialog(problemIdentitySlug(problemDialogShown), "catalog") : openBackfillDialog()));
els.problemSolveBtn.addEventListener("click", () => {
  if (els.problemSolveBtn.dataset.elsewhere) {
    closeProblemDialog();
    navigateToRoute("dashboard");
    renderPracticeV2({ focusStep: true });
    return;
  }
  void solveFromLibrary(problemDialogShown, els.problemSolveBtn);
});
els.problemForm.addEventListener("input", syncProblemDialogFooter);
els.backfillForm?.addEventListener("submit", saveBackfillAttempt);
els.backfillGrade?.addEventListener("change", () => {
  if (backfillDraft && !["green", "yellow"].includes(els.backfillGrade.value)) {
    Object.assign(backfillDraft, {
      approachTier: "",
      ladderTierKey: "",
      approachTitle: "",
      timeComplexity: "",
      spaceComplexity: "",
      solutionQuality: "unknown",
    });
    if (els.backfillSolutionQuality) els.backfillSolutionQuality.value = "unknown";
    if (els.backfillApproachTitle) els.backfillApproachTitle.value = "";
    if (els.backfillApproachTime) els.backfillApproachTime.value = "";
    if (els.backfillApproachSpace) els.backfillApproachSpace.value = "";
  }
  syncBackfillDraft();
  updateBackfillReflectionFields();
});
els.backfillLadderPicker?.addEventListener("click", handleBackfillLadderPick);
els.backfillSolutionQuality?.addEventListener("change", () => {
  if (backfillDraft && PRACTICE_V2_WORKFLOW) {
    const selectedQuality = PRACTICE_V2_WORKFLOW.qualityFromApproachTier(backfillDraft.approachTier);
    if (
      backfillDraft.approachTier &&
      backfillDraft.ladderTierKey !== PRACTICE_V2_WORKFLOW.CUSTOM_APPROACH_KEY &&
      selectedQuality !== els.backfillSolutionQuality.value
    ) {
      Object.assign(backfillDraft, {
        approachTier: "",
        ladderTierKey: "",
        approachTitle: "",
        timeComplexity: "",
        spaceComplexity: "",
      });
      if (els.backfillApproachTitle) els.backfillApproachTitle.value = "";
      if (els.backfillApproachTime) els.backfillApproachTime.value = "";
      if (els.backfillApproachSpace) els.backfillApproachSpace.value = "";
    }
  }
  syncBackfillDraft();
  updateBackfillReflectionFields();
});
// Set up first, so later input listeners read the settled choices.
document.querySelectorAll(".multi-select").forEach(setUpMultiSelect);
[
  els.backfillDate,
  els.backfillElapsed,
  els.backfillAssistance,
  els.backfillBlocker,
  els.backfillFriction,
  els.backfillSlip,
  els.backfillComplexity,
  els.backfillApproachTitle,
  els.backfillApproachTime,
  els.backfillApproachSpace,
  els.backfillNote,
].filter(Boolean).forEach((element) => {
  element.addEventListener("input", () => {
    setBackfillError("");
    syncBackfillDraft();
    if (element === els.backfillDate) updateBackfillDateHint();
    if (element === els.backfillBlocker) updateBackfillNoteLabel();
    updateBackfillSlowAnswer();
  });
  element.addEventListener("change", () => {
    setBackfillError("");
    syncBackfillDraft();
    if (element === els.backfillDate) updateBackfillDateHint();
  });
});
els.backfillCancelBtn?.addEventListener("click", closeBackfillDialogAndReturn);
els.closeBackfillDialogBtn?.addEventListener("click", closeBackfillDialogAndReturn);
els.backfillDialog?.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeBackfillDialogAndReturn();
});
els.titleInput?.addEventListener("input", maybeAutofillNewProblemFromCatalog);
els.titleInput?.addEventListener("change", maybeAutofillNewProblemFromCatalog);
els.problemRows?.addEventListener("click", (event) => {
  if (event.target.closest("[data-library-more]")) {
    libraryRowLimit += LIBRARY_PAGE_SIZE;
    renderLibrary();
    return;
  }
  const solveButton = event.target.closest("[data-solve]");
  if (solveButton) {
    void solveFromLibrary(libraryProblem(solveButton.dataset.solve, solveButton.dataset.slug), solveButton);
    return;
  }
  const openButton = event.target.closest("[data-open-slug]");
  if (openButton) {
    openDialog("", openButton.dataset.openSlug);
    return;
  }
  const editButton = event.target.closest("[data-edit]");
  if (editButton) {
    openDialog(editButton.dataset.edit);
    return;
  }
  const backfillButton = event.target.closest("[data-backfill]");
  if (backfillButton) {
    void openBackfillDialog(backfillButton.dataset.backfill, "library");
    return;
  }
  const catalogBackfill = event.target.closest("[data-catalog-backfill]");
  if (catalogBackfill) {
    void openBackfillDialog(catalogBackfill.dataset.catalogBackfill, "catalog");
    return;
  }
  const recoveryButton = event.target.closest("[data-recovery-add]");
  if (recoveryButton) {
    addToRecoveryLane(recoveryButton.dataset.recoveryAdd);
    return;
  }
  const coldButton = event.target.closest("[data-cold-practice]");
  if (coldButton) {
    startColdPractice(coldButton.dataset.coldPractice);
  }
});
els.applyLeetcodeImportBtn?.addEventListener("click", applyLeetcodeProgressImport);
els.leetcodeImportMismatchConfirm?.addEventListener("change", () => {
  els.applyLeetcodeImportBtn.disabled = !els.leetcodeImportMismatchConfirm.checked || settingsDataMutationInFlight;
});
els.cancelBtn.addEventListener("click", () => els.problemDialog.close());
els.removeLeetcodeHistoryBtn?.addEventListener("click", () => {
  showRemoveHistoryConfirm(true);
  els.keepLeetcodeHistoryBtn.focus();
});
els.keepLeetcodeHistoryBtn?.addEventListener("click", () => {
  showRemoveHistoryConfirm(false);
  setLeetcodeImportError("");
  els.removeLeetcodeHistoryBtn.focus();
});
els.confirmRemoveLeetcodeHistoryBtn?.addEventListener("click", removeLeetcodeHistory);
els.leetcodeImportDialog?.addEventListener("cancel", (event) => {
  if (savingLeetcodeImport) event.preventDefault();
});
els.cancelLeetcodeImportBtn?.addEventListener("click", () => els.leetcodeImportDialog?.close());
els.closeAttentionDialogBtn.addEventListener("click", () => els.attentionDialog.close());
els.closeLeetcodeImportDialogBtn?.addEventListener("click", () => els.leetcodeImportDialog?.close());
els.clearFilterBtn.addEventListener("click", clearDiagnosticsTopicFilter);
els.resetLibraryFiltersBtn?.addEventListener("click", () => {
  diagnosticsTopicFilter = "";
  if (els.searchInput) els.searchInput.value = "";
  if (els.statusFilter) els.statusFilter.value = "all";
  if (els.difficultyFilter) els.difficultyFilter.value = "all";
  if (els.topicFilter) els.topicFilter.value = "all";
  if (els.listFilter) els.listFilter.value = "neetcode250";
  renderLibrary();
});
els.closeDialogBtn.addEventListener("click", () => els.problemDialog.close());
els.deleteBtn.addEventListener("click", deleteCurrentProblem);
els.disableNotificationsBtn?.addEventListener("click", disableNotifications);
els.enableNotificationsBtn?.addEventListener("click", enableNotifications);
els.exportBtn.addEventListener("click", exportJson);
els.deleteAccountExportBtn?.addEventListener("click", exportJson);
els.openDeleteAccountBtn?.addEventListener("click", openAccountDeletion);
els.deleteDeniedAccountBtn?.addEventListener("click", openAccountDeletion);
els.deleteAccountForm?.addEventListener("submit", deleteHostedAccount);
els.deleteAccountConfirmation?.addEventListener("input", () => {
  setAccountDeletionError("");
  updateAccountDeletionControls();
});
els.cancelDeleteAccountBtn?.addEventListener("click", () => els.deleteAccountDialog.close());
els.deleteAccountDialog?.addEventListener("cancel", (event) => {
  if (accountDeletionPending) event.preventDefault();
});
els.deleteAccountDialog?.addEventListener("close", () => els.deleteAccountForm.reset());
els.localTrackerDownloadBtn?.addEventListener("click", downloadLocalTracker);
els.releaseNotesBtn?.addEventListener("click", openReleaseNotes);
els.releaseNotesDialog?.addEventListener("submit", rememberReleaseNotes);
els.releaseNotesDialog?.addEventListener("cancel", rememberReleaseNotes);
els.historyList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete-history-key]");
  if (button) deleteHistoryEntry(button.dataset.deleteHistoryKey);
});
els.habitActionBtn?.addEventListener("click", startMinimumPractice);
els.jsonImportInput.addEventListener("change", importJson);
els.leaderboardHead?.addEventListener("click", (event) => {
  const infoButton = event.target.closest(".leaderboard-info-btn");
  if (infoButton) {
    event.stopPropagation();
    const opening = infoButton.getAttribute("aria-expanded") !== "true";
    closeLeaderboardTooltips(infoButton);
    if (opening) delete infoButton.dataset.tooltipDismissed;
    else infoButton.dataset.tooltipDismissed = "true";
    infoButton.setAttribute("aria-expanded", String(opening));
    infoButton.classList.toggle("is-open", opening);
    return;
  }
  const button = event.target.closest("[data-leaderboard-sort]");
  if (button) sortLeaderboard(button.dataset.leaderboardSort);
});
for (const eventName of ["pointerleave", "focusout"]) {
  els.leaderboardHead?.addEventListener(eventName, (event) => {
    const infoButton = event.target.closest?.(".leaderboard-info-btn");
    if (infoButton && infoButton.getAttribute("aria-expanded") !== "true") {
      delete infoButton.dataset.tooltipDismissed;
    }
  }, true);
}
els.leaderboardDisplayNameInput?.addEventListener("input", () => {
  if (els.pactDisplayNameInput) els.pactDisplayNameInput.value = els.leaderboardDisplayNameInput.value;
  markLeaderboardProfileDirty();
});
els.leaderboardOptInInput?.addEventListener("input", markLeaderboardProfileDirty);
els.leaderboardSortSelect?.addEventListener("change", () => {
  leaderboardSort[leaderboardViewMode] = {
    column: els.leaderboardSortSelect.value,
    direction: "desc",
  };
  renderLeaderboard();
});
els.leetcodeImportPreview?.addEventListener("click", (event) => {
  const slug = event.target.closest("[data-import-reflect]")?.dataset.importReflect;
  if (!slug || pendingLeetcodeImport || !canReflectOnImport() || blockTrackerMutationWhileSaving()) return;
  const profile = importProfiles(getLeetcodeHistory())[slug];
  if (!profile || !canLogImported(profile)) return;
  els.leetcodeImportDialog.close();
  openBackfillDialog(slug, "import", profile.lastDate, importTriesLabel(slug, profile));
});
els.recentImportHistoryBtn?.addEventListener("click", () => openLeetcodeImportReview());
els.leetcodeImportReviewBtn?.addEventListener("click", () => openLeetcodeImportReview());
els.emptyLibraryImportBtn?.addEventListener("click", openImportTour);
document.querySelector("#firstPracticeTourBtn")?.addEventListener("click", openImportTour);
document.querySelector("#leetcodeImportTourBtn")?.addEventListener("click", openImportTour);
els.importTourDialog?.addEventListener("close", rememberImportTour);
// The step's progress bar is the clock, so pausing the animation also pauses the walkthrough.
els.importTourDialog?.addEventListener("animationend", (event) => {
  if (event.animationName === "import-tour-progress") advanceImportTour();
});
document.querySelector("#importTourSteps")?.addEventListener("click", (event) => {
  const step = event.target.closest("[data-tour-step]");
  if (step) showImportTourStep(Number(step.dataset.tourStep), false);
});
document.querySelector("#importTourNextBtn")?.addEventListener("click", () => {
  showImportTourStep((importTourStep + 1) % importTourSteps().length, false);
});
document.querySelector("#importTourPlayBtn")?.addEventListener("click", toggleImportTour);
for (const id of ["#importTourCloseBtn", "#importTourSkipBtn"]) {
  document.querySelector(id)?.addEventListener("click", closeImportTour);
}
document.querySelector("#setupGoalBtn")?.addEventListener("click", () => openNewUserSetup());
document.querySelector("#setupGoalClearBtn")?.addEventListener("click", () => void clearSetupGoal());
document.querySelector("#firstPracticeShortcut")?.addEventListener("click", () => {
  els.firstPracticeSetup.focus();
});
for (const link of document.querySelectorAll("[data-landing-signin]")) link.addEventListener("click", () => {
  if (!canUseLeetcodeImport() || !isLeetcodeImportEntry()) return;
  try {
    sessionStorage.setItem(LEETCODE_IMPORT_SIGN_IN_KEY, "pending");
  } catch {
    // The extension can still reopen the import after sign-in.
  }
});
els.pactDisplayNameInput?.addEventListener("input", () => {
  if (els.leaderboardDisplayNameInput) els.leaderboardDisplayNameInput.value = els.pactDisplayNameInput.value;
  markLeaderboardProfileDirty();
});
els.pactsOptInInput?.addEventListener("input", markLeaderboardProfileDirty);
els.socialHandleInput?.addEventListener("input", markLeaderboardProfileDirty);
els.saveLeaderboardProfileBtn?.addEventListener("click", saveLeaderboardProfile);
els.saveLeaderboardOnlyProfileBtn?.addEventListener("click", saveLeaderboardProfile);
els.friendPulseManageBtn?.addEventListener("click", () => navigateToRoute("pacts"));
els.friendSearchBtn?.addEventListener("click", searchFriendPact);
els.friendSearchInput?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    searchFriendPact();
  }
});
els.friendSearchInput?.addEventListener("input", () => {
  friendSearchNonce += 1;
  if (els.friendSearchResult) els.friendSearchResult.innerHTML = "";
});
els.friendIncomingList?.addEventListener("click", handleFriendPulseAction);
els.friendOutgoingSummary?.addEventListener("click", handleFriendPulseAction);
els.friendPactList?.addEventListener("click", handleFriendPulseAction);
els.friendSearchResult?.addEventListener("click", handleFriendPulseAction);
els.logoutBtn?.addEventListener("click", logout);
els.logoutDeniedBtn?.addEventListener("click", logout);
els.newSourceSelect.addEventListener("input", () => {
  const nextSourceId = getSelectedStudyListId();
  if (activeAttempt?.type === "new") {
    const activeProblem = dailyPicks.newProblem;
    const shouldSwitch = !activeProblem || window.confirm(
      `You started ${activeProblem.title}. Change the new-problem source and leave that attempt?`,
    );
    if (!shouldSwitch) {
      els.newSourceSelect.value = currentNewSourceId;
      return;
    }
    activeAttempt = null;
    persistColdWorkflowSession();
  }
  currentNewSourceId = nextSourceId;
  skippedDailyPicks.new = new Set();
  renderDailyPicks();
});
[
  els.postGradeDraftGradeInput,
  els.postGradeDurationInput,
  els.postGradeResultInput,
  els.postGradeAssistanceInput,
  els.postGradeBlockerInput,
  els.postGradeColdScoreInput,
  els.postGradeNotesInput,
  els.postGradeComplexityInput,
].forEach((control) => control?.addEventListener("input", handleColdDraftInput));
els.postGradeTags?.addEventListener("input", captureColdDraftForm);
els.problemForm.addEventListener("submit", saveProblem);
els.resetQaBtn.addEventListener("click", resetQaData);
els.recoveryList?.addEventListener("click", (event) => {
  const removeButton = event.target.closest("[data-recovery-remove]");
  if (removeButton) removeFromRecoveryLane(removeButton.dataset.recoveryRemove);
});
els.reviewRecoveryBtn?.addEventListener("click", () => addToRecoveryLane(dailyPicks.review?.id));
els.reviewStartAttemptBtn?.addEventListener("click", () => startAttempt("review"));
els.milestoneCloseBtn?.addEventListener("click", hideMilestoneCelebration);
els.setupImportJsonBtn?.addEventListener("click", () => els.jsonImportInput.click());
els.savePostGradeNoteBtn.addEventListener("click", savePostGradeNote);
els.skipNewBtn.addEventListener("click", () => skipDailyPick("new"));
els.skipPostGradeNoteBtn.addEventListener("click", clearPostGradeNote);
els.skipReviewBtn.addEventListener("click", () => skipDailyPick("review"));
els.newStartAttemptBtn?.addEventListener("click", () => startAttempt("new"));
els.undoGradeBtn.addEventListener("click", handlePostGradeUndo);
els.practiceV2BeginBtn?.addEventListener("click", beginPracticeV2Rep);
els.practiceV2RefreshBtn?.addEventListener("click", refreshPracticeV2Recommendation);
els.practiceV2DismissGoalBtn?.addEventListener("click", dismissActivePracticeV2Goal);
els.practiceV2ChangeBtn?.addEventListener("click", openPracticeV2Skip);
els.practiceV2HarderBtn?.addEventListener("click", skipPracticeV2AsTooEasy);
els.practiceV2SkipForm?.addEventListener("input", updatePracticeV2SkipSubmit);
els.practiceV2SkipForm?.addEventListener("submit", confirmPracticeV2Skip);
document.querySelector("#practiceV2SkipCancelBtn")?.addEventListener("click", () => els.practiceV2SkipDialog?.close());
els.practiceV2RestoreBtn?.addEventListener("click", restorePreviousPracticeV2Pick);
els.practiceV2ReviewDeferredBtn?.addEventListener("click", reviewDeferredPracticeV2Problem);
els.practiceV2Scope?.addEventListener("input", changePracticeV2Scope);
els.practiceV2FinishBtn?.addEventListener("click", () => movePracticeV2("finish"));
els.practiceV2CancelBtn?.addEventListener("click", () => movePracticeV2("cancel"));
els.practiceV2GradeElapsed?.addEventListener("input", capturePracticeV2GradeElapsed);
els.practiceV2GradeOmitTime?.addEventListener("change", setPracticeV2OmitTime);
els.practiceV2OmitTime?.addEventListener("change", setPracticeV2OmitTime);
els.practiceV2BackAttemptBtn?.addEventListener("click", () => movePracticeV2("back"));
els.practiceV2ContinueGradeBtn?.addEventListener("click", continuePracticeV2Grade);
els.practiceV2BackGradeBtn?.addEventListener("click", () => movePracticeV2("back"));
els.practiceV2ResetStaleBtn?.addEventListener("click", resetStalePracticeV2Rep);
els.practiceV2ErrorResetBtn?.addEventListener("click", resetStalePracticeV2Rep);
els.practiceV2ReflectionForm?.addEventListener("submit", savePracticeV2Rep);
els.practiceV2PickFeedback?.addEventListener("change", capturePracticeV2Reflection);
els.practiceV2PickOtherInput?.addEventListener("input", capturePracticeV2Reflection);
els.practiceV2NextBtn?.addEventListener("click", getNextPracticeV2Rep);
els.practiceV2UndoBtn?.addEventListener("click", undoPracticeV2Rep);
els.practiceV2LadderPicker?.addEventListener("click", handlePracticeV2LadderPick);
els.practiceV2SaveGoalToggle?.addEventListener("change", capturePracticeV2Reflection);
[
  els.practiceV2GoalOutcome,
  els.practiceV2Assistance,
  els.practiceV2Blocker,
  els.practiceV2Friction,
  els.practiceV2Slip,
  els.practiceV2SolutionQuality,
  els.practiceV2ApproachTitle,
  els.practiceV2ApproachTime,
  els.practiceV2ApproachSpace,
  els.practiceV2Note,
  els.practiceV2Complexity,
  els.practiceV2Elapsed,
].forEach((control) => control?.addEventListener("input", capturePracticeV2Reflection));
els.practiceV2Blocker?.addEventListener("input", updatePracticeV2NoteRequirement);
[els.practiceV2Assistance, els.practiceV2SolutionQuality].forEach((control) => control?.addEventListener("input", updatePracticeV2GoalOutcome));
els.toggleFiltersBtn?.addEventListener("click", toggleLibrarySecondaryFilters);
els.solutionTabPanel?.addEventListener("click", handleDialogApproachOrGoalAction);
document.querySelectorAll("[data-v2-grade]").forEach((button) => {
  button.addEventListener("click", () => selectPracticeV2Grade(button.dataset.v2Grade));
});
els.viewAllTopicsBtn.addEventListener("click", openAttentionDialog);
document.querySelectorAll("[data-leaderboard-view]").forEach((button) => {
  button.addEventListener("click", () => {
    leaderboardViewMode = button.dataset.leaderboardView;
    renderLeaderboard();
  });
});
dialogTabButtons.forEach((button, index) => {
  button.addEventListener("click", () => setProblemDialogTab(button.dataset.dialogTab));
  button.addEventListener("keydown", (event) => {
    const lastIndex = dialogTabButtons.length - 1;
    const destinations = {
      ArrowLeft: index === 0 ? lastIndex : index - 1,
      ArrowRight: index === lastIndex ? 0 : index + 1,
      Home: 0,
      End: lastIndex,
    };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    const next = dialogTabButtons[destinations[event.key]];
    setProblemDialogTab(next.dataset.dialogTab);
    next.focus();
  });
});
for (const list of [els.attentionTopicRows, els.attentionTopics]) {
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-topic-filter]");
    if (button) filterDashboardByTopic(button.dataset.topicFilter);
  });
}
els.memoryActivityPeriod.addEventListener("click", (event) => {
  const control = event.target.closest("[data-memory-days]");
  if (!control || control.getAttribute("aria-pressed") === "true") return;
  memoryActivityDays = control.dataset.memoryDays === "all" ? "all" : Number(control.dataset.memoryDays);
  renderMemoryActivity();
});
els.listProgressPeriod?.addEventListener("click", (event) => {
  const control = event.target.closest("[data-list-range]");
  if (!control || control.getAttribute("aria-pressed") === "true") return;
  listProgressRange = control.dataset.listRange === "all" ? "all" : "recent";
  renderStudyListProgress();
});
els.velocityBars.addEventListener("click", (event) => {
  const week = event.target.closest("[data-velocity-week]");
  if (week) selectVelocityWeek(week);
});
els.velocityBars.addEventListener("keydown", (event) => {
  const week = event.target.closest("[data-velocity-week]");
  if (!week) return;
  const next = {
    ArrowLeft: week.previousElementSibling,
    ArrowRight: week.nextElementSibling,
    Home: els.velocityBars.firstElementChild,
    End: els.velocityBars.lastElementChild,
  }[event.key];
  if (!next) return;
  event.preventDefault();
  selectVelocityWeek(next);
  next.focus();
});
els.velocityTarget.addEventListener("input", () => {
  renderVelocityTarget();
  drawVelocityChart();
});
// The chart is drawn at its real width so its text stays the same size on every screen.
new ResizeObserver(() => drawVelocityChart()).observe(els.velocityChart);
els.memoryActivityBars.addEventListener("click", (event) => {
  const day = event.target.closest("[data-memory-date]");
  if (day) selectMemoryActivityDay(day);
});
els.memoryActivityBars.addEventListener("keydown", (event) => {
  const day = event.target.closest("[data-memory-date]");
  if (!day) return;
  const next = {
    ArrowLeft: day.previousElementSibling,
    ArrowRight: day.nextElementSibling,
    Home: els.memoryActivityBars.firstElementChild,
    End: els.memoryActivityBars.lastElementChild,
  }[event.key];
  if (!next) return;
  event.preventDefault();
  selectMemoryActivityDay(next);
  next.focus();
});
[...routeLinks, ...document.querySelectorAll("[data-workspace-route]")].forEach((link) => {
  link.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (els.releaseNotesDialog?.contains(link)) {
      rememberReleaseNotes();
      els.releaseNotesDialog.close();
    }
    navigateToRoute(link.dataset.route || link.dataset.workspaceRoute);
  });
});
els.themeShortcut?.addEventListener("click", () => {
  saveTheme({ ...loadTheme(), mode: document.documentElement.dataset.theme === "dark" ? "light" : "dark" });
});
window.addEventListener("pagehide", () => { isPageUnloading = true; });
window.addEventListener("beforeunload", () => { isPageUnloading = true; });
window.addEventListener("pageshow", () => {
  isPageUnloading = false;
  if (hostedAccountDeleted) window.location.replace("/");
});
window.addEventListener("popstate", renderAppRoute);
window.addEventListener("message", handleLeetcodeExtensionMessage);
window.addEventListener("focus", checkHostedSessionThenRefresh);
window.addEventListener("focus", checkPersonalInstance);
document.addEventListener("click", (event) => {
  if (!event.target.closest?.(".leaderboard-info-btn")) closeLeaderboardTooltips();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeLeaderboardTooltips(null, { dismissActive: true });
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  checkHostedSessionThenRefresh();
  checkPersonalInstance();
});

document.querySelectorAll(".grade-actions").forEach((group) => {
  group.addEventListener("click", (event) => {
    const button = event.target.closest("[data-grade]");
    if (!button) return;
    gradeDailyPick(group.dataset.card, button.dataset.grade);
  });
});

[
  els.searchInput,
  els.statusFilter,
  els.difficultyFilter,
  els.topicFilter,
  els.listFilter,
].forEach((control) => control.addEventListener("input", () => {
  libraryRowLimit = LIBRARY_PAGE_SIZE;
  render();
}));
els.sortSelect.addEventListener("input", () => {
  tableSort = sortSelectValueToTableSort(els.sortSelect.value);
  render();
});
tableSortButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const column = button.dataset.tableSort;
    tableSort = {
      column,
      direction: tableSort.column === column && tableSort.direction === "asc" ? "desc" : "asc",
    };
    syncSortSelect();
    render();
  });
});
els.topicFilter.addEventListener("input", () => {
  if (els.topicFilter.value !== diagnosticsTopicFilter) diagnosticsTopicFilter = "";
});
els.testNotificationBtn?.addEventListener("click", sendTestNotification);
els.notificationTimeInput?.addEventListener("change", saveNotificationSettings);
themeModeInputs.forEach((input) => {
  input.addEventListener("change", () => {
    if (input.checked) saveTheme({ ...loadTheme(), mode: input.value });
  });
});
els.leetcodePremiumToggle?.addEventListener("change", () => {
  setLeetcodePremium(Boolean(els.leetcodePremiumToggle.checked));
});
els.leaderboardTabToggle?.addEventListener("change", () => {
  setLeaderboardTabPreference(Boolean(els.leaderboardTabToggle.checked));
});
const handleSystemThemeChange = () => {
  const theme = loadTheme();
  if (theme.mode === "system") showTheme(theme);
};
if (themeMedia?.addEventListener) {
  themeMedia.addEventListener("change", handleSystemThemeChange);
} else if (themeMedia?.addListener) {
  themeMedia.addListener(handleSystemThemeChange);
}

document.querySelector("#sessionChangedRetryBtn").addEventListener("click", () => window.location.reload());
els.personalSessionChangedRetryBtn?.addEventListener("click", reloadPersonalTracker);
els.personalRestoreBtn?.addEventListener("click", () => els.jsonImportInput.click());
document.querySelector("#startupRetryBtn").addEventListener("click", () => window.location.reload());
initApp();

function isPersonalTracker() {
  return appEnv.env === "personal";
}

function themeStorageSuffix() {
  return isPersonalTracker() ? `.personal.${appEnv.personalProfile}` : "";
}

function loadTheme() {
  if (PERSONAL_SHELL && !isPersonalTracker()) return Themes.normalize(null);
  return Themes.load(themeStorageSuffix());
}

function saveTheme(theme) {
  if (PERSONAL_SHELL && (!authoritativeStateLoaded || sessionChanged)) return;
  Themes.save(theme, themeStorageSuffix());
  showTheme(theme);
}

// Choosing a theme shows it right away, so picking a dark one while the app is light also switches to dark.
function choosePalette(kind, palette) {
  const theme = loadTheme();
  saveTheme({ ...theme, [kind]: palette, mode: kind === Themes.kindShown(theme) ? theme.mode : kind });
}

// Your own colors belong to light or dark mode. Editing the mode that isn't on screen leaves the screen alone.
function themeWithOwnColors(kind) {
  const colors = Object.fromEntries([...ownColorInputs(kind)].map((input) => [input.dataset.customColor, input.value]));
  const theme = loadTheme();
  return { ...theme, [kind]: "custom", custom: { ...theme.custom, [kind]: colors } };
}

function ownColorInputs(kind) {
  return els.paletteGroups?.querySelectorAll(`[data-own-colors="${kind}"] input`) || [];
}

function renderOwnColors(kind) {
  const fields = document.createElement("div");
  fields.className = "custom-color-fields";
  fields.dataset.ownColors = kind;
  fields.setAttribute("role", "group");
  fields.setAttribute("aria-label", `Your own ${kind} colors`);
  const title = document.createElement("span");
  title.textContent = "Your own";
  fields.append(title, ...[["bg", "Background"], ["ink", "Text"], ["accent", "Accent"]].map(([color, name]) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "color";
    input.dataset.customColor = color;
    // Preview while the picker is open; save when it closes.
    input.addEventListener("input", () => showTheme(themeWithOwnColors(kind)));
    input.addEventListener("change", () => saveTheme(themeWithOwnColors(kind)));
    const text = document.createElement("span");
    text.textContent = name;
    label.append(input, text);
    return label;
  }));
  const note = document.createElement("small");
  note.className = "theme-status";
  note.dataset.ownColorsNote = kind;
  note.setAttribute("role", "status");
  return [fields, note];
}

function renderPalettes() {
  els.paletteGroups?.replaceChildren(...["light", "dark"].map((kind) => {
    const group = document.createElement("div");
    group.className = "palette-group";
    group.setAttribute("role", "radiogroup");
    const heading = document.createElement("h4");
    heading.id = `${kind}PaletteHeading`;
    heading.textContent = kind === "light" ? "Light theme" : "Dark theme";
    group.setAttribute("aria-labelledby", heading.id);
    group.append(heading, ...[...Themes.PALETTES[kind], ["custom", "Yours"]].map(([id, name]) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = `${kind}Palette`;
      input.value = id;
      input.addEventListener("change", () => choosePalette(kind, id));
      const preview = document.createElement("i");
      preview.dataset.swatch = id;
      preview.setAttribute("aria-hidden", "true");
      preview.append(document.createElement("b"));
      const text = document.createElement("span");
      text.textContent = name;
      label.append(input, preview, text);
      return label;
    }));
    const set = document.createElement("div");
    set.className = "palette-set";
    set.append(group, ...renderOwnColors(kind));
    return set;
  }));
}

function showTheme(theme) {
  const kind = Themes.apply(theme);
  if (els.themeShortcut) {
    const label = `Switch to ${kind === "dark" ? "light" : "dark"} mode`;
    els.themeShortcut.setAttribute("aria-label", label);
    els.themeShortcut.title = label;
  }
  const page = getComputedStyle(document.documentElement);
  document.querySelector("meta[name='theme-color']")?.setAttribute("content", page.getPropertyValue("--bg").trim());

  themeModeInputs.forEach((input) => {
    input.checked = input.value === theme.mode;
  });
  for (const slot of ["light", "dark"]) {
    els.paletteGroups?.querySelectorAll(`input[name="${slot}Palette"]`).forEach((input) => {
      input.checked = input.value === theme[slot];
      if (input.value !== "custom") return;
      const label = input.closest("label");
      label.hidden = !theme.custom[slot];
      if (!theme.custom[slot]) return;
      const colors = Themes.customColors(slot, theme.custom[slot]);
      const preview = label.querySelector("i").style;
      preview.setProperty("--bg", colors.bg);
      preview.setProperty("--card", colors.bg);
      preview.setProperty("--ink", colors.ink);
      preview.setProperty("--accent-fill", colors.accentFill);
    });
    showOwnColors(theme, slot);
  }

  if (els.themeStatus) {
    els.themeStatus.textContent = {
      system: `Following your system setting (${kind}).`,
    }[theme.mode] || "";
  }
}

// The pickers hold your own colors, or start from the theme chosen for that mode.
function showOwnColors(theme, kind) {
  const own = theme.custom[kind];
  const swatch = els.paletteGroups?.querySelector(`[data-swatch="${theme[kind]}"]`);
  ownColorInputs(kind).forEach((input) => {
    const name = input.dataset.customColor;
    input.value = own?.[name] || getComputedStyle(swatch).getPropertyValue(`--${name}`).trim();
  });
  const note = els.paletteGroups?.querySelector(`[data-own-colors-note="${kind}"]`);
  if (!note) return;
  const shown = own && theme[kind] === "custom" ? Themes.customColors(kind, own) : null;
  const shifted = (name) => shown && shown[name] !== own[name].toLowerCase();
  const stronger = kind === "dark" ? "lighter" : "darker";
  note.textContent = [
    shifted("bg") ? `Your background is shown ${kind === "dark" ? "darker" : "lighter"} to suit ${kind} mode.` : "",
    shifted("ink") ? `Your text color is shown ${stronger} so it stays readable.` : "",
    shifted("accent") ? `Links use a ${stronger} shade of your accent so they stay readable.` : "",
  ].filter(Boolean).join(" ");
}

function loadLeaderboardTabPreference() {
  if (isPersonalTracker()) return false;
  try {
    return localStorage.getItem(LEADERBOARD_TAB_KEY) === "true";
  } catch {
    return false;
  }
}

function setLeaderboardTabPreference(showTab) {
  if (isPersonalTracker()) return;
  try {
    localStorage.setItem(LEADERBOARD_TAB_KEY, showTab ? "true" : "false");
  } catch {
    // This is a local navigation preference only.
  }
  syncLeaderboardTabPreference();
  renderAuthState({ authRequired: appEnv.authRequired, authenticated: true, allowed: isHostedAllowed, user: currentUser });
  renderAppRoute();
}

function syncLeaderboardTabPreference() {
  const showTab = loadLeaderboardTabPreference();
  if (els.leaderboardTabToggle) {
    els.leaderboardTabToggle.checked = showTab;
    els.leaderboardTabToggle.disabled = !canUseLeaderboard();
  }
  if (els.leaderboardTabStatus) {
    els.leaderboardTabStatus.textContent = !canUseLeaderboard()
      ? "Leaderboard is available in hosted and QA mode."
      : showTab
        ? "Your ranking choices are on the Leaderboard page."
        : leaderboardProfile?.leaderboardOptedIn
          ? "This only hides the tab. You’re still listed in the rankings. Turn it on to leave them."
          : "See rankings and choose whether to join them.";
  }
}

function canShowLeaderboardTab() {
  return canUseLeaderboard() && loadLeaderboardTabPreference();
}

async function initApp() {
  setSaveStatus("loading", "Loading saved data...");
  try {
    appEnv = await loadAppEnv();
  } catch {
    showStartupError(PERSONAL_SHELL
      ? `Could not connect to your personal tracker. ${LOCAL_START_HELP}`
      : "Could not load tracker configuration. Check your connection and try again.");
    return;
  }
  if (isPersonalTracker()) showTheme(loadTheme());
  let sessionInfo;
  try {
    sessionInfo = await loadSessionInfo();
  } catch {
    showStartupError("Could not verify your signed-in session. Please try again.");
    return;
  }
  currentUser = sessionInfo.user || null;
  watcherConsentScope = /^[a-f0-9]{64}$/.test(sessionInfo.watcherConsentScope || "") ? sessionInfo.watcherConsentScope : null;
  isHostedAllowed = !appEnv.authRequired || Boolean(sessionInfo.allowed);
  if (appEnv.authRequired && sessionInfo.authenticated &&
      (typeof sessionInfo.sessionBinding !== "string" || !sessionInfo.sessionBinding.trim())) {
    showStartupError("Could not verify your signed-in session. Please try again.");
    return;
  }
  hostedSessionBinding = sessionInfo.sessionBinding || "";
  if (canDeleteHostedAccount()) monitorDeletedAccount();
  if (appEnv.authRequired && (!sessionInfo.authenticated || !sessionInfo.allowed)) {
    renderAuthState(sessionInfo);
    return;
  }
  if (appEnv.authRequired && !isFeatureEnabled("practiceV2")) {
    // The legacy planned-new flow has no server-side attempt event. Keep a
    // one-way marker so an empty account can resume only within its original session.
    try {
      const input = new TextEncoder().encode(`solve-legacy-draft:${hostedSessionBinding}`);
      const digest = await crypto.subtle.digest("SHA-256", input);
      hostedLegacyDraftSession = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    } catch {
      // Saved problems still provide authoritative draft evidence.
    }
  }
  await loadLeaderboardProfile();
  if (canUseFriendPulse()) await loadFriendPulseData();
  if (canUsePhoneReminders()) await loadNotificationConfig();

  if (sessionChanged) return;
  renderQaTools();
  renderDataManagementInfo();
  syncLeaderboardTabPreference();
  const useLegacyBrowserData = !appEnv.authRequired && !isPersonalTracker();
  const localProblems = useLegacyBrowserData ? loadProblemsFromStorage() : [];
  const localImportMeta = useLegacyBrowserData ? loadJson(IMPORT_META_KEY, null) : null;
  const localSessions = useLegacyBrowserData ? loadJson(SESSION_KEY, []) : [];
  const localPracticeGoals = useLegacyBrowserData ? loadJson("leetcode-tracker.practice-goals.v1", []) : [];
  const localPracticeTelemetry = useLegacyBrowserData ? loadJson(PRACTICE_TELEMETRY_KEY, []) : [];
  const localRecoveryProblemIds = useLegacyBrowserData ? loadJson(RECOVERY_LANE_KEY, []) : [];
  let remoteState;
  try {
    remoteState = await loadRemoteState();
  } catch {
    if (!sessionChanged) {
      showStartupError(isPersonalTracker()
        ? "Could not load your tracker file. Check the terminal running the tracker for details, then try again."
        : "Could not load your tracker data. Check your connection and try again.");
    }
    return;
  }
  if (sessionChanged) return;
  authoritativeStateLoaded = true;
  renderAuthState(sessionInfo);

  const hasRemoteData =
    remoteState &&
    (
      remoteState.savedAt ||
      remoteState.importMeta ||
      remoteState.leetcodeImportHistory?.length > 0 ||
      remoteState.problems?.length > 0 ||
      remoteState.sessions?.length > 0 ||
      remoteState.practiceGoals?.length > 0 ||
      remoteState.practiceTelemetry?.length > 0 ||
      remoteState.practicePlan?.onboardingComplete
    );

  if (hasRemoteData || isPersonalTracker()) {
    applyRemoteState(remoteState);
    setSavedStatus(lastServerSavedAt, isPersonalTracker() && !lastServerSavedAt);
  } else {
    problems = localProblems;
    importMeta = localImportMeta;
    sessions = Array.isArray(localSessions) ? localSessions : [];
    practiceGoals = Array.isArray(localPracticeGoals) ? localPracticeGoals : [];
    practiceTelemetry = Array.isArray(localPracticeTelemetry) ? localPracticeTelemetry : [];
    recoveryProblemIds = normalizeRecoveryProblemIds(localRecoveryProblemIds);
    if (appEnv.authRequired) {
      setSavedStatus("", true);
    } else if (problems.length > 0 || importMeta || sessions.length > 0 || practiceTelemetry.length > 0) {
      setSaveStatus("saving", "Migrating browser data to local file...");
      await persist();
    } else {
      setSavedStatus("", true);
    }
  }

  pendingReleaseNotes = Boolean(appEnv.authRequired && (practicePlan.onboardingComplete || importMeta ||
    getLeetcodeHistory().length || sessions.some((entry) => isProperGrade(entry.grade)) || problems.some(hasProperGradeHistory)));
  if (appEnv.authRequired && appEnv.releaseNotes?.id && isFirstPracticeVisit()) {
    // "What's new" means nothing to someone who just signed up; they start hearing about the next release.
    try {
      localStorage.setItem(releaseNotesStorageKey(), "true");
    } catch {
      // Without browser storage it can still open after their first rep.
    }
  }
  restoreColdWorkflowSession();
  restorePracticeV2Runtime();
  if (useImportExposure()) listenForImportChecks();
  resumeLeetcodeImportSignIn();
  renderLeetcodeImportControls();
  render();
  renderAppRoute();
}

function showStartupError(message) {
  document.querySelector("#bootFallback").hidden = true;
  document.querySelector("#startupErrorMessage").textContent = message;
  document.querySelector("#startupError").hidden = false;
}

function applyRemoteState(state) {
  const migrated = migrateTrackerState(state);
  problems = cloneState(migrated.problems);
  importMeta = cloneState(migrated.importMeta);
  sessions = cloneState(migrated.sessions);
  practiceGoals = cloneState(migrated.practiceGoals || []);
  practiceTelemetry = cloneState(migrated.practiceTelemetry);
  practiceV2Queue = normalizeSharedPracticeV2Queue(migrated.practiceV2Queue);
  recoveryProblemIds = normalizeRecoveryProblemIds(migrated.recoveryProblemIds);
  algorithmVersion = migrated.algorithmVersion || activePracticeAlgorithmVersion();
  trainingProfile = cloneState(migrated.trainingProfile);
  practicePlan = { ...cloneState(migrated.practicePlan), problemPreference: "smart" };
  trackerStateExtras = extractTrackerStateExtras(migrated);
  if (trackerStateExtras.leetcodeImportHistory !== undefined) {
    trackerStateExtras.leetcodeImportHistory = mergeHostedImportHistory([], trackerStateExtras.leetcodeImportHistory);
  }
  lastServerSavedAt = migrated.savedAt || "";
  currentRevision = Number(migrated.revision || 0);
  migratedFromRevision = Number(state?.migratedFromRevision || migrated.migratedFromRevision || 0);
}

function migrateTrackerState(state) {
  if (!STATE_V5) throw new Error("Tracker state migration module is unavailable");
  if (typeof STATE_V5.migrateStateToV5 === "function") {
    return STATE_V5.migrateStateToV5(state, { timezone: browserTimezone(), catalog: BUILT_IN_CATALOG });
  }
  return STATE_V5.migrateStateToV4(state, { timezone: browserTimezone(), catalog: BUILT_IN_CATALOG });
}

function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  } catch {
    return "America/New_York";
  }
}

function extractTrackerStateExtras(state) {
  const coreKeys = new Set([
    "version",
    "savedAt",
    "revision",
    "migratedFromRevision",
    "importMeta",
    "problems",
    "sessions",
    "practiceGoals",
    "practiceTelemetry",
    "practiceV2Queue",
    "recoveryProblemIds",
    "algorithmVersion",
    "trainingProfile",
    "practicePlan",
    "exportedAt",
    "lastSaveId",
  ]);
  return Object.fromEntries(
    Object.entries(state || {})
      .filter(([key]) => !coreKeys.has(key))
      .map(([key, value]) => [key, cloneState(value)]),
  );
}

function buildTrackerStatePayload(overrides = {}, { includeImportHistory = true } = {}) {
  const { leetcodeImportHistory, ...extras } = trackerStateExtras;
  const migrated = migrateTrackerState({
    ...extras,
    ...(includeImportHistory && leetcodeImportHistory ? { leetcodeImportHistory } : {}),
    version: EXPORT_VERSION,
    savedAt: overrides.savedAt ?? lastServerSavedAt ?? null,
    revision: overrides.revision ?? currentRevision,
    importMeta,
    problems,
    sessions,
    practiceGoals,
    practiceTelemetry,
    practiceV2Queue,
    recoveryProblemIds,
    algorithmVersion: activePracticeAlgorithmVersion(),
    trainingProfile,
    practicePlan,
    ...overrides,
  });
  return {
    ...migrated,
    // Scope filtering must see canonical memberships immediately, including
    // restored backups that predate the persisted membership backfill.
    problems: migrated.problems.map((problem) => ({
      ...problem,
      listMemberships: getBuiltInMemberships(problem.titleSlug || problem.slug, problem.title),
    })),
  };
}

function loadProblems() {
  return loadProblemsFromStorage();
}

function loadProblemsFromStorage() {
  const current = loadJson(STORAGE_KEY, null);
  if (Array.isArray(current)) return current.map(normalizeProblem);

  for (const key of LEGACY_STORAGE_KEYS) {
    const legacy = loadJson(key, []);
    if (Array.isArray(legacy) && legacy.length > 0) {
      const migrated = legacy.map(normalizeProblem);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  }

  return [];
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function coldWorkflowOwner() {
  if (isPersonalTracker()) return `personal.${appEnv.personalProfile}`;
  return currentUser?.id || currentUser?.email || (appEnv.isQa ? "qa" : "local");
}

function coldWorkflowStorageKey() {
  return `${COLD_WORKFLOW_SESSION_KEY}.${coldWorkflowOwner()}`;
}

function persistColdWorkflowSession() {
  if (hostedAccountDeleted) return;
  try {
    sessionStorage.setItem(coldWorkflowStorageKey(), JSON.stringify({
      owner: coldWorkflowOwner(),
      selectedProblemId: coldPracticeProblemId || "",
      activeAttempt: activeAttempt || null,
      draft: coldGradeDraft || null,
      newSourceId: getSelectedStudyListId(),
      ...(hostedLegacyDraftSession ? { legacyDraftSession: hostedLegacyDraftSession } : {}),
    }));
  } catch {
    // Cold-check progress is session convenience; tracker data remains the source of truth.
  }
}

function restoreColdWorkflowSession() {
  let saved = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(coldWorkflowStorageKey()) || "null");
    if (!saved && !isPersonalTracker()) {
      const legacy = JSON.parse(sessionStorage.getItem(COLD_WORKFLOW_SESSION_KEY) || "null");
      if (legacy?.owner === coldWorkflowOwner()) {
        saved = legacy;
        sessionStorage.setItem(coldWorkflowStorageKey(), JSON.stringify(legacy));
        sessionStorage.removeItem(COLD_WORKFLOW_SESSION_KEY);
      }
    }
  } catch {
    saved = null;
  }

  if (!saved || saved.owner !== coldWorkflowOwner()) {
    clearColdWorkflowSession();
    return;
  }

  const selected = problems.find((problem) => problem.id === saved.selectedProblemId && isSeenUnverified(problem));
  coldPracticeProblemId = selected?.id || "";

  if (STUDY_LISTS[saved.newSourceId]) {
    els.newSourceSelect.value = saved.newSourceId;
    currentNewSourceId = saved.newSourceId;
  }

  const savedActive = saved.activeAttempt;
  const activeProblem = savedActive?.problemId
    ? problems.find((problem) => problem.id === savedActive.problemId)
    : null;
  const canRestorePlannedNew = savedActive?.type === "new" && String(savedActive.problemId || "").startsWith("planned-") &&
    (!appEnv.authRequired || Boolean(hostedLegacyDraftSession && saved.legacyDraftSession === hostedLegacyDraftSession));
  activeAttempt = (activeProblem || canRestorePlannedNew) && ["review", "new", "cold"].includes(savedActive.type)
    ? {
        type: savedActive.type,
        problemId: activeProblem?.id || savedActive.problemId,
        title: activeProblem?.title || savedActive.title || "",
      }
    : null;

  const savedDraft = saved.draft;
  const draftProblem = savedDraft?.problemId
    ? problems.find((problem) => problem.id === savedDraft.problemId && isSeenUnverified(problem))
    : null;
  coldGradeDraft = draftProblem && isProperGrade(savedDraft.grade)
    ? {
        problemId: draftProblem.id,
        grade: savedDraft.grade,
        durationMinutes: savedDraft.durationMinutes || "",
        result: savedDraft.result || "",
        assistance: savedDraft.assistance || "",
        blocker: savedDraft.blocker || "",
        coldScore: savedDraft.coldScore ?? "",
        note: savedDraft.note || "",
        tags: Array.isArray(savedDraft.tags) ? savedDraft.tags.filter((tag) => LEARNING_SIGNAL_KEYS.includes(tag)) : [],
        complexityKnown: Boolean(savedDraft.complexityKnown),
      }
    : null;

  if (coldGradeDraft) {
    coldPracticeProblemId = coldGradeDraft.problemId;
    activeAttempt = { type: "cold", problemId: coldGradeDraft.problemId, title: draftProblem.title };
  }
  persistColdWorkflowSession();
}

function clearColdWorkflowSession() {
  coldPracticeProblemId = "";
  activeAttempt = null;
  coldGradeDraft = null;
  try {
    sessionStorage.removeItem(coldWorkflowStorageKey());
  } catch {
    // Nothing else to clear.
  }
}

function persist() {
  // Recompute a Ready pick against the mutation being saved, rather than
  // writing a transient empty queue and letting another device invent one.
  if (practiceV2Runtime?.phase === "ready" && practiceV2Runtime.recommendation) {
    practiceV2Runtime.recommendation = null;
    practiceV2Runtime.recommendationDate = "";
    practiceV2Runtime.recommendation = getPracticeV2Recommendation();
    practiceV2Runtime.recommendationDate = toIsoDate(new Date());
    practiceV2Runtime.expectedRevision = currentRevision;
    practiceV2Runtime.staleRevision = false;
    stageSharedPracticeV2Queue();
    persistPracticeV2Runtime();
  }
  writeBrowserFallbackState();
  return saveRemoteState();
}

function blockTrackerMutationWhileSaving() {
  if (!authoritativeStateLoaded || sessionChanged) return true;
  if (remoteSavePendingCount <= 0) return false;
  setSaveStatus(
    "saving",
    appEnv.authRequired
      ? "Finishing your previous cloud save..."
      : "Finishing your previous local save...",
  );
  return true;
}

// A press that arrives during a save waits for it instead of being dropped.
async function earlierSavesDone() {
  while (blockTrackerMutationWhileSaving() && remoteSavePendingCount > 0) await remoteSaveTail;
}

function captureTrackerMutationState() {
  return {
    problems: cloneState(problems),
    importMeta: importMeta ? cloneState(importMeta) : null,
    sessions: cloneState(sessions),
    practiceGoals: cloneState(practiceGoals),
    practiceTelemetry: cloneState(practiceTelemetry),
    practiceV2Queue: practiceV2Queue ? cloneState(practiceV2Queue) : null,
    recoveryProblemIds: cloneState(recoveryProblemIds),
    algorithmVersion,
    trainingProfile: cloneState(trainingProfile),
    practicePlan: cloneState(practicePlan),
    trackerStateExtras: cloneState(trackerStateExtras),
    lastGradeUndo: lastGradeUndo ? cloneState(lastGradeUndo) : null,
    coldPracticeProblemId,
    activeAttempt: activeAttempt ? cloneState(activeAttempt) : null,
    coldGradeDraft: coldGradeDraft ? cloneState(coldGradeDraft) : null,
    pendingNoteProblemId,
    pendingNoteHistoryEntryId,
    pendingAttemptContext,
    practiceV2Runtime: practiceV2Runtime ? cloneState(practiceV2Runtime) : null,
  };
}

function restoreTrackerMutationState(snapshot) {
  problems = snapshot.problems;
  importMeta = snapshot.importMeta;
  sessions = snapshot.sessions;
  practiceGoals = Array.isArray(snapshot.practiceGoals) ? snapshot.practiceGoals : [];
  practiceTelemetry = snapshot.practiceTelemetry;
  practiceV2Queue = snapshot.practiceV2Queue;
  recoveryProblemIds = snapshot.recoveryProblemIds;
  algorithmVersion = snapshot.algorithmVersion;
  trainingProfile = snapshot.trainingProfile;
  practicePlan = snapshot.practicePlan;
  trackerStateExtras = snapshot.trackerStateExtras;
  lastGradeUndo = snapshot.lastGradeUndo;
  coldPracticeProblemId = snapshot.coldPracticeProblemId;
  activeAttempt = snapshot.activeAttempt;
  coldGradeDraft = snapshot.coldGradeDraft;
  pendingNoteProblemId = snapshot.pendingNoteProblemId;
  pendingNoteHistoryEntryId = snapshot.pendingNoteHistoryEntryId;
  pendingAttemptContext = snapshot.pendingAttemptContext;
  practiceV2Runtime = snapshot.practiceV2Runtime;
  reconcilePracticeV2RuntimeRevision();
  writeBrowserFallbackState();
  persistColdWorkflowSession();
  persistPracticeV2Runtime();
  render();
}

function setProblemMutationBusy(busy, label = "Saving...") {
  problemMutationInFlight = busy;
  if (els.saveProblemBtn) {
    els.saveProblemBtn.disabled = busy;
    els.saveProblemBtn.textContent = busy ? label : "Save";
  }
  if (els.deleteBtn) els.deleteBtn.disabled = busy;
  if (els.openBackfillBtn) els.openBackfillBtn.disabled = busy;
  if (els.backfillSaveBtn) els.backfillSaveBtn.disabled = busy;
  if (els.cancelBtn) els.cancelBtn.disabled = busy;
  if (els.closeDialogBtn) els.closeDialogBtn.disabled = busy;
}

function setSettingsDataMutationBusy(busy) {
  settingsDataMutationInFlight = busy;
  if (els.applyLeetcodeImportBtn) {
    els.applyLeetcodeImportBtn.disabled = busy;
    els.applyLeetcodeImportBtn.textContent = savingLeetcodeImport ? "Saving…" : "Save import";
  }
  if (els.closeLeetcodeImportDialogBtn) els.closeLeetcodeImportDialogBtn.disabled = savingLeetcodeImport;
  if (els.cancelLeetcodeImportBtn) els.cancelLeetcodeImportBtn.disabled = savingLeetcodeImport;
  if (els.keepLeetcodeHistoryBtn) els.keepLeetcodeHistoryBtn.disabled = busy;
  if (els.confirmRemoveLeetcodeHistoryBtn) {
    els.confirmRemoveLeetcodeHistoryBtn.disabled = busy;
    els.confirmRemoveLeetcodeHistoryBtn.textContent = busy && savingLeetcodeImport ? "Removing…" : "Remove history";
  }
  if (els.jsonImportInput) els.jsonImportInput.disabled = busy;
  if (els.personalRestoreBtn) els.personalRestoreBtn.disabled = busy;
}

function setPostGradeMutationBusy(busy) {
  postGradeMutationInFlight = busy;
  if (els.savePostGradeNoteBtn) {
    els.savePostGradeNoteBtn.disabled = busy;
    els.savePostGradeNoteBtn.textContent = busy ? "Saving..." : "Save note";
  }
  if (els.skipPostGradeNoteBtn) els.skipPostGradeNoteBtn.disabled = busy;
  if (els.undoGradeBtn) els.undoGradeBtn.disabled = busy;
}

function writeBrowserFallbackState() {
  if (!authoritativeStateLoaded || appEnv.authRequired || isPersonalTracker()) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(problems));
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessions));
    localStorage.setItem("leetcode-tracker.practice-goals.v1", JSON.stringify(practiceGoals));
    localStorage.setItem(PRACTICE_TELEMETRY_KEY, JSON.stringify(practiceTelemetry));
    localStorage.setItem(RECOVERY_LANE_KEY, JSON.stringify(recoveryProblemIds));
    if (importMeta) localStorage.setItem(IMPORT_META_KEY, JSON.stringify(importMeta));
    else localStorage.removeItem(IMPORT_META_KEY);
  } catch {
    // The local server can save even when the browser cache is full or disabled.
  }
}

function lockChangedSession({ deletionSignInExpired = false } = {}) {
  if (sessionChanged) return;
  // Keep the original owner and its local draft while disabling this tab.
  if (authoritativeStateLoaded) {
    if (practiceV2Runtime && ["reflecting", "saving"].includes(practiceV2Runtime.phase)) capturePracticeV2Reflection();
    persistColdWorkflowSession();
    persistPracticeV2Runtime();
  }
  sessionChanged = true;
  document.querySelector("#bootFallback").hidden = true;
  authoritativeStateLoaded = false;
  isHostedAllowed = false;
  document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
  if (isPersonalTracker()) {
    document.documentElement.classList.add("personal-session-changed");
    els.personalSessionChangedView.hidden = false;
    els.personalSessionChangedRetryBtn.focus();
  } else {
    document.documentElement.classList.add("session-changed");
    const view = document.querySelector("#sessionChangedView");
    if (deletionSignInExpired) {
      view.querySelector("h1").textContent = "Sign in again to manage your account";
      view.querySelector("p").textContent = "Your session expired before we could confirm deletion. Reload to sign in again.";
    }
    view.hidden = false;
    document.querySelector("#sessionChangedRetryBtn").focus();
  }
}

async function trackerFetch(input, options = {}) {
  const url = new URL(input, window.location.origin);
  if (url.origin !== window.location.origin) throw new Error("Cross-origin tracker request rejected");
  if (sessionChanged) throw new Error("Session changed");
  const headers = new Headers(options.headers || {});
  if (appEnv.authRequired) {
    if (!hostedSessionBinding) throw new Error("Missing session binding");
    headers.set("X-Tracker-Session", hostedSessionBinding);
  }
  if (isPersonalTracker()) headers.set("X-Tracker-Local-Instance", appEnv.personalInstance);
  const response = await fetch(url.href, { ...options, headers });
  if (sessionChanged) throw new Error("Session changed");
  if (isPersonalTracker() && response.status === 409) {
    const body = await response.clone().json().catch(() => null);
    if (body?.code === "local_instance_changed") {
      lockChangedSession();
      throw new Error("Local tracker restarted or changed folders");
    }
  }
  if (appEnv.authRequired && response.status === 401) {
    lockChangedSession({ deletionSignInExpired: accountDeletionPending });
    throw new Error("Session changed");
  }
  if (appEnv.authRequired && (response.status === 409 || response.status === 403)) {
    const body = await response.clone().json().catch(() => null);
    if (body?.code === "session_changed" ||
        (response.status === 403 && body?.error === "This account is not invited to the private beta")) {
      lockChangedSession();
      throw new Error("Session changed");
    }
  }
  return response;
}

async function checkPersonalInstance() {
  if (!isPersonalTracker() || !authoritativeStateLoaded || sessionChanged) return;
  try {
    const liveEnv = await loadAppEnv({ requirePersonal: false });
    if (liveEnv.personalInstance !== appEnv.personalInstance || liveEnv.personalProfile !== appEnv.personalProfile) {
      lockChangedSession();
    }
  } catch {
    // A stopped tracker may come back. Each file operation still has an instance check.
  }
}

async function reloadPersonalTracker() {
  els.personalSessionChangedRetryBtn.disabled = true;
  try {
    await loadAppEnv();
    window.location.reload();
  } catch {
    els.personalSessionChangedStatus.textContent = `Your personal tracker is unavailable. ${LOCAL_START_HELP}`;
    els.personalSessionChangedStatus.hidden = false;
    els.personalSessionChangedRetryBtn.disabled = false;
  }
}

async function checkHostedSessionThenRefresh() {
  if (!appEnv.authRequired || !hostedSessionBinding || sessionChanged || accountDeletionPending) return;
  try {
    const response = await fetch("/api/me", { cache: "no-store" });
    if (!response.ok) return;
    const session = await response.json();
    if (accountDeletionPending || sessionChanged) return;
    if (!session.authenticated || !session.allowed || session.sessionBinding !== hostedSessionBinding) {
      lockChangedSession();
      return;
    }
    await refreshHostedStateIfIdle();
  } catch {
    // Network failures do not authorize switching accounts or discarding work.
  }
}

async function loadRemoteState(options = {}) {
  const response = await trackerFetch(API_STATE_URL, { cache: "no-store", ...options });
  if (!response.ok) throw new Error("Tracker state unavailable");
  const state = await response.json();
  if (!state || !Array.isArray(state.problems)) throw new Error("Invalid tracker state");
  return state;
}

async function refreshHostedStateIfIdle() {
  if (!appEnv.authRequired || remoteStateRefreshInFlight || !canApplyHostedRefresh()) return;
  if (Date.now() - lastRemoteStateRefreshAt < 1000) return;

  remoteStateRefreshInFlight = true;
  lastRemoteStateRefreshAt = Date.now();
  try {
    const remoteState = await loadRemoteState();
    if (!canApplyHostedRefresh()) return;
    const remoteRevision = Number(remoteState?.revision || 0);
    if (!remoteState || remoteRevision <= currentRevision) return;

    applyRemoteState(remoteState);
    if (practiceV2Runtime?.phase === "ready" && practiceV2Queue) {
      practiceV2Runtime = hydrateSharedPracticeV2Queue(practiceV2Runtime);
      persistPracticeV2Runtime();
    } else {
      reconcilePracticeV2RuntimeRevision();
    }
    setSavedStatus(lastServerSavedAt);
    render();
  } catch {
    // Keep the currently loaded state and any in-progress work on refresh failure.
  } finally {
    remoteStateRefreshInFlight = false;
  }
}

function canApplyHostedRefresh() {
  return isHostedAllowed && authoritativeStateLoaded && !sessionChanged && remoteSavePendingCount === 0
    && !["attempting", "grading", "reflecting", "saving"].includes(practiceV2Runtime?.phase)
    && !activeAttempt && !coldGradeDraft && !pendingNoteProblemId
    && ![els.problemDialog, els.backfillDialog, els.leetcodeImportDialog, els.practiceV2SkipDialog].some((dialog) => dialog?.open);
}

async function loadAppEnv({ requirePersonal = PERSONAL_SHELL } = {}) {
  const response = await fetch(API_ENV_URL, { cache: "no-store" });
  if (!response.ok) throw new Error("Environment unavailable");
  const env = await response.json();
  if (!env || typeof env.authRequired !== "boolean" || typeof env.isQa !== "boolean" ||
      !["local", "cloud"].includes(env.storageMode) ||
      (env.storageMode === "cloud") !== env.authRequired) throw new Error("Invalid environment");
  if (requirePersonal && env.env !== "personal") throw new Error("Personal tracker unavailable");
  if (env.env === "personal") {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!PERSONAL_SHELL || env.authRequired || env.isQa || !uuid.test(env.personalInstance) ||
        !uuid.test(env.personalProfile) || typeof env.personalCustomHome !== "boolean") {
      throw new Error("Invalid personal tracker environment");
    }
  }
  return normalizeAppEnv(env);
}

function normalizeAppEnv(env) {
  return {
    env: env?.env || "prod",
    isQa: Boolean(env?.isQa),
    authRequired: Boolean(env?.authRequired),
    storageMode: env?.storageMode || "local",
    personalInstance: env?.personalInstance,
    personalProfile: env?.personalProfile,
    personalCustomHome: env?.personalCustomHome,
    interviewerProviders: Array.isArray(env?.interviewerProviders) ? env.interviewerProviders.filter((name) => ["OpenAI", "OpenRouter", "DeepSeek"].includes(name)).sort() : [],
    localTrackerDownloadEnabled: env?.localTrackerDownloadEnabled === true,
    publicSignupEnabled: env?.authRequired === true && env?.publicSignupEnabled === true,
    accountDeletionEnabled: env?.authRequired === true && env?.accountDeletionEnabled === true,
    releaseNotes: env?.releaseNotes || null,
    pastReleaseNotes: Array.isArray(env?.pastReleaseNotes) ? env.pastReleaseNotes : [],
    features: {
      ...DEFAULT_FEATURES,
      ...(env?.features || {}),
    },
  };
}

function isFeatureEnabled(feature) {
  return Boolean(appEnv.features?.[feature]);
}

function canUseFriendPulse() {
  return isFeatureEnabled("friendPulse") && canUseLeaderboard();
}

function canUseLeetcodeImport() {
  return appEnv.authRequired && isFeatureEnabled("leetcodeImport");
}

// The scan needs a Chrome extension, which phones and tablets can't run.
function isPhoneOrTablet() {
  return Boolean(navigator.userAgentData?.mobile)
    || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

// Used for guidance only; an extension transfer is accepted independently of the browser label.
function leetcodeImportDeviceKind() {
  if (isPhoneOrTablet()) return "mobile";
  const ua = navigator.userAgent;
  return /(?:Chrome|Chromium)\//i.test(ua) && !/(?:Edg|OPR|Opera)\//i.test(ua) ? "chrome" : "other";
}

function isLeetcodeImportEntry(url = new URL(window.location.href)) {
  return url.searchParams.get("from") === "leetcode-import";
}

function hasLeetcodeImportSignIn() {
  try {
    return sessionStorage.getItem(LEETCODE_IMPORT_SIGN_IN_KEY) === "pending";
  } catch {
    return false;
  }
}

function resumeLeetcodeImportSignIn() {
  if (!appEnv.authRequired || !hasLeetcodeImportSignIn()) return;
  try {
    sessionStorage.removeItem(LEETCODE_IMPORT_SIGN_IN_KEY);
  } catch {
    // The same tab can still show the import instructions.
  }
  if (canUseLeetcodeImport() && ["/", "/index.html"].includes(window.location.pathname)) {
    window.history.replaceState({}, "", "/settings?from=leetcode-import");
  }
}

function canUsePhoneReminders() {
  return !isPersonalTracker() && isFeatureEnabled("phoneReminders");
}

function canUseRecoveryLane() {
  return isFeatureEnabled("recoveryLane");
}

async function loadSessionInfo() {
  if (!appEnv.authRequired) return { authRequired: false, authenticated: true, allowed: true, user: null };

  const response = await fetch("/api/me", { cache: "no-store" });
  if (!response.ok) throw new Error("Session unavailable");
  const info = await response.json();
  if (typeof info?.authenticated !== "boolean" || typeof info?.allowed !== "boolean") {
    throw new Error("Invalid session response");
  }
  return info;
}

function renderAuthState(sessionInfo) {
  document.querySelector("#bootFallback").hidden = true;
  const needsLogin = appEnv.authRequired && !sessionInfo.authenticated;
  const denied = appEnv.authRequired && sessionInfo.authenticated && !sessionInfo.allowed;
  const showApp = !needsLogin && !denied;

  renderWelcome(needsLogin);
  els.notInvitedView.hidden = !denied;
  if (els.deleteDeniedAccountBtn) els.deleteDeniedAccountBtn.hidden = !denied || !canDeleteHostedAccount();
  els.appTopbar.hidden = !showApp;
  if (els.workspaceHeading) els.workspaceHeading.hidden = !showApp;
  els.dashboardView.hidden = !showApp;
  if (els.libraryView) els.libraryView.hidden = true;
  els.diagnosticsView.hidden = true;
  if (els.leaderboardView) els.leaderboardView.hidden = true;
  if (els.pactsView) els.pactsView.hidden = true;
  els.dataManagementView.hidden = true;

  if (denied) {
    const email = sessionInfo.user?.email;
    document.querySelector("#notInvitedLabel").textContent = appEnv.isQa ? "QA preview" : appEnv.publicSignupEnabled ? "Account access" : "Private beta";
    document.querySelector("#notInvitedTitle").textContent = appEnv.publicSignupEnabled ? "We couldn’t open your account." : "This Google account needs an invitation.";
    els.notInvitedCopy.textContent = appEnv.publicSignupEnabled
      ? "Sign out and try again with a Google account that has a verified email."
      : `${email ? `You signed in as ${email}. ` : ""}Sign out and use the Google account that received your invitation.`;
  }

  if (els.accountMenu) {
    els.accountMenu.hidden = !appEnv.authRequired || !sessionInfo.user;
    els.accountLabel.textContent = sessionInfo.user?.email || "";
  }
  document.querySelectorAll("[data-hard-part-hint]").forEach((hint) => { hint.hidden = !isFeatureEnabled("followUpRules"); });
  if (els.leaderboardNavLink) els.leaderboardNavLink.hidden = !canShowLeaderboardTab() || !showApp;
  if (els.pactsNavLink) els.pactsNavLink.hidden = !canUseFriendPulse() || !showApp;
}

function renderWelcome(needsLogin) {
  // The landing page promises submitting from Solve only where the released extension can do it.
  const submits = isFeatureEnabled("extensionSubmitCopy");
  els.authView.querySelectorAll("[data-with-submit]").forEach((item) => { item.hidden = !submits; });
  els.authView.querySelectorAll("[data-without-submit]").forEach((item) => { item.hidden = submits; });
  els.authView.hidden = !needsLogin;
  if (!needsLogin) return;
  try {
    if (sessionStorage.getItem(ACCOUNT_DELETED_NOTICE_KEY) === "true") {
      sessionStorage.removeItem(ACCOUNT_DELETED_NOTICE_KEY);
      document.querySelector("#authAccountDeleted").hidden = false;
    }
  } catch {
    // The account is deleted even when browser storage is unavailable.
  }
  const inviteStatus = document.querySelector("#welcomeInviteStatus");
  inviteStatus.hidden = appEnv.publicSignupEnabled;
  inviteStatus.textContent = appEnv.isQa ? "QA preview · Invitation only" : "Private beta · Invitation only";
  const authResult = new URLSearchParams(window.location.search).get("auth");
  els.authFailureStatus.hidden = !["failed", "full"].includes(authResult);
  els.authFailureStatus.textContent = authResult === "full"
    ? "Solve isn’t taking new accounts right now. Please check back later. If you already have an account, sign in with the Google account you used before."
    : appEnv.publicSignupEnabled
    ? "We couldn’t sign you in. Try again in a few minutes, with a Google account that has a verified email."
    : "Sign-in could not be completed. Try again with the Google account that received your invitation.";
  const canImport = canUseLeetcodeImport();
  document.querySelector("#authLeetcodeImportHint").hidden = !canImport ||
    (!isLeetcodeImportEntry() && !hasLeetcodeImportSignIn());
  document.querySelector("#welcomeImport").hidden = !canImport;
  const useStore = !appEnv.isQa && isFeatureEnabled("leetcodeImportWebStore");
  document.querySelector("#welcomeImportStore").hidden = !useStore;
  document.querySelector("#welcomeImportQa").hidden = !appEnv.isQa;
  document.querySelector("#welcomeImportBeta").hidden = appEnv.isQa || useStore;
}

async function logout() {
  if (!appEnv.authRequired) return;
  try {
    const response = await trackerFetch("/auth/logout", { method: "POST" });
    if (!response.ok) throw new Error("Logout failed");
    window.location.href = "/index.html";
  } catch {
    if (!sessionChanged) window.alert("Could not sign out. Please try again.");
  }
}

function renderQaTools() {
  const showQa = appEnv.isQa && !appEnv.authRequired;
  if (els.qaTools) els.qaTools.hidden = !showQa;
  if (els.dashboardQaTools) els.dashboardQaTools.hidden = !showQa;
}

async function resetQaData() {
  if (!appEnv.isQa || blockTrackerMutationWhileSaving()) return;
  if (!window.confirm("Reset QA data back to the clean fixture?")) return;

  setSaveStatus("saving", "Resetting QA data...");

  try {
    const response = await trackerFetch(API_RESET_QA_URL, { method: "POST" });
    if (!response.ok) throw new Error("QA reset failed");
    const state = await response.json();
    applyRemoteState(state);
    skippedDailyPicks = { review: new Set(), new: new Set() };
    clearColdWorkflowSession();
    clearPracticeV2Runtime();
    setSavedStatus(lastServerSavedAt);
    render();
  } catch {
    setSaveStatus("warning", "QA reset failed. Check the local server.");
  }
}

function saveRemoteState() {
  if (!authoritativeStateLoaded || sessionChanged) return Promise.resolve({ ok: false, conflict: false, revision: currentRevision });
  const stateSnapshot = buildTrackerStatePayload({ savedAt: new Date().toISOString() });
  return enqueueRemoteSave(() => performRemoteStateSave(stateSnapshot));
}

function enqueueRemoteSave(write) {
  remoteSavePendingCount += 1;
  const operation = remoteSaveTail
    .then(write)
    .finally(() => {
      remoteSavePendingCount = Math.max(0, remoteSavePendingCount - 1);
    });
  remoteSaveTail = operation.then(() => undefined, () => undefined);
  return operation;
}

// A write can reach the server while its reply gets lost. Every save carries its
// own id, so the app can ask the server whether that write is the one it holds.
// The wait covers the upload too, so a big save gets longer, down to about 20 KB a second.
const SAVE_REPLY_TIMEOUT_MS = 60000;
const saveReplyTimeout = (body) => AbortSignal.timeout(SAVE_REPLY_TIMEOUT_MS + body.length / 20);
const LOST_REPLY_CHECK_TIMEOUT_MS = 15000;
const unconfirmedSaves = new Map(); // save id -> the revision it was sent on
const unconfirmedQueues = new Map(); // queue updatedAt -> the revision it was sent on

function forgetUnconfirmedSaves() {
  unconfirmedSaves.clear();
  unconfirmedQueues.clear();
}

// True only when nothing else was written after the unconfirmed save.
function holdsUnconfirmedSave(remoteState) {
  const revision = Number(remoteState?.revision || 0);
  return revision === unconfirmedSaves.get(remoteState?.lastSaveId) + 1
    || revision === unconfirmedQueues.get(remoteState?.practiceV2Queue?.updatedAt) + 1;
}

function saveFailureText(saveResult, failed) {
  return saveResult?.unconfirmed
    ? "We couldn’t confirm that this was saved. Check your connection, then try again, or reload to see what was saved."
    : failed;
}

async function readStateAfterLostReply() {
  try {
    return await loadRemoteState({ signal: AbortSignal.timeout(LOST_REPLY_CHECK_TIMEOUT_MS) });
  } catch {
    return null;
  }
}

function isAbandonedRequest(error) {
  return isPageUnloading || error?.name === "AbortError" || sessionChanged;
}

async function postTrackerState(stateSnapshot) {
  const lastSaveId = crypto.randomUUID();
  const revision = currentRevision;
  const body = JSON.stringify({ ...stateSnapshot, savedAt: new Date().toISOString(), revision, lastSaveId });
  try {
    const response = await trackerFetch(API_STATE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: saveReplyTimeout(body),
    });
    if (response.status === 409) return { conflict: true };
    if (response.status === 413) return { tooLarge: true };
    if (!response.ok) throw new Error("Save failed");
    return { saved: await response.json() };
  } catch (error) {
    if (isAbandonedRequest(error)) throw error;
    unconfirmedSaves.set(lastSaveId, revision);
    const remoteState = await readStateAfterLostReply();
    if (isAbandonedRequest()) throw error;
    if (!remoteState) return { unconfirmed: true };
    if (remoteState.lastSaveId === lastSaveId && holdsUnconfirmedSave(remoteState)) {
      return { saved: { revision: remoteState.revision, savedAt: remoteState.savedAt } };
    }
    // A request that timed out can still reach the server after this check.
    if (Number(remoteState.revision || 0) === revision) return error?.name === "TimeoutError" ? { unconfirmed: true } : { failed: true };
    return holdsUnconfirmedSave(remoteState) ? { failed: true } : { conflict: true };
  }
}

async function performRemoteStateSave(stateSnapshot, onImportSaved = null) {
  setSaveStatus("saving", appEnv.authRequired ? "Saving to your cloud account..." : "Saving to local file...");
  try {
    let outcome = await postTrackerState(stateSnapshot);
    if (outcome.conflict && (unconfirmedSaves.size || unconfirmedQueues.size)) {
      // The newer data may be this tab's own earlier save. That save was reported
      // as unconfirmed and undone here, so this one takes its place.
      const remoteState = await readStateAfterLostReply();
      if (isAbandonedRequest()) throw new Error("Session changed");
      if (!remoteState) {
        outcome = { unconfirmed: true };
      } else if (holdsUnconfirmedSave(remoteState)) {
        const revision = currentRevision;
        currentRevision = Number(remoteState.revision);
        try {
          outcome = await postTrackerState(stateSnapshot);
        } finally {
          // This page never loaded that newer revision, so it only counts once the replacement is saved.
          if (!outcome.saved) currentRevision = revision;
        }
      }
    }
    if (outcome.conflict) {
      setSaveStatus("warning", "Another tab or device saved newer tracker data. Reload before saving again.");
      return { ok: false, conflict: true, revision: currentRevision };
    }
    if (outcome.tooLarge) {
      setSaveStatus("warning", "This save exceeds the tracker’s size limit.");
      return { ok: false, tooLarge: true, revision: currentRevision };
    }
    if (outcome.unconfirmed) {
      setSaveStatus("warning", isPersonalTracker()
        ? "Couldn’t confirm this save. Check that the local tracker is running, then try again. It won’t be saved twice."
        : "Couldn’t confirm this save. Check your connection, then try again. It won’t be saved twice.");
      return { ok: false, conflict: false, unconfirmed: true, revision: currentRevision };
    }
    if (outcome.failed) throw new Error("Save failed");

    const result = outcome.saved;
    forgetUnconfirmedSaves();
    lastServerSavedAt = result.savedAt || new Date().toISOString();
    const wasCurrent = !isPracticeV2RuntimeStale();
    currentRevision = Number(result.revision || currentRevision);
    setSavedStatus(lastServerSavedAt);
    if (onImportSaved) {
      onImportSaved(wasCurrent);
    } else if (practiceV2QueueSyncInFlight && practiceV2Runtime?.phase === "ready") {
      practiceV2Runtime.expectedRevision = currentRevision;
      practiceV2Runtime.staleRevision = false;
    } else {
      reconcilePracticeV2RuntimeRevision();
    }
    if (practiceV2Runtime?.phase === "ready") renderPracticeV2();
    if (canUseFriendPulse()) loadFriendPulseData().then(renderFriendPulse);
    return { ok: true, revision: currentRevision, savedAt: lastServerSavedAt };
  } catch (error) {
    if (isPageUnloading || error?.name === "AbortError") {
      return { ok: false, conflict: false, aborted: true, revision: currentRevision };
    }
    if (sessionChanged && isPersonalTracker()) {
      return { ok: false, conflict: false, aborted: true, revision: currentRevision };
    }
    setSaveStatus(
      "warning",
      isPersonalTracker()
        ? "Save failed. Check that the local tracker is running and retry."
        : appEnv.authRequired ? "Cloud save failed. Your account was not updated." : "Local file save failed. The change was not kept.",
    );
    console.warn("Could not save tracker data to the server.");
    return { ok: false, conflict: false, aborted: false, revision: currentRevision };
  }
}

function setSaveStatus(status, message, { label = message, savedAt = "" } = {}) {
  if (!els.saveStatus) return;
  els.saveStatus.dataset.status = status;
  els.saveStatus.title = label !== message ? message : "";
  els.saveStatusLabel.textContent = label;
  els.saveStatusTime.hidden = !savedAt;
  els.saveStatusTime.dateTime = savedAt;
  els.saveStatusTime.textContent = savedAt ? formatDateTime(savedAt) : "";
  if (isPersonalTracker() && els.personalSaveStatus) els.personalSaveStatus.textContent = message;
}

function setSavedStatus(savedAt, ready = false) {
  const target = isPersonalTracker() ? "on this device" : appEnv.authRequired ? "to your cloud account" : "to local file";
  const labelTarget = isPersonalTracker() ? "on device" : appEnv.authRequired ? "to cloud" : "to file";
  const label = ready ? `Ready to save ${labelTarget}` : `Saved ${labelTarget}`;
  const timestamp = savedAt ? formatDateTime(savedAt) : "";
  const message = ready
    ? `Ready to save ${target}.`
    : `Saved ${target}${timestamp ? `${isPersonalTracker() ? " · " : " - last saved "}${timestamp}` : "."}`;
  setSaveStatus("saved", message, { label, savedAt });
}

function navigateToRoute(route) {
  let targetRoute = route;
  if (route === "pacts" && !canUseFriendPulse()) targetRoute = "dashboard";
  if (route === "leaderboard" && !canShowLeaderboardTab()) targetRoute = "dashboard";
  const paths = {
    dashboard: "/index.html",
    library: "/library",
    diagnostics: "/memory",
    leaderboard: "/leaderboard",
    pacts: "/pacts",
    data: "/settings",
    changelog: "/changelog",
  };
  const path = paths[targetRoute] || paths.dashboard;
  const changed = window.location.pathname !== path;
  if (changed) window.history.pushState({}, "", path);
  renderAppRoute();
  if (changed && targetRoute === "changelog") els.workspaceTitle?.focus({ preventScroll: true });
  if (changed) window.scrollTo(0, 0);
}

function getCurrentRoute() {
  const route = window.location.pathname.replace(/\/$/, "");
  if (route === "/leaderboard") return canShowLeaderboardTab() ? "leaderboard" : "dashboard";
  if (route === "/pacts") return canUseFriendPulse() ? "pacts" : "dashboard";
  if (route === "/library") return "library";
  if (route === "/changelog") return "changelog";
  if (route === "/diagnostics" || route === "/memory") return "diagnostics";
  return route === "/data-management" || route === "/settings" ? "data" : "dashboard";
}

function renderAppRoute() {
  if (PERSONAL_SHELL && (!authoritativeStateLoaded || sessionChanged)) return;
  if (appEnv.authRequired && !isHostedAllowed) return;
  if (els.accountPopover?.matches(":popover-open")) els.accountPopover.hidePopover();
  if (window.location.pathname === "/leaderboard" && !canShowLeaderboardTab()) {
    window.history.replaceState({}, "", "/index.html");
  }
  if (window.location.pathname === "/pacts" && !canUseFriendPulse()) {
    window.history.replaceState({}, "", "/index.html");
  }
  const route = getCurrentRoute();
  const isChangelogRoute = route === "changelog";
  const activeNav = [...routeLinks].find((link) => link.dataset.route === route);
  if (els.workspaceTitle) els.workspaceTitle.textContent = isChangelogRoute ? "Changelog" : activeNav?.querySelector(".nav-label")?.textContent || "Practice";
  if (els.practiceDate) {
    els.practiceDate.hidden = route !== "dashboard";
    els.practiceDate.textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  }
  const isLibraryRoute = route === "library";
  const isDataRoute = route === "data";
  const isDiagnosticsRoute = route === "diagnostics";
  const isLeaderboardRoute = route === "leaderboard";
  const isPactsRoute = route === "pacts";

  els.dashboardView.hidden = route !== "dashboard";
  if (els.libraryView) els.libraryView.hidden = !isLibraryRoute;
  els.diagnosticsView.hidden = !isDiagnosticsRoute;
  if (els.leaderboardView) els.leaderboardView.hidden = !isLeaderboardRoute;
  if (els.pactsView) els.pactsView.hidden = !isPactsRoute;
  els.dataManagementView.hidden = !isDataRoute;
  if (isDataRoute) markReminderNudgeSeen();
  if (els.changelogView) els.changelogView.hidden = !isChangelogRoute;
  if (isLeaderboardRoute || isPactsRoute) {
    const loaders = [loadLeaderboardData()];
    if (canUseFriendPulse()) loaders.push(loadFriendPulseData());
    Promise.all(loaders).then(() => {
      renderLeaderboard();
      renderFriendPulse();
      renderFriendPactManager();
    });
  }

  routeLinks.forEach((link) => {
    const isActive = link.dataset.route === route;
    link.classList.toggle("active", isActive);
    if (isActive) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });
  if (activeNav) {
    requestAnimationFrame(() => {
      activeNav.scrollIntoView({ block: "nearest", inline: "center" });
    });
  }
  if (isLibraryRoute) renderLibrary();
  if (isDataRoute) {
    updateLeetcodeImportStatus();
    syncLeaderboardTabPreference();
    renderSetupGoal();
  }
  if (isChangelogRoute && els.changelogView) renderChangelog();
  if (route === "dashboard") {
    if (!isFeatureEnabled("practiceV2")) {
      if (coldGradeDraft) resumeColdGradeDraft();
      else resumePendingColdBenchmark();
    }
    maybeShowReleaseNotes();
    maybeShowNewUserSetup();
    maybeShowImportTour();
  }
}

function releaseNotesStorageKey() {
  return `${SEEN_RELEASE_NOTES_KEY}.${coldWorkflowOwner()}.${appEnv.releaseNotes.id}`;
}

function maybeShowReleaseNotes() {
  if (!pendingReleaseNotes || !appEnv.releaseNotes?.id || !authoritativeStateLoaded || sessionChanged ||
      getCurrentRoute() !== "dashboard" || els.dashboardView.hidden ||
      !isHostedAllowed || isLeetcodeImportEntry() || hasLeetcodeImportSignIn() ||
      pendingNoteProblemId || activeAttempt || coldGradeDraft || practiceV2FamiliarMutationInFlight ||
      (isFeatureEnabled("practiceV2") && practiceV2Runtime?.phase !== "ready")) return;
  const key = releaseNotesStorageKey();
  if (dismissedReleaseNotes.has(key) || loadJson(key, false)) pendingReleaseNotes = false;
  else openReleaseNotes();
}

function openReleaseNotes() {
  const release = appEnv.releaseNotes;
  if (!els.releaseNotesDialog || !release?.id || !release.updates?.length || document.querySelector("dialog[open]")) return;
  els.releaseNotesLabel.textContent = release.label;
  const plan = release.highlights ? currentPlanSummary() : null;
  if (els.releaseNotesSummary) {
    const personal = plan ? ` Your review queue drops from ${plan.oldDue} to ${plan.dueToday}.` : "";
    els.releaseNotesSummary.textContent = release.summary ? `${release.summary}${personal}` : "";
    els.releaseNotesSummary.hidden = !release.summary;
  }
  if (els.releaseNotesChangelogLink) {
    const explainsWhy = Boolean(release.story || release.updates.some((update) => update.why));
    els.releaseNotesChangelogLink.textContent = release.highlights
      ? "See what this means for you"
      : explainsWhy ? "Why we changed this" : "View changelog";
  }
  els.releaseNotesUpdates.replaceChildren(...(release.highlights ? buildReleaseHighlights(release) : buildReleaseUpdates(release)));
  els.releaseNotesDialog.showModal();
}

function buildReleaseHighlights(release) {
  const items = release.highlights.map((text) => {
    const item = document.createElement("li");
    item.className = "release-highlight";
    const body = document.createElement("p");
    body.textContent = text;
    item.append(body);
    return item;
  });
  if (release.reassurance) {
    const item = document.createElement("li");
    item.className = "release-highlight release-highlight-quiet";
    const body = document.createElement("p");
    body.textContent = release.reassurance;
    item.append(body);
    items.push(item);
  }
  return items;
}

function buildReleaseUpdates(release, { withWhy = false } = {}) {
  return release.updates.map(({ area, title, description, why }) => {
    const item = document.createElement("li");
    const label = document.createElement("p");
    const content = document.createElement("div");
    const heading = document.createElement("h3");
    const detail = document.createElement("p");
    label.textContent = area;
    heading.textContent = title;
    detail.textContent = description;
    content.append(heading, detail);
    if (withWhy && why) {
      const reason = document.createElement("p");
      reason.className = "release-update-why";
      const lead = document.createElement("strong");
      lead.textContent = "Why: ";
      reason.append(lead, why);
      content.append(reason);
    }
    item.append(label, content);
    return item;
  });
}

function formatPlanDate(isoDate) {
  if (!isoDate) return "";
  const date = new Date(`${isoDate}T12:00:00`);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

// The learner's own queue before and after the change, or null when the history is too short.
function currentPlanSummary() {
  if (!isFeatureEnabled("recommendationV4") || !PRACTICE_V2_ENGINE?.v4PlanSummary) return null;
  try {
    return PRACTICE_V2_ENGINE.v4PlanSummary({
      state: buildTrackerStatePayload({}, { includeImportHistory: false }),
      catalog: practiceV2Catalog(),
      studyListScope: practiceScopeValue(),
      today: toIsoDate(new Date()),
      now: new Date().toISOString(),
    });
  } catch {
    return null;
  }
}

// "For you": a hero number, a few plain lines and the before/after chart. Learners with a short
// history see the simulated example instead.
function buildForYouCard(release) {
  const plan = currentPlanSummary();
  const card = document.createElement("section");
  card.className = "release-for-you";
  const title = document.createElement("h3");
  title.textContent = plan ? "What this means for you" : "What this means for a learner like you";
  card.append(title);
  const add = (text, className = "") => {
    const line = document.createElement("p");
    if (className) line.className = className;
    line.textContent = text;
    card.append(line);
  };
  if (!plan) {
    if (release.firstWeek) add("Once you've practiced a few weeks, this shows your own numbers.", "release-for-you-muted");
    if (release.story?.defaultProjection) card.append(buildRulesComparisonChart(release.story.defaultProjection));
    return card;
  }
  const hero = document.createElement("div");
  hero.className = "release-hero";
  const value = document.createElement("p");
  value.className = "release-hero-value";
  value.textContent = `${plan.oldDue} → ${plan.dueToday}`;
  const label = document.createElement("p");
  label.className = "release-hero-label";
  label.textContent = "reviews due today, before vs now";
  hero.append(value, label);
  card.append(hero);
  const lanes = [
    [plan.byLane.repair, "redos after a miss"],
    [plan.byLane.drill, "short building-block problems"],
    [plan.byLane.stubborn, "problems that keep beating you"],
    [plan.byLane.goal, "approach goals"],
    [plan.byLane.long, "check-ins on solved problems"],
  ].filter(([count]) => count > 0).map(([count, text]) => `${count} ${text}`);
  if (lanes.length) add(`Your ${plan.dueToday}: ${lanes.join(", ")}.`);
  if (plan.spreadCount) {
    add(`${plan.spreadCount} older solves were due for a check-in. They come back a few at a time over ${plan.spreadWeeks} weeks.`);
  }
  const [current] = plan.projections;
  const paceText = `${plan.pace} a day`;
  add(current.clearDate
    ? `At ${paceText}${plan.recentReps ? " (your recent pace)" : ""}: about ${current.newPerWeekNow} new problems a week now, ${current.newPerWeekLater} a week once fewer than 10 reviews wait (around ${formatPlanDate(current.clearDate)}).`
    : `At ${paceText}: about ${current.newPerWeekNow} new problems a week, with reviews taking most of your time for now.`);
  if (release.firstWeek) add(release.firstWeek, "release-for-you-muted");
  const paceLabel = (repsPerDay) => `${repsPerDay} a day`;
  card.append(buildRulesComparisonChart({
    caption: "Rough projection from your own history, assuming a steady pace and reviews that go cleanly. New misses add reviews.",
    metrics: plan.projections.map((projection, index) => ({
      id: `pace-${index}`,
      label: index || !plan.recentReps ? `At ${paceLabel(projection.repsPerDay)}` : `Your pace (${paceLabel(projection.repsPerDay)})`,
      title: `Reviews waiting each week at ${paceLabel(projection.repsPerDay)}`,
      yLabel: "Reviews waiting",
      old: projection.oldWeekly.map((point) => point.waiting),
      new: projection.weekly.map((point) => point.waiting),
      note: "Before, every problem you'd done sat on a short timer, so the pile started much higher.",
    })),
  }));
  return card;
}

// A small two-line chart, old rules vs new, with metric tabs, a Before/After/Both switch,
// a hover readout and a table view.
function buildRulesComparisonChart({ caption, metrics, xLabel = "Week" }) {
  const wrap = document.createElement("figure");
  wrap.className = "rules-chart";
  const controls = document.createElement("div");
  controls.className = "rules-chart-controls";
  const metricGroup = document.createElement("div");
  metricGroup.className = "rules-chart-tabs";
  metricGroup.setAttribute("role", "group");
  metricGroup.setAttribute("aria-label", "What to show");
  const viewGroup = document.createElement("div");
  viewGroup.className = "rules-chart-tabs";
  viewGroup.setAttribute("role", "group");
  viewGroup.setAttribute("aria-label", "Before or after");
  controls.append(metricGroup, viewGroup);
  const svgNs = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNs, "svg");
  // Narrow screens get a narrower drawing so text stays readable instead of shrinking.
  const viewWidth = window.innerWidth < 600 ? 360 : 600;
  svg.setAttribute("viewBox", `0 0 ${viewWidth} 230`);
  svg.setAttribute("class", "rules-chart-svg");
  svg.setAttribute("role", "img");
  const readout = document.createElement("p");
  readout.className = "rules-chart-readout";
  readout.setAttribute("aria-live", "polite");
  const note = document.createElement("p");
  note.className = "rules-chart-note";
  const tableWrap = document.createElement("details");
  tableWrap.className = "rules-chart-table";
  const summary = document.createElement("summary");
  summary.textContent = "Show as a table";
  const table = document.createElement("table");
  tableWrap.append(summary, table);
  const figcaption = document.createElement("figcaption");
  figcaption.textContent = caption;
  const chartTitle = document.createElement("p");
  chartTitle.className = "rules-chart-title";
  const legend = document.createElement("p");
  legend.className = "rules-chart-legend";
  legend.innerHTML = '<span class="rules-chart-key rules-chart-key-old"></span>Before: every problem you\'ve done came back on its own timer' +
    '<br><span class="rules-chart-key rules-chart-key-new"></span>Now: new problems by topic, with redos only where they help';
  wrap.append(controls, chartTitle, legend, svg, readout, note, tableWrap, figcaption);

  let metric = metrics[0];
  let view = "both";
  const views = [["before", "Before"], ["after", "Now"], ["both", "Compare"]];
  const pad = { left: 52, right: 96, top: 14, bottom: 30 };
  const width = viewWidth - pad.left - pad.right;
  const height = 230 - pad.top - pad.bottom;
  const el = (name, attrs = {}, text = "") => {
    const node = document.createElementNS(svgNs, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text) node.textContent = text;
    return node;
  };
  const describe = (index) => {
    const parts = [];
    if (view !== "after") parts.push(`before ${metric.old[index]}`);
    if (view !== "before") parts.push(`now ${metric.new[index]}`);
    return `${index ? `${xLabel} ${index}` : "Today"}, ${metric.yLabel.toLowerCase()}: ${parts.join(", ")}`;
  };
  function render() {
    const count = metric.old.length;
    const max = Math.max(1, ...metric.old, ...metric.new);
    const niceMax = Math.ceil(max / 5) * 5;
    const x = (index) => pad.left + (index / (count - 1)) * width;
    const y = (value) => pad.top + height - (value / niceMax) * height;
    svg.replaceChildren();
    svg.setAttribute("aria-label", `${metric.yLabel}: before ends at ${metric.old.at(-1)}, now at ${metric.new.at(-1)}`);
    chartTitle.textContent = metric.title || metric.label;
    const yTitle = el("text", { x: 0, y: 0, class: "rules-chart-ytitle", "text-anchor": "middle",
      transform: `translate(12 ${pad.top + height / 2}) rotate(-90)` }, metric.yLabel);
    for (const tick of [0, niceMax / 2, niceMax]) {
      svg.append(el("line", { x1: pad.left, x2: pad.left + width, y1: y(tick), y2: y(tick), class: "rules-chart-grid" }));
      svg.append(el("text", { x: pad.left - 6, y: y(tick) + 4, "text-anchor": "end", class: "rules-chart-axis" }, String(Math.round(tick))));
    }
    svg.append(yTitle);
    const step = viewWidth < 600 ? (count > 10 ? 8 : 4) : (count > 10 ? 4 : 2);
    for (let index = 0; index < count; index += step) {
      svg.append(el("text", { x: x(index), y: pad.top + height + 18, "text-anchor": "middle", class: "rules-chart-axis" }, index ? `${xLabel} ${index}` : "Today"));
    }
    const series = [
      ["old", "Before", metric.old, view !== "after"],
      ["new", "Now", metric.new, view !== "before"],
    ];
    const labelYs = [];
    for (const [key, label, values, shown] of series) {
      if (!shown) continue;
      const path = values.map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
      svg.append(el("path", { d: path, class: `rules-chart-line rules-chart-${key}` }));
      let labelY = y(values.at(-1)) + 4;
      // Keep end labels apart, nudging upward so they never sit on the x-axis labels.
      for (const other of labelYs) if (Math.abs(other - labelY) < 14) labelY = other - 14;
      labelYs.push(labelY);
      svg.append(el("text", { x: x(count - 1) + 8, y: labelY, class: `rules-chart-label rules-chart-label-${key}` }, `${label} ${values.at(-1)}`));
    }
    const cursor = el("line", { y1: pad.top, y2: pad.top + height, class: "rules-chart-cursor", visibility: "hidden" });
    svg.append(cursor);
    const dots = series.filter(([, , , shown]) => shown).map(([key]) => {
      const dot = el("circle", { r: 4.5, class: `rules-chart-dot rules-chart-${key}`, visibility: "hidden" });
      svg.append(dot);
      return [key, dot];
    });
    const hit = el("rect", { x: pad.left - 10, y: pad.top, width: width + 20, height, fill: "transparent" });
    svg.append(hit);
    const show = (index) => {
      cursor.setAttribute("x1", x(index));
      cursor.setAttribute("x2", x(index));
      cursor.setAttribute("visibility", "visible");
      for (const [key, dot] of dots) {
        dot.setAttribute("cx", x(index));
        dot.setAttribute("cy", y(metric[key][index]));
        dot.setAttribute("visibility", "visible");
      }
      readout.textContent = describe(index);
    };
    hit.addEventListener("pointermove", (event) => {
      const box = svg.getBoundingClientRect();
      const local = ((event.clientX - box.left) / box.width) * viewWidth;
      show(Math.max(0, Math.min(count - 1, Math.round(((local - pad.left) / width) * (count - 1)))));
    });
    hit.addEventListener("pointerleave", () => {
      cursor.setAttribute("visibility", "hidden");
      for (const [, dot] of dots) dot.setAttribute("visibility", "hidden");
      readout.textContent = describe(count - 1);
    });
    readout.textContent = describe(count - 1);
    note.textContent = metric.note || "";
    note.hidden = !metric.note;
    const head = `<tr><th scope="col">${xLabel}</th><th scope="col">Before</th><th scope="col">Now</th></tr>`;
    table.innerHTML = head + metric.old.map((value, index) =>
      `<tr><th scope="row">${index || "Today"}</th><td>${value}</td><td>${metric.new[index]}</td></tr>`).join("");
    for (const button of metricGroup.children) button.setAttribute("aria-pressed", String(button.dataset.id === metric.id));
    for (const button of viewGroup.children) button.setAttribute("aria-pressed", String(button.dataset.id === view));
  }
  for (const item of metrics) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "rules-chart-tab";
    button.dataset.id = item.id;
    button.textContent = item.label;
    button.addEventListener("click", () => { metric = item; render(); });
    metricGroup.append(button);
  }
  if (metrics.length < 2) metricGroup.hidden = true;
  for (const [id, label] of views) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "rules-chart-tab";
    button.dataset.id = id;
    button.textContent = label;
    button.addEventListener("click", () => { view = id; render(); });
    viewGroup.append(button);
  }
  render();
  return wrap;
}

function buildReleaseChanges(release) {
  const section = document.createElement("section");
  section.className = "release-changes";
  const title = document.createElement("h3");
  title.textContent = "What happens when you practice";
  const list = document.createElement("dl");
  list.className = "release-changes-list";
  for (const change of release.changes) {
    const row = document.createElement("div");
    const you = document.createElement("dt");
    you.textContent = change.you;
    const next = document.createElement("dd");
    next.textContent = change.next;
    row.append(you, next);
    list.append(row);
  }
  section.append(title, list);
  return section;
}

function buildFold(summaryText, ...children) {
  const fold = document.createElement("details");
  fold.className = "release-fold";
  const summary = document.createElement("summary");
  summary.textContent = summaryText;
  fold.append(summary, ...children);
  return fold;
}

function buildReleaseStory(story) {
  const section = document.createElement("div");
  section.className = "release-story";
  for (const part of story.sections || []) {
    const block = document.createElement("div");
    block.className = "release-story-part";
    const label = document.createElement("h4");
    label.textContent = part.title;
    const body = document.createElement("p");
    body.textContent = part.body;
    block.append(label, body);
    section.append(block);
  }
  if (story.stats?.length) {
    const stats = document.createElement("dl");
    stats.className = "release-story-stats";
    for (const stat of story.stats) {
      const item = document.createElement("div");
      const value = document.createElement("dt");
      value.textContent = stat.value;
      const label = document.createElement("dd");
      label.textContent = stat.label;
      item.append(value, label);
      stats.append(item);
    }
    section.append(stats);
  }
  if (story.sources) {
    const sources = document.createElement("p");
    sources.className = "release-story-sources";
    sources.textContent = `Research: ${story.sources}`;
    section.append(sources);
  }
  return section;
}

function buildReleaseHeader(release) {
  const header = document.createElement("header");
  header.className = "changelog-release-head";
  if (release.date || release.tag) {
    const meta = document.createElement("p");
    meta.className = "changelog-release-meta";
    if (release.tag) {
      const tag = document.createElement("span");
      tag.className = "changelog-release-tag";
      tag.textContent = release.tag;
      meta.append(tag);
    }
    if (release.date) meta.append(release.date);
    header.append(meta);
  }
  const heading = document.createElement("h2");
  heading.textContent = release.label;
  header.append(heading);
  if (release.summary && release.highlights) {
    const summary = document.createElement("p");
    summary.className = "changelog-release-summary";
    summary.textContent = release.summary;
    header.append(summary);
  }
  return header;
}

function renderChangelog() {
  const releases = [appEnv.releaseNotes, ...(appEnv.pastReleaseNotes || [])].filter((release) => release?.updates?.length);
  if (!releases.length) {
    els.changelogView.textContent = "No release notes yet.";
    return;
  }
  els.changelogView.replaceChildren(...releases.map((release) => {
    const card = document.createElement("article");
    card.className = "panel changelog-release";
    const updates = document.createElement("ul");
    updates.className = "release-notes-updates";
    updates.setAttribute("role", "list");
    updates.append(...buildReleaseUpdates(release, { withWhy: true }));
    card.append(buildReleaseHeader(release));
    if (!release.highlights) {
      // Older releases: the update list as before.
      card.append(updates);
      return card;
    }
    const body = document.createElement("div");
    body.className = "changelog-release-body";
    if (release.story?.personal) body.append(buildForYouCard(release));
    if (release.changes?.length) body.append(buildReleaseChanges(release));
    if (release.reassurance) {
      const note = document.createElement("p");
      note.className = "release-reassurance";
      note.textContent = release.reassurance;
      body.append(note);
    }
    if (release.story) body.append(buildFold(release.story.heading || "Why we changed it", buildReleaseStory(release.story)));
    updates.classList.add("release-details-list");
    body.append(buildFold("All the details", updates));
    card.append(body);
    return card;
  }));
}

function rememberReleaseNotes() {
  if (hostedAccountDeleted) return;
  pendingReleaseNotes = false;
  const key = releaseNotesStorageKey();
  dismissedReleaseNotes.add(key);
  try {
    localStorage.setItem(key, "true");
  } catch {
    // The dialog can still be dismissed when browser storage is unavailable.
  }
}

function renderDataManagementInfo() {
  if (isPersonalTracker() && els.personalProfileLocation) {
    els.personalProfileLocation.textContent = appEnv.personalCustomHome ? "$DSA_TRACKER_HOME" : "~/.dsa-tracker";
  }
  renderLeetcodePremiumSetting();
  if (els.localTrackerDownload) els.localTrackerDownload.hidden = !canDownloadLocalTracker();
  if (els.accountPrivacyCard) els.accountPrivacyCard.hidden = !canDeleteHostedAccount();
  if (els.releaseNotesBtn) els.releaseNotesBtn.hidden = !appEnv.releaseNotes?.id;
  // File locations only help people who run the server themselves.
  document.querySelector("#serverStorageCard").hidden = Boolean(appEnv.authRequired);
  if (els.dataEnvLabel) els.dataEnvLabel.textContent = appEnv.isQa ? "QA" : "Production";
  if (els.dataStateFile) {
    els.dataStateFile.textContent = appEnv.isQa ? "data/qa-tracker-state.json" : "data/tracker-state.json";
  }
  if (els.dataBackupDir) {
    els.dataBackupDir.textContent = appEnv.isQa ? "data/qa-backups/" : "data/backups/";
  }
  renderLeetcodeImportControls();
}

function renderLeetcodeImportControls() {
  if (els.leetcodeImportCard) {
    els.leetcodeImportCard.hidden = !canUseLeetcodeImport();
    els.leetcodeImportCard.dataset.ready = String(authoritativeStateLoaded && !sessionChanged);
  }
  updateLeetcodeImportStatus();
}

async function loadLeaderboardProfile() {
  if (!canUseLeaderboard()) return;

  try {
    const response = await trackerFetch(API_SOCIAL_PROFILE_URL, { cache: "no-store" });
    if (!response.ok) throw new Error("Leaderboard profile unavailable");
    leaderboardProfile = normalizeSocialProfile(await response.json());
  } catch {
    leaderboardProfile = normalizeSocialProfile({});
  }
}

async function loadFriendPulseData() {
  if (!canUseFriendPulse()) {
    friendPulseData = {
      profile: leaderboardProfile,
      currentUser: { completedToday: false, pactsOptedIn: false },
      incoming: [],
      outgoing: [],
      pacts: [],
      incomingCount: 0,
    };
    return;
  }

  try {
    const response = await trackerFetch(API_FRIEND_PULSE_URL, { cache: "no-store" });
    if (!response.ok) throw new Error("Friend Pulse unavailable");
    friendPulseData = await response.json();
  } catch {
    friendPulseData = {
      profile: leaderboardProfile,
      currentUser: { completedToday: false, pactsOptedIn: false },
      incoming: [],
      outgoing: [],
      pacts: [],
      incomingCount: 0,
    };
  }
}

async function loadLeaderboardData() {
  if (!canUseLeaderboard()) return;

  try {
    const response = await trackerFetch(API_LEADERBOARD_URL, { cache: "no-store" });
    if (!response.ok) throw new Error("Leaderboard unavailable");
    leaderboardData = await response.json();
  } catch {
    leaderboardData = { rows: [], weekStart: "", today: "" };
  }
}

async function saveLeaderboardProfile() {
  if (!canUseLeaderboard()) return;
  const displayName = (
    els.leaderboardDisplayNameInput?.value ||
    els.pactDisplayNameInput?.value ||
    leaderboardProfile.displayName ||
    ""
  ).trim();
  const handle = canUseFriendPulse()
    ? normalizeClientHandle(els.socialHandleInput?.value || "")
    : leaderboardProfile.handle || "";
  const leaderboardOptedIn = Boolean(els.leaderboardOptInInput?.checked);
  const pactsOptedIn = canUseFriendPulse()
    ? Boolean(els.pactsOptInInput?.checked)
    : Boolean(leaderboardProfile.pactsOptedIn);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  const shouldValidatePactProfile = canUseFriendPulse() && pactsOptedIn;

  if ((leaderboardOptedIn || shouldValidatePactProfile) && displayName.length < 2) {
    setSocialProfileHelp("Choose a display name before opting in.");
    return;
  }

  if (shouldValidatePactProfile && !/^[a-z]{3,24}$/.test(handle)) {
    setSocialProfileHelp("Choose a handle with 3-24 letters only before enabling pacts.");
    return;
  }

  try {
    setSocialSaveButtons("Saving...", true);
    const payload = { displayName, leaderboardOptedIn, timezone };
    if (canUseFriendPulse()) {
      payload.handle = handle;
      payload.pactsOptedIn = pactsOptedIn;
    }
    const response = await trackerFetch(API_SOCIAL_PROFILE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error || `Profile save failed (${response.status})`);
    leaderboardProfile = normalizeSocialProfile(result);
    setSocialProfileHelp(canUseFriendPulse()
      ? leaderboardProfile.pactsOptedIn
        ? "Daily pacts are on. Friends can see whether you showed up today."
        : "Daily pacts let people find your @handle and see whether you showed up today."
      : "Leaderboard preferences saved. Only aggregate practice stats are shared when you opt in.");
    if (els.leaderboardOptInHelp) {
      els.leaderboardOptInHelp.textContent = leaderboardProfile.leaderboardOptedIn
        ? "Leaderboard is on. Your aggregate practice stats are visible."
        : "Leaderboard is off. Your aggregate practice stats are hidden.";
    }
    setSocialSaveButtons("Saved", false);
    await loadLeaderboardData();
    if (canUseFriendPulse()) await loadFriendPulseData();
    renderLeaderboard();
    renderFriendPulse();
  } catch (error) {
    setSocialProfileHelp(error.message || "Could not save social profile. Try again.");
    setSocialSaveButtons(null, false);
  } finally {
    setSocialSaveButtonsDisabled(false);
  }
}

function markLeaderboardProfileDirty() {
  setSocialSaveButtons(null, false);
}

function setSocialSaveButtons(label, disabled) {
  [
    [els.saveLeaderboardProfileBtn, label || "Save profile"],
    [els.saveLeaderboardOnlyProfileBtn, label || "Save leaderboard"],
  ].forEach(([button, text]) => {
    if (!button) return;
    button.textContent = text;
    button.disabled = Boolean(disabled);
  });
}

function setSocialSaveButtonsDisabled(disabled) {
  [els.saveLeaderboardProfileBtn, els.saveLeaderboardOnlyProfileBtn].forEach((button) => {
    if (button) button.disabled = Boolean(disabled);
  });
}

function setSocialProfileHelp(message) {
  if (els.leaderboardProfileHelp) els.leaderboardProfileHelp.textContent = message;
  if (els.leaderboardOptInHelp) els.leaderboardOptInHelp.textContent = message;
}

function normalizeSocialProfile(profile) {
  const leaderboardOptedIn = profile.leaderboardOptedIn === undefined
    ? Boolean(profile.optedIn)
    : Boolean(profile.leaderboardOptedIn);
  return {
    displayName: profile.displayName || "",
    handle: profile.handle || "",
    optedIn: leaderboardOptedIn,
    leaderboardOptedIn,
    pactsOptedIn: Boolean(profile.pactsOptedIn),
    timezone: profile.timezone || "America/New_York",
  };
}

function normalizeClientHandle(value) {
  return String(value || "").trim().replace(/^@/, "").toLowerCase();
}

async function loadNotificationConfig() {
  try {
    const registration = supportsPushNotifications() ? await navigator.serviceWorker.getRegistration() : null;
    currentPushSubscription = await registration?.pushManager.getSubscription() || null;
    const headers = currentPushSubscription ? { "X-Tracker-Push-Endpoint": currentPushSubscription.endpoint } : {};
    const response = await trackerFetch(API_NOTIFICATIONS_CONFIG_URL, { cache: "no-store", headers });
    if (!response.ok) throw new Error("Notifications unavailable");
    notificationConfig = await response.json();
  } catch {
    notificationConfig = { available: false, configured: false, vapidPublicKey: "", settings: null, reason: "Phone reminders are unavailable." };
  }
}

function renderNotificationControls() {
  if (!canUsePhoneReminders()) {
    if (els.notificationSettingsCard) els.notificationSettingsCard.hidden = true;
    if (els.settingsNotificationNudge) els.settingsNotificationNudge.hidden = true;
    return;
  }

  if (els.notificationSettingsCard) els.notificationSettingsCard.hidden = false;
  if (!els.notificationControls) return;

  const browserSupported = supportsPushNotifications();
  const canUseNotifications = Boolean(appEnv.authRequired && notificationConfig.available);
  els.notificationControls.hidden = false;

  const settings = notificationConfig.settings || {};
  if (settings.reminderTime && document.activeElement !== els.notificationTimeInput) {
    els.notificationTimeInput.value = settings.reminderTime;
  }

  const enabled = Boolean(settings.enabled && currentPushSubscription);
  els.enableNotificationsBtn.hidden = enabled;
  els.testNotificationBtn.hidden = !enabled;
  els.disableNotificationsBtn.hidden = !enabled;
  const cannotConfigure = !browserSupported || !canUseNotifications || !notificationConfig.configured;
  els.enableNotificationsBtn.disabled = cannotConfigure || notificationMutationInFlight;
  els.disableNotificationsBtn.disabled = notificationMutationInFlight;
  els.testNotificationBtn.disabled = cannotConfigure || notificationMutationInFlight;
  els.notificationTimeInput.disabled = cannotConfigure || notificationMutationInFlight;
  if (els.settingsNotificationNudge) {
    els.settingsNotificationNudge.hidden = enabled || notificationBannerRecentlySeen();
  }

  if (!browserSupported) {
    els.notificationStatus.textContent = "This browser does not support web push reminders.";
  } else if (!canUseNotifications) {
    els.notificationStatus.textContent = "Phone reminders work from the hosted app on your phone.";
  } else if (!notificationConfig.configured) {
    els.notificationStatus.textContent = notificationConfig.reason || "Server push keys are not configured yet.";
  } else if (Notification.permission === "denied") {
    els.notificationStatus.textContent = "Notifications are blocked in this browser's settings.";
  } else if (enabled) {
    els.notificationStatus.textContent = `Reminder on at ${els.notificationTimeInput.value || settings.reminderTime}. Only sends if today is still open.`;
  } else {
    els.notificationStatus.textContent = "Enable a phone reminder for days when today's honest rep is still open.";
  }
}

function supportsPushNotifications() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

// Opening Settings is enough to have seen the reminder option, so the "new" mark goes away.
function markReminderNudgeSeen() {
  if (!els.settingsNotificationNudge || els.settingsNotificationNudge.hidden) return;
  els.settingsNotificationNudge.hidden = true;
  try {
    localStorage.setItem(notificationBannerStorageKey(), new Date().toISOString());
  } catch { /* Without storage the mark just comes back next time. */ }
}

function notificationBannerRecentlySeen() {
  const value = localStorage.getItem(notificationBannerStorageKey());
  if (!value) return false;
  const seenAt = new Date(value);
  if (Number.isNaN(seenAt.getTime())) return false;
  const fourteenDays = 14 * 24 * 60 * 60 * 1000;
  return Date.now() - seenAt.getTime() < fourteenDays;
}

function notificationBannerStorageKey() {
  return `${NOTIFICATION_BANNER_KEY}.${appEnv.env || "prod"}.${appEnv.authRequired ? "hosted" : "local"}`;
}

async function enableNotifications() {
  if (notificationMutationInFlight) return;
  if (!supportsPushNotifications() || !notificationConfig.configured) {
    renderNotificationControls();
    return;
  }

  notificationMutationInFlight = true;
  renderNotificationControls();
  let message = "";
  els.notificationStatus.textContent = "Setting up reminders...";
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      message = "Notifications were not allowed.";
      return;
    }

    await navigator.serviceWorker.register("/service-worker.js");
    const registration = await navigator.serviceWorker.ready;
    let existing = await registration.pushManager.getSubscription();
    let previousEndpoint;
    const key = urlBase64ToUint8Array(notificationConfig.vapidPublicKey);
    const existingKey = existing?.options?.applicationServerKey;
    if (existingKey && new Uint8Array(existingKey).toString() !== key.toString()) {
      if (!window.confirm("Replace the older reminder registration on this device? This stops notifications from that registration.")) {
        message = "Reminder setup cancelled.";
        return;
      }
      previousEndpoint = existing.endpoint;
      await existing.unsubscribe();
      existing = null;
      currentPushSubscription = null;
    }
    const subscription = existing || await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
    currentPushSubscription = subscription;

    const response = await trackerFetch(API_NOTIFICATIONS_SUBSCRIBE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscription,
        previousEndpoint,
        reminderTime: els.notificationTimeInput.value || "20:30",
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
        enabled: true,
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      if (!existing) {
        await subscription.unsubscribe().catch(() => {});
        currentPushSubscription = null;
      }
      message = result.error || "Could not enable reminders.";
      return;
    }
    notificationConfig.settings = result.settings;
  } catch {
    message = "Could not enable reminders. Try again from the installed phone app.";
  } finally {
    notificationMutationInFlight = false;
    renderNotificationControls();
    if (message) els.notificationStatus.textContent = message;
  }
}

async function disableNotifications() {
  const subscription = currentPushSubscription;
  if (!subscription || !notificationConfig.settings?.enabled || notificationMutationInFlight) return;
  notificationMutationInFlight = true;
  renderNotificationControls();
  let message = "";
  try {
    const response = await trackerFetch(API_NOTIFICATIONS_UNSUBSCRIBE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    });
    if (!response.ok) throw new Error("Reminder removal failed");
    notificationConfig.settings = (await response.json()).settings;
    await subscription.unsubscribe().catch(() => {});
    currentPushSubscription = null;
  } catch {
    message = "Could not disable reminders on this device.";
  } finally {
    notificationMutationInFlight = false;
    renderNotificationControls();
    if (message) els.notificationStatus.textContent = message;
  }
}

async function saveNotificationSettings() {
  if (!currentPushSubscription || !notificationConfig.settings?.enabled || !notificationConfig.configured || notificationMutationInFlight) return;

  try {
    const response = await trackerFetch(API_NOTIFICATIONS_SETTINGS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: currentPushSubscription.endpoint,
        reminderTime: els.notificationTimeInput.value || "20:30",
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
        enabled: true,
      }),
    });
    if (!response.ok) throw new Error("Settings save failed");
    const result = await response.json();
    notificationConfig.settings = result.settings;
    renderNotificationControls();
  } catch {
    els.notificationStatus.textContent = "Could not save reminder time.";
  }
}

async function sendTestNotification() {
  const subscription = currentPushSubscription;
  if (!subscription || !notificationConfig.settings?.enabled) return;
  els.notificationStatus.textContent = "Sending test notification...";
  try {
    const response = await trackerFetch(API_NOTIFICATIONS_TEST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    });
    if (response.status === 429) {
      els.notificationStatus.textContent = "Wait a minute before sending another test notification.";
      return;
    }
    if (!response.ok) throw new Error("Test notification failed");
    const result = await response.json();
    if ((result.sent || 0) > 0) {
      els.notificationStatus.textContent = "Test sent. Check this device.";
      return;
    }

    if ((result.stale || 0) > 0) {
      await subscription.unsubscribe().catch(() => {});
      await loadNotificationConfig();
      renderNotificationControls();
      els.notificationStatus.textContent = "The old phone subscription was cleared. Tap Enable again to create a fresh one.";
      return;
    }

    els.notificationStatus.textContent = result.failed
      ? "The test could not reach your phone. Try disabling and enabling reminders again."
      : "No active reminder subscription yet. Try Enable first.";
  } catch {
    els.notificationStatus.textContent = "Could not send a test notification.";
  }
}

function urlBase64ToUint8Array(value) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = `${value}${padding}`.replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
}

function render() {
  if (appEnv.authRequired && !isHostedAllowed) return;
  renderTopicOptions();
  renderImportMeta();
  updateLeetcodeImportStatus();
  renderNotificationControls();
  renderLeetcodePremiumSetting();
  renderDailyPicks();
  renderMinimumPractice();
  renderFriendPulse();
  renderRecoveryLane();
  renderMemoryHealth();
  renderLibraryTerminology();
  if (getCurrentRoute() === "library") renderLibrary();
  renderLeaderboard();
}

function renderLibraryTerminology() {
  const usesAdaptivePractice = isFeatureEnabled("practiceV2");
  const usesV4 = usesAdaptivePractice && isFeatureEnabled("recommendationV4");
  const mode = usesAdaptivePractice ? (usesV4 ? "v4" : "v2") : "legacy";
  els.libraryView?.classList.toggle("library-v2", usesAdaptivePractice);
  // v4: review dates stay off the list. Open a problem to see when it comes back.
  els.libraryView?.classList.toggle("library-v4", usesV4);
  if (els.practiceV2ProblemTableHead) els.practiceV2ProblemTableHead.hidden = !usesAdaptivePractice;
  if (els.legacyProblemTableHead) els.legacyProblemTableHead.hidden = usesAdaptivePractice;
  if (els.stageReference) els.stageReference.hidden = usesAdaptivePractice;
  if (els.statusFilterLabel) els.statusFilterLabel.textContent = usesAdaptivePractice ? "Latest result" : "Status";
  if (els.listFilterLabel) els.listFilterLabel.textContent = usesAdaptivePractice ? "Study list" : "List";
  if (els.searchInput) {
    els.searchInput.placeholder = usesAdaptivePractice ? "Problem or topic..." : "Problem, topic, note...";
  }
  if (els.stageSortBtn) els.stageSortBtn.textContent = usesAdaptivePractice ? "Retention" : "Stage";
  if (els.stageReferenceSummary) {
    els.stageReferenceSummary.textContent = usesAdaptivePractice ? "Exact-title schedule" : "Review Stages";
  }

  if (els.libraryView?.dataset.libraryMode === mode) return;
  if (els.libraryView) els.libraryView.dataset.libraryMode = mode;

  if (usesAdaptivePractice) {
    els.statusFilter.innerHTML = `
      <option value="all">All results</option>
      <option value="unseen">Unseen</option>
      <option value="unverified">Assessment pending</option>
      <option value="repair">Needs repair</option>
      <option value="assisted">Assisted</option>
      <option value="independent">Independent</option>
      ${usesV4 ? `<option value="due">Due for review</option>` : `<option value="stale">Stale evidence</option>`}
    `;
    els.listFilter.innerHTML = `
      <option value="neetcode250">NeetCode 250</option>
      <option value="leetcode">All LeetCode</option>
      <option value="blind75">Blind 75</option>
      <option value="neetcode150">NeetCode 150</option>
      ${usesV4 ? "" : `<option value="due">Due exact-title reviews</option>`}
      <option value="other">Other · saved problems</option>
    `;
    els.sortSelect.innerHTML = `
      <option value="recentPractice">Recently practiced</option>
      <option value="studyListOrder">Study-list order</option>
      <option value="title">A-Z</option>
      ${usesV4 ? "" : `<option value="due">Next exact-title review</option>`}
      <option value="difficulty">Difficulty</option>
      <option value="topic">Topic</option>
    `;
    tableSort = { column: "lastActivity", direction: "desc" };
    els.sortSelect.value = "recentPractice";
    return;
  }

  els.statusFilter.innerHTML = `
    <option value="all">All statuses</option>
    <option value="todo">Unattempted</option>
    <option value="solving">Learning</option>
    <option value="unverified">Seen, unverified</option>
    <option value="review">Reviewing</option>
    <option value="solved">Mastered</option>
  `;
  els.listFilter.innerHTML = `
    <option value="neetcode250">NeetCode 250</option>
    <option value="leetcode">All LeetCode</option>
    <option value="blind75">Blind 75</option>
    <option value="neetcode150">NeetCode 150</option>
    <option value="due">Due reviews</option>
    <option value="other">Other · saved problems</option>
  `;
  els.sortSelect.innerHTML = `
    <option value="due">Due first</option>
    <option value="dueDesc">Due last</option>
    <option value="studyListOrder">Study-list order</option>
    <option value="updated">Recently updated</option>
    <option value="difficulty">Difficulty</option>
    <option value="topic">Topic</option>
  `;
  tableSort = { column: "nextReview", direction: "asc" };
  els.sortSelect.value = "due";
}

function renderLeaderboard() {
  if (!els.leaderboardView || !canUseLeaderboard()) return;

  if (els.leaderboardDisplayNameInput) els.leaderboardDisplayNameInput.value = leaderboardProfile.displayName || "";
  if (els.pactDisplayNameInput) els.pactDisplayNameInput.value = leaderboardProfile.displayName || "";
  if (els.socialHandleInput) els.socialHandleInput.value = leaderboardProfile.handle ? `@${leaderboardProfile.handle}` : "";
  if (els.leaderboardOptInInput) els.leaderboardOptInInput.checked = Boolean(leaderboardProfile.leaderboardOptedIn);
  if (els.pactsOptInInput) els.pactsOptInInput.checked = Boolean(leaderboardProfile.pactsOptedIn);
  if (els.leaderboardProfileHelp) {
    els.leaderboardProfileHelp.textContent = canUseFriendPulse()
      ? leaderboardProfile.pactsOptedIn
        ? "Daily pacts are on. Problem names, grades, notes, and history stay private."
        : "Daily pacts let people find your @handle and see whether you showed up today."
      : "Show aggregate practice stats with your display name. Problem names, grades, notes, and history stay private.";
  }
  if (els.leaderboardOptInHelp) {
    els.leaderboardOptInHelp.textContent = leaderboardProfile.leaderboardOptedIn
      ? "Leaderboard is on. Your aggregate practice stats are visible."
      : "Opt in to share your display name and aggregate practice stats.";
  }
  els.leaderboardVisibility.textContent = leaderboardProfile.leaderboardOptedIn ? "Visible" : "Private";

  document.querySelectorAll("[data-leaderboard-view]").forEach((button) => {
    const active = button.dataset.leaderboardView === leaderboardViewMode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  renderFriendPactManager();

  const columns = leaderboardColumns(leaderboardViewMode);
  renderLeaderboardSortControl(columns);
  if (els.leaderboardViewNote) {
    const notes = {
      weekly: "Weekly signals reset Monday. Imported history does not count.",
      readiness: "Readiness shows evidence that is still current inside Practice's rolling 30-day window.",
      lifetime: "All Time shows cumulative real graded coverage. Imported history does not count.",
    };
    els.leaderboardViewNote.textContent = notes[leaderboardViewMode] || notes.weekly;
  }
  const rows = sortedLeaderboardRows();
  const sort = leaderboardSort[leaderboardViewMode];
  const rank = rows.findIndex((row) => row.isCurrentUser);
  els.leaderboardPosition.hidden = rank < 0;
  if (rank >= 0) {
    const sortLabel = columns.find((column) => column.key === sort.column)?.label;
    els.leaderboardPositionRank.textContent = `#${rank + 1}`;
    els.leaderboardPositionContext.textContent = `Of ${rows.length} ranked ${rows.length === 1 ? "profile" : "profiles"}${sortLabel ? ` · ${sortLabel}` : ""}`;
    els.leaderboardPositionStats.innerHTML = columns.slice(0, 3).map((column) => `
      <div><dt>${escapeHtml(column.label)}</dt><dd>${escapeHtml(formatLeaderboardValue(column, leaderboardMetricValue(rows[rank], column.key)))}</dd></div>
    `).join("");
  } else {
    els.leaderboardPositionRank.textContent = "";
    els.leaderboardPositionContext.textContent = "";
    els.leaderboardPositionStats.replaceChildren();
  }
  els.leaderboardHead.innerHTML = `
    <tr>
      <th>Rank</th>
      <th>Name</th>
      ${columns
        .map((column) => `
          <th scope="col"${sort.column === column.key ? ` aria-sort="${sort.direction === "asc" ? "ascending" : "descending"}"` : ""}>
            <span class="leaderboard-header">
              <button class="sort-header" type="button" data-leaderboard-sort="${column.key}">
                ${column.label}${sort.column === column.key ? `<span aria-hidden="true">${sortArrow(sort.direction)}</span>` : ""}
              </button>
              ${column.description ? renderInfoButton(column.description) : ""}
            </span>
          </th>
        `)
        .join("")}
    </tr>
  `;

  els.leaderboardRows.innerHTML = rows
    .map((row, index) => `
      <tr class="${row.isCurrentUser ? "leaderboard-current-user" : ""}">
        <td class="leaderboard-rank" data-label="Rank"><span>#${index + 1}</span></td>
        <td class="leaderboard-person" data-label="Name">
          <span class="leaderboard-avatar" aria-hidden="true">${escapeHtml(row.displayName.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0] || "").join("").toUpperCase())}</span>
          <strong>${escapeHtml(row.displayName)}</strong>
          ${canUseFriendPulse() && row.handle ? `<span class="leaderboard-handle">@${escapeHtml(row.handle)}</span>` : ""}
          ${row.isCurrentUser ? `<span class="leaderboard-you">You</span>` : ""}
        </td>
        ${columns
          .map(
            (column) => `
              <td class="leaderboard-metric" data-label="${escapeAttr(column.shortLabel || column.label)}">
                <strong>${escapeHtml(formatLeaderboardValue(column, leaderboardMetricValue(row, column.key)))}</strong>
              </td>
            `,
          )
          .join("")}
      </tr>
    `)
    .join("");

  const emptyCopy = document.querySelector("#leaderboardEmptyCopy");
  if (emptyCopy) emptyCopy.textContent = leaderboardProfile.leaderboardOptedIn
    ? "No rankings are available yet. Your leaderboard profile is visible."
    : "Opt in with a display name to join. Friends appear here after they opt in too.";
  els.leaderboardEmpty.hidden = rows.length > 0;
  els.leaderboardStandings.hidden = rows.length === 0;
}

function canUseLeaderboard() {
  return Boolean(appEnv.authRequired || appEnv.isQa);
}

function leaderboardColumns(viewMode) {
  if (viewMode === "lifetime") {
    return [
      {
        key: "uniqueGradedProblems",
        label: "Unique graded",
        shortLabel: "Graded",
        description: "Distinct problem titles with at least one real grade. Imported history is excluded.",
      },
      {
        key: "independentProblems",
        label: "Independent titles",
        shortLabel: "Independent",
        description: "Distinct problem titles solved cleanly without hints, solutions, editorials, people, or AI.",
      },
      {
        key: "totalRealReps",
        label: "Total real reps",
        shortLabel: "Reps",
        description: "All real graded attempts recorded over time. Imported history is excluded.",
      },
      {
        key: "blind75Graded",
        label: "Blind 75 graded",
        shortLabel: "Blind 75",
        description: "Distinct Blind 75 titles that have ever received a real grade. Imported history is excluded.",
      },
      {
        key: "neetcode150Graded",
        label: "NC 150 graded",
        shortLabel: "NC 150",
        description: "Distinct NeetCode 150 titles that have ever received a real grade. Imported history is excluded.",
      },
      {
        key: "neetcode250Graded",
        label: "NC 250 graded",
        shortLabel: "NC 250",
        description: "Distinct NeetCode 250 titles that have ever received a real grade. List coverage overlaps with Blind 75 and NC 150.",
      },
      {
        key: "otherGraded",
        label: "Other graded",
        shortLabel: "Other",
        description: "Distinct real graded titles outside Blind 75, NeetCode 150, and NeetCode 250.",
      },
    ];
  }

  if (viewMode === "readiness") {
    return [
      {
        key: "checkedSkills",
        label: "Checked skills",
        shortLabel: "Checked",
        description: "Skill areas with at least one real graded attempt in the last 30 days.",
      },
      {
        key: "independentSkills",
        label: "Independent skills",
        shortLabel: "Independent",
        description: "Skill areas with a clean, unassisted result in the last 30 days.",
      },
      {
        key: "transferSkills",
        label: "Transfer skills",
        shortLabel: "Transfer",
        description: "Skill areas supported by independent results on distinct titles, including a designated transfer-style rep, in the last 30 days.",
      },
      {
        key: "blind75CurrentEvidence",
        label: "Blind 75 current",
        shortLabel: "Blind 75",
        description: "Blind 75 titles with real graded evidence inside the current 30-day window.",
      },
      {
        key: "neetcode150CurrentEvidence",
        label: "NC 150 current",
        shortLabel: "NC 150",
        description: "NeetCode 150 titles with real graded evidence inside the current 30-day window.",
      },
    ];
  }

  return [
    {
      key: "practiceDays",
      label: "Practice days",
      shortLabel: "Days",
      description: "Distinct days this week with at least one real graded attempt.",
    },
    {
      key: "repsCompleted",
      label: "Reps completed",
      shortLabel: "Reps",
      description: "Real graded attempts completed this week. Imported history is excluded.",
    },
    {
      key: "skillBreadth",
      label: "Skill breadth",
      shortLabel: "Skills",
      description: "Distinct skill areas practiced this week. Breadth helps prevent repeatedly memorizing only a few exact solutions.",
    },
    {
      key: "independentReps",
      label: "Independent reps",
      shortLabel: "Independent",
      description: "Clean attempts completed without hints, solutions, editorials, people, or AI this week.",
    },
  ];
}

function renderLeaderboardSortControl(columns) {
  if (!els.leaderboardSortSelect) return;
  els.leaderboardSortSelect.innerHTML = columns
    .map((column) => `<option value="${escapeAttr(column.key)}">${escapeHtml(column.label)}</option>`)
    .join("");
  els.leaderboardSortSelect.value = leaderboardSort[leaderboardViewMode].column;
}

function leaderboardMetricValue(row, key) {
  const current = row?.[leaderboardViewMode];
  if (current && current[key] != null) return current[key];

  if (leaderboardViewMode === "weekly") {
    if (key === "repsCompleted") {
      return Number(row?.weekly?.reviewsCompleted || 0) + Number(row?.weekly?.newAttempts || 0);
    }
    return 0;
  }

  if (leaderboardViewMode === "readiness") {
    if (key === "blind75CurrentEvidence") return Number(row?.lifetime?.blind75Evidence || 0);
    if (key === "neetcode150CurrentEvidence") return Number(row?.lifetime?.neetcode150Evidence || 0);
    return 0;
  }

  if (leaderboardViewMode === "lifetime") {
    if (key === "totalRealReps") return Number(row?.lifetime?.totalGradedAttempts || 0);
    if (key === "neetcode250Graded") return Number(row?.lifetime?.neetcode250Evidence || 0);
    if (key === "otherGraded") return Number(row?.lifetime?.otherEvidence || 0);
    return 0;
  }

  return 0;
}

function closeLeaderboardTooltips(except = null, { dismissActive = false } = {}) {
  els.leaderboardHead?.querySelectorAll(".leaderboard-info-btn").forEach((button) => {
    if (button === except) return;
    if (dismissActive && (button.getAttribute("aria-expanded") === "true" || button.matches(":hover, :focus-visible"))) {
      button.dataset.tooltipDismissed = "true";
    }
    button.setAttribute("aria-expanded", "false");
    button.classList.remove("is-open");
  });
}

function renderInfoButton(description) {
  return `
    <button
      class="info-btn leaderboard-info-btn"
      type="button"
      aria-label="${escapeAttr(description)}"
      aria-expanded="false"
      data-tooltip="${escapeAttr(description)}"
    >
      i
    </button>
  `;
}

function sortedLeaderboardRows() {
  const sort = leaderboardSort[leaderboardViewMode];
  const direction = sort.direction === "asc" ? 1 : -1;
  return [...(leaderboardData.rows || [])].sort((a, b) => {
    const aValue = Number(leaderboardMetricValue(a, sort.column) || 0);
    const bValue = Number(leaderboardMetricValue(b, sort.column) || 0);
    return (aValue - bValue) * direction || a.displayName.localeCompare(b.displayName);
  });
}

function sortLeaderboard(column) {
  const current = leaderboardSort[leaderboardViewMode];
  const focusedSort = document.activeElement?.matches("[data-leaderboard-sort]");
  leaderboardSort[leaderboardViewMode] = {
    column,
    direction: current.column === column && current.direction === "desc" ? "asc" : "desc",
  };
  if (els.leaderboardSortSelect) els.leaderboardSortSelect.value = column;
  renderLeaderboard();
  if (focusedSort) els.leaderboardHead.querySelector("[aria-sort] .sort-header")?.focus({ preventScroll: true });
}

function formatLeaderboardValue(column, value) {
  return String(Number(value || 0));
}

function renderFriendPulse() {
  if (!els.friendPulsePanel || !canUseFriendPulse()) {
    if (els.friendPulsePanel) els.friendPulsePanel.hidden = true;
    if (els.friendPulseNavBadge) els.friendPulseNavBadge.hidden = true;
    return;
  }

  const pactsOptedIn = Boolean(friendPulseData.currentUser?.pactsOptedIn || leaderboardProfile.pactsOptedIn);
  const incomingCount = Number(friendPulseData.incomingCount || 0);
  if (els.friendPulseNavBadge) {
    els.friendPulseNavBadge.hidden = incomingCount <= 0;
    els.friendPulseNavBadge.textContent = String(incomingCount);
  }

  els.friendPulsePanel.hidden = false;
  const currentStatus = friendPulseData.currentUser?.completedToday ? "Done today" : "Open";
  const pacts = friendPulseData.pacts || [];
  els.friendPulseSummary.textContent = pactsOptedIn
    ? `${currentStatus}. ${pacts.length ? "Your pact circle is here too." : "Find a pact friend when you want social momentum."}`
    : "Enable daily pacts on Pacts to let friends see whether you showed up today.";

  const currentRow = `
    <div class="friend-pulse-row is-you">
      <div>
        <strong>You</strong>
        <span>${escapeHtml(leaderboardProfile.handle ? `@${leaderboardProfile.handle}` : "Set a handle on Pacts")}</span>
      </div>
      ${pactsOptedIn
        ? renderFriendCompletionPill(Boolean(friendPulseData.currentUser?.completedToday), false)
        : `<span class="friend-status-pill paused">Private</span>`}
    </div>
  `;

  const pactRows = pacts.length
    ? pacts.map((pact) => `
      <div class="friend-pulse-row">
        <div>
          <strong>${escapeHtml(pact.displayName)}</strong>
          <span>@${escapeHtml(pact.handle)}${pact.paused ? " · paused" : ""}</span>
        </div>
        ${pact.paused ? `<span class="friend-status-pill paused">Paused</span>` : renderFriendCompletionPill(Boolean(pact.completedToday), false)}
      </div>
    `).join("")
    : `<p class="friend-pulse-empty">${pactsOptedIn ? "No pact friends yet. Find someone on Pacts." : "Daily pacts are off right now."}</p>`;

  els.friendPulseList.innerHTML = `${currentRow}${pactRows}`;
}

function renderFriendCompletionPill(done, short = false) {
  return `<span class="friend-status-pill ${done ? "done" : "open"}">${done ? (short ? "Done" : "Showed up") : "Open"}</span>`;
}

function renderFriendPactManager() {
  if (!els.friendPactManager || !canUseFriendPulse()) return;
  const incoming = friendPulseData.incoming || [];
  const outgoing = friendPulseData.outgoing || [];
  const pacts = friendPulseData.pacts || [];
  const pactsOptedIn = Boolean(leaderboardProfile.pactsOptedIn);

  if (els.friendRequestCount) els.friendRequestCount.textContent = String(incoming.length);
  if (els.friendIncomingList) {
    els.friendIncomingList.innerHTML = incoming.length
      ? incoming.map((request) => `
        <div class="friend-request-row">
          <div>
            <strong>${escapeHtml(request.displayName)}</strong>
            <span>@${escapeHtml(request.handle)} wants to start a daily pact.</span>
          </div>
          <div class="friend-request-actions">
            <button class="primary-btn small-btn" type="button" data-friend-accept="${escapeAttr(request.id)}">Accept</button>
            <button class="ghost-btn small-btn" type="button" data-friend-decline="${escapeAttr(request.id)}">Decline</button>
          </div>
        </div>
      `).join("")
      : `<p class="friend-pulse-empty">${pactsOptedIn ? "No incoming pact requests." : "Enable daily pacts to receive requests."}</p>`;
  }

  if (els.friendPactList) {
    els.friendPactList.innerHTML = pacts.length
      ? pacts.map((pact) => `
        <div class="friend-request-row">
          <div>
            <strong>${escapeHtml(pact.displayName)}</strong>
            <span>@${escapeHtml(pact.handle)} · ${pact.paused ? "paused" : pact.completedToday ? "showed up today" : "still open"}</span>
          </div>
          <div class="friend-request-actions">
            ${pact.paused ? `<span class="friend-status-pill paused">Paused</span>` : renderFriendCompletionPill(Boolean(pact.completedToday), true)}
            <button class="ghost-btn small-btn" type="button" data-friend-remove="${escapeAttr(pact.id)}">Remove</button>
          </div>
        </div>
      `).join("")
      : `<p class="friend-pulse-empty">No active pact friends yet.</p>`;
  }

  if (els.friendOutgoingSummary) {
    els.friendOutgoingSummary.innerHTML = outgoing.length
      ? `
        <span class="friend-pulse-muted">Outgoing requests</span>
        <span class="friend-outgoing-list">
          ${outgoing.map((request) => `
            <span class="friend-outgoing-item">
              <span>@${escapeHtml(request.handle)} pending</span>
              <button class="ghost-btn small-btn" type="button" data-friend-retract="${escapeAttr(request.id)}">Retract</button>
            </span>
          `).join("")}
        </span>
      `
      : "";
  }
}

async function searchFriendPact() {
  if (!canUseFriendPulse() || !els.friendSearchResult) return;
  const handle = normalizeClientHandle(els.friendSearchInput?.value || "");
  const nonce = friendSearchNonce + 1;
  friendSearchNonce = nonce;
  if (!/^[a-z]{3,24}$/.test(handle)) {
    els.friendSearchResult.innerHTML = `<p class="friend-pulse-empty">Enter an exact handle with 3-24 letters.</p>`;
    return;
  }

  els.friendSearchResult.innerHTML = `<p class="friend-pulse-empty">Searching @${escapeHtml(handle)}...</p>`;
  try {
    const response = await trackerFetch(`${API_FRIEND_PULSE_SEARCH_URL}?handle=${encodeURIComponent(handle)}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Search failed");
    const result = await response.json();
    if (nonce !== friendSearchNonce) return;
    const match = result.results?.[0];
    els.friendSearchResult.innerHTML = match
      ? renderFriendSearchMatch(match)
      : `<p class="friend-pulse-empty">No pact-enabled user found for @${escapeHtml(handle)}.</p>`;
  } catch {
    if (nonce !== friendSearchNonce) return;
    els.friendSearchResult.innerHTML = `<p class="friend-pulse-empty">Could not search right now.</p>`;
  }
}

function renderFriendSearchMatch(match) {
  const status = match.status || "available";
  let action = `<span class="friend-status-pill open">${escapeHtml(statusLabel(status))}</span>`;
  if (status === "available" && leaderboardProfile.pactsOptedIn) {
    action = `<button class="primary-btn small-btn" type="button" data-friend-request="${escapeAttr(match.handle)}">Request pact</button>`;
  } else if (status === "available") {
    action = `<span class="friend-status-pill paused">Enable pacts first</span>`;
  }
  return `
    <div class="friend-request-row">
      <div>
        <strong>${escapeHtml(match.displayName)}</strong>
        <span>@${escapeHtml(match.handle)}</span>
      </div>
      ${action}
    </div>
  `;
}

function statusLabel(status) {
  const labels = {
    active: "Active",
    pending: "Pending",
    incoming: "Respond",
    paused: "Paused",
    available: "Available",
    unavailable: "Unavailable",
  };
  return labels[status] || "Unavailable";
}

async function handleFriendPulseAction(event) {
  if (!canUseFriendPulse()) return;
  const requestButton = event.target.closest("[data-friend-request]");
  const acceptButton = event.target.closest("[data-friend-accept]");
  const declineButton = event.target.closest("[data-friend-decline]");
  const retractButton = event.target.closest("[data-friend-retract]");
  const removeButton = event.target.closest("[data-friend-remove]");
  if (!requestButton && !acceptButton && !declineButton && !retractButton && !removeButton) return;
  const actionButton = requestButton || acceptButton || declineButton || retractButton || removeButton;
  if (actionButton.disabled) return;

  let url = "";
  if (requestButton) url = `${API_FRIEND_PULSE_URL}/requests`;
  if (acceptButton) url = `${API_FRIEND_PULSE_URL}/requests/${encodeURIComponent(acceptButton.dataset.friendAccept)}/accept`;
  if (declineButton) url = `${API_FRIEND_PULSE_URL}/requests/${encodeURIComponent(declineButton.dataset.friendDecline)}/decline`;
  if (retractButton) url = `${API_FRIEND_PULSE_URL}/requests/${encodeURIComponent(retractButton.dataset.friendRetract)}/retract`;
  if (removeButton) url = `${API_FRIEND_PULSE_URL}/pacts/${encodeURIComponent(removeButton.dataset.friendRemove)}/remove`;

  try {
    actionButton.disabled = true;
    actionButton.setAttribute("aria-busy", "true");
    const body = requestButton ? JSON.stringify({ handle: requestButton.dataset.friendRequest }) : null;
    const response = await trackerFetch(url, {
      method: "POST",
      headers: body ? { "Content-Type": "application/json" } : {},
      body,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Friend Pulse action failed");
    await loadFriendPulseData();
    await loadLeaderboardData();
    renderFriendPulse();
    renderLeaderboard();
    if (els.friendSearchResult && requestButton) {
      els.friendSearchResult.innerHTML = `<p class="friend-pulse-empty">Pact request sent.</p>`;
    } else if (els.friendSearchResult && (retractButton || removeButton || acceptButton || declineButton)) {
      friendSearchNonce += 1;
      els.friendSearchResult.innerHTML = "";
    }
  } catch (error) {
    if (els.friendSearchResult && requestButton) {
      els.friendSearchResult.innerHTML = `<p class="friend-pulse-empty">${escapeHtml(error.message || "Could not update pact. Try again.")}</p>`;
    } else if (actionButton) {
      actionButton.disabled = false;
      actionButton.removeAttribute("aria-busy");
    }
  }
}

function sortArrow(direction) {
  return direction === "asc" ? " ↑" : " ↓";
}

function buildMemoryEvidenceModel() {
  const now = new Date();
  const evidence = PRACTICE_V2_ENGINE?.deriveEvidence
    ? PRACTICE_V2_ENGINE.deriveEvidence(buildTrackerStatePayload({}, { includeImportHistory: false }), {
      today: toIsoDate(now),
      now: now.toISOString(),
      catalog: practiceV2Catalog(),
      studyListScope: practiceScopeValue(),
    })
    : { skills: new Map(), checkedSkillIds: [], independentSkillIds: [], transferSupportedSkillIds: [], recentAttempts: [] };
  const skills = [...evidence.skills.values()];
  const skillCount = skills.length;
  const checkedCount = evidence.checkedSkillIds.length;
  const independentCount = evidence.independentSkillIds.length;
  const transferCount = evidence.transferSupportedSkillIds.length;

  return {
    ...evidence,
    skills,
    skillCount,
    checkedCount,
    independentCount,
    transferCount,
  };
}

function renderMinimumPractice() {
  if (!els.habitToday) return;

  renderFirstPracticeSetup();
  const activity = getActivitySessions().filter(isHistoryEntryAtOrBeforeNow);
  const habit = buildMinimumPracticeState(activity);
  const hasPracticePick = hasActionablePracticePick();
  els.habitToday.textContent = habit.todayComplete ? "Complete" : "Open";
  els.habitWeek.textContent = habit.weekPracticeDays > WEEKLY_PRACTICE_TARGET
    ? `${habit.weekPracticeDays} practice days, goal met`
    : `${habit.weekPracticeDays} of ${WEEKLY_PRACTICE_TARGET} practice days`;
  const dayLabel = new Intl.DateTimeFormat(undefined, { weekday: "short" });
  if (els.practiceWeekDays) {
    els.practiceWeekDays.innerHTML = habit.weekDays.map(({ date, complete, today }) => `
      <li${today ? ' aria-current="date"' : ""}>
        <span>${escapeHtml(dayLabel.format(date))}</span>
        <span class="practice-day" data-complete="${complete}">
          <span aria-hidden="true">${complete ? "&#10003;" : "&middot;"}</span>
          <span class="workspace-sr-only">${complete ? "Practice completed" : "No practice logged"}</span>
        </span>
      </li>
    `).join("");
  }
  renderWeeklyTarget(activity);
  els.habitRhythm.textContent = `${habit.rhythmDays} ${habit.rhythmDays === 1 ? "day" : "days"}`;
  els.habitTitle.textContent = habit.todayComplete ? "Today’s goal complete" : "Today’s goal";
  els.habitCopy.textContent = habit.comeback
    ? "Welcome back to practice."
    : habit.todayComplete
      ? "You can stop here or do another rep."
      : "Log one attempt to complete today’s goal.";
  els.habitActionBtn.textContent = hasPracticePick ? "Start with today's picks" : "Log a past attempt";
  renderRecentPractice(activity);
}

function isFirstPracticeVisit() {
  return authoritativeStateLoaded && !sessionChanged && !practicePlan.onboardingComplete &&
    !sessions.length && !importMeta && !getLeetcodeHistory().length &&
    !problems.some((problem) => isAttempted(problem) || hasProperGradeHistory(problem));
}

function renderFirstPracticeSetup() {
  const adaptivePractice = isFeatureEnabled("practiceV2");
  const firstRun = isFirstPracticeVisit();
  const ready = adaptivePractice ? practiceV2Runtime?.phase === "ready" : !activeAttempt && !coldGradeDraft;
  const experience = appEnv.authRequired ? setupAnswers()?.experience : "";
  els.firstPracticeSetup.hidden = isPersonalTracker() || !firstRun || !ready || experience === "new";
  // A brand-new account has no recent reps to show, and no rhythm unless it set a goal.
  const goal = appEnv.authRequired ? setupAnswers() : null;
  document.querySelector("#minimumPracticePanel").hidden = firstRun && !goal?.weeklyTarget && !goal?.targetDate;
  document.querySelector("#recentPracticePanel").hidden = firstRun;
  const shortcut = document.querySelector("#firstPracticeShortcut");
  if (shortcut) shortcut.hidden = els.firstPracticeSetup.hidden || (!canUseLeetcodeImport() && !appEnv.authRequired);
  if (els.personalFirstVisit) els.personalFirstVisit.hidden = !isPersonalTracker() || !firstRun || !ready;
  const pick = practiceV2Runtime?.recommendation?.public;
  const familiarOption = pick && canMarkPracticeV2Familiar(pick);
  const familiarTip = familiarOption
    ? "Want a harder problem? Choose another and select Too easy. Already know it? Select Mark familiar for later review."
    : "Want a harder problem? Choose another and select Too easy.";
  if (isPersonalTracker() && els.personalFirstVisitTip) {
    els.personalFirstVisitTip.textContent = familiarTip;
    els.personalFirstVisitTip.hidden = !pick || els.practiceV2ChangeBtn.disabled;
  }
  if (els.firstPracticeSetup.hidden) return;

  const importNeedsComputer = leetcodeImportDeviceKind() !== "chrome";
  const canImport = canUseLeetcodeImport();
  els.firstPracticeTitle.textContent = canImport ? (experience ? "Bring your LeetCode history" : "Already practicing on LeetCode?") : "Already know this problem?";
  if (canImport) {
    showImportPitch(els.firstPracticeCopy, useImportExposure()
      ? "Past submissions help choose a starting level and reduce repeats."
      : "Bring your past submissions into your Library.", importNeedsComputer);
  } else {
    els.firstPracticeCopy.textContent = familiarTip;
  }
  els.firstPracticeImportBtn.hidden = !canImport || importNeedsComputer;
  document.querySelector("#firstPracticeTourBtn").hidden = !canImport;
  if (!canImport && (!adaptivePractice || !practiceV2Runtime?.recommendation?.public || els.practiceV2ChangeBtn.disabled)) {
    els.firstPracticeTitle.textContent = "Your practice";
    els.firstPracticeCopy.textContent = "Start with the suggested problem when you’re ready.";
  }
  // With the LeetCode import on, restoring a backup stays in Settings.
  els.setupImportJsonBtn.hidden = canImport || !appEnv.authRequired;
}

function renderRecentPractice(activity) {
  if (!els.recentPracticeRows || !els.recentPracticeEmpty) return;
  const occurrence = (entry) => PRACTICE_V2_ENGINE?.attemptOccurrenceTimestamp?.(entry) || 0;
  const recent = activity.filter((entry) => isProperGrade(entry.grade)).sort((a, b) =>
    b.date.localeCompare(a.date) || (occurrence(b) - occurrence(a))
  ).slice(0, 4);
  els.recentPracticeRows.innerHTML = recent.map((entry) => {
    const outcome = entry.grade === "red" ? "red" : isIndependentHistoryEntry(entry) ? "green" : "yellow";
    const label = { green: "Independent", yellow: "With help or friction", red: "Needs repair" }[outcome];
    return `
    <li>
      <strong>${escapeHtml(entry.title || "Practice rep")}</strong>
      <span class="recent-practice-grade" data-grade="${outcome}">${label}</span>
      <time datetime="${escapeAttr(entry.date)}">${escapeHtml(formatDate(entry.date))}</time>
    </li>
  `;
  }).join("");
  els.recentPracticeRows.hidden = recent.length === 0;
  els.recentPracticeEmpty.hidden = recent.length > 0;
}

function hasActionablePracticePick() {
  if (isFeatureEnabled("practiceV2")) {
    return Boolean(practiceV2Runtime?.recommendation?.public);
  }
  return Boolean(dailyPicks.review || dailyPicks.newProblem);
}

function buildMinimumPracticeState(activity) {
  const currentDate = dateOnly(new Date());
  const today = toIsoDate(currentDate);
  const weekStart = startOfWeekMonday(currentDate);
  const practiceDates = [
    ...new Set(
      activity
        .filter((session) => isProperGrade(session.grade))
        .map((session) => normalizeDate(session.date))
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b));

  const todayComplete = practiceDates.includes(today);
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    const key = toIsoDate(date);
    return { date, complete: key <= today && practiceDates.includes(key), today: key === today };
  });
  const weekPracticeDays = weekDays.filter((day) => day.complete).length;
  const rhythmDays = currentPracticeRhythm(practiceDates, today);
  const previousPracticeDate = practiceDates.filter((date) => date < today).at(-1) || "";
  const daysSincePrevious = previousPracticeDate
    ? Math.floor((parseIsoDate(today) - parseIsoDate(previousPracticeDate)) / 86400000)
    : 0;

  return {
    todayComplete,
    weekDays,
    weekPracticeDays,
    rhythmDays,
    comeback: todayComplete && daysSincePrevious >= 3,
  };
}

function currentPracticeRhythm(practiceDates, today) {
  const dates = new Set(practiceDates);
  let cursor = dates.has(today) ? today : toIsoDate(addDays(parseIsoDate(today), -1));
  let rhythm = 0;

  while (dates.has(cursor)) {
    rhythm += 1;
    cursor = toIsoDate(addDays(parseIsoDate(cursor), -1));
  }

  return rhythm;
}

function startMinimumPractice() {
  const hasTodayPick = hasActionablePracticePick();
  if (!hasTodayPick) navigateToRoute("library");
  const target = hasTodayPick ? els.todayPanel : els.problemsPanel;

  target?.scrollIntoView({ behavior: "smooth", block: "start" });

  if (hasTodayPick) {
    window.setTimeout(() => {
      const firstStart = isFeatureEnabled("practiceV2")
        ? els.practiceV2Experience?.querySelector("[data-v2-state]:not([hidden]) .primary-btn:not([disabled])")
        : dailyPicks.review ? els.reviewStartAttemptBtn : els.newStartAttemptBtn;
      firstStart?.focus({ preventScroll: true });
    }, 350);
  } else {
    window.setTimeout(() => {
      els.searchInput?.focus({ preventScroll: true });
    }, 350);
  }
}

function renderRecoveryLane() {
  if (!els.recoveryList) return;
  if (!canUseRecoveryLane()) {
    if (els.recoveryPanel) els.recoveryPanel.hidden = true;
    return;
  }

  recoveryProblemIds = normalizeRecoveryProblemIds(recoveryProblemIds);
  const recoveryProblems = getRecoveryProblems();
  const dueRecovery = recoveryProblems.filter((problem) => problem.nextReview && isReviewDue(problem.nextReview));

  if (els.recoveryPanel) els.recoveryPanel.hidden = recoveryProblems.length === 0;

  els.recoveryCount.textContent = `${recoveryProblems.length}/${RECOVERY_LANE_LIMIT}`;
  els.recoverySummary.textContent =
    recoveryProblems.length === 0
      ? "Pick up to 3 cold problems. The rest can wait."
      : dueRecovery.length > 0
        ? `${dueRecovery.length} recovery ${dueRecovery.length === 1 ? "review is" : "reviews are"} due. All that matters is the next one.`
        : `Recovery lane is warm. Next up: ${nextRecoveryTiming(recoveryProblems)}.`;

  if (recoveryProblems.length === 0) {
    els.recoveryList.innerHTML = `
      <div class="recovery-empty">
        <strong>No active recovery problems.</strong>
        <span>When an old review feels important, add it here and bring it back online.</span>
      </div>
    `;
    return;
  }

  els.recoveryList.innerHTML = recoveryProblems
    .map((problem) => `
      <article class="recovery-item ${isReviewDue(problem.nextReview) ? "is-due" : ""}">
        <div>
          <strong>${escapeHtml(problem.title)}</strong>
          <span>${escapeHtml(stageName(problem.stage))} · ${escapeHtml(reviewTimingLabel(problem.nextReview))} · ${Number(problem.completionCount || 0)} ${Number(problem.completionCount || 0) === 1 ? "attempt" : "attempts"}</span>
        </div>
        <div class="recovery-actions">
          ${safeUrl(problem.url) ? `<a class="ghost-btn small-btn" href="${escapeAttr(safeUrl(problem.url))}" target="_blank" rel="noreferrer">Open</a>` : ""}
          <button class="ghost-btn small-btn" type="button" data-recovery-remove="${escapeAttr(problem.id)}">Remove</button>
        </div>
      </article>
    `)
    .join("");
}

function getRecoveryProblems() {
  return recoveryProblemIds
    .map((id) => problems.find((problem) => problem.id === id))
    .filter(Boolean)
    .filter((problem) => clampStage(problem.stage) < RECOVERY_GRADUATION_STAGE);
}

function nextRecoveryTiming(recoveryProblems) {
  const next = recoveryProblems
    .filter((problem) => problem.nextReview)
    .sort((a, b) => dateValue(a.nextReview) - dateValue(b.nextReview))[0];
  return next ? `${next.title} ${reviewTimingLabel(next.nextReview)}` : "grade one to schedule it";
}

async function addToRecoveryLane(id) {
  if (!canUseRecoveryLane() || recoveryMutationInFlight || blockTrackerMutationWhileSaving()) return;
  const problem = problems.find((item) => item.id === id);
  if (!problem) return;

  if (clampStage(problem.stage) >= RECOVERY_GRADUATION_STAGE) {
    setRecoveryMessage(`${problem.title} is already at ${stageName(problem.stage)}, so it does not need Recovery Lane.`);
    return;
  }

  if (recoveryProblemIds.includes(id)) {
    setRecoveryMessage(`${problem.title} is already in Recovery Lane.`);
    return;
  }

  if (recoveryProblemIds.length >= RECOVERY_LANE_LIMIT) {
    setRecoveryMessage("Recovery Lane is full. Remove one before adding another.");
    return;
  }

  const stateBeforeMutation = captureTrackerMutationState();
  recoveryMutationInFlight = true;
  recoveryProblemIds = normalizeRecoveryProblemIds([...recoveryProblemIds, id]);
  const saveResult = await persist();
  recoveryMutationInFlight = false;
  if (!saveResult.ok) {
    restoreTrackerMutationState(stateBeforeMutation);
    setRecoveryMessage(saveResult.conflict
      ? "Another tab or device changed your tracker. Reload before updating Recovery Lane."
      : saveFailureText(saveResult, "Recovery Lane could not be updated because the save failed."));
    return;
  }
  render();
  setRecoveryMessage(`${problem.title} added to Recovery Lane.`);
}

async function removeFromRecoveryLane(id, options = {}) {
  if (!canUseRecoveryLane() || recoveryMutationInFlight || (!options.skipPersist && blockTrackerMutationWhileSaving())) return;
  const problem = problems.find((item) => item.id === id);
  const nextIds = recoveryProblemIds.filter((problemId) => problemId !== id);
  if (nextIds.length === recoveryProblemIds.length) return;

  const stateBeforeMutation = captureTrackerMutationState();
  recoveryMutationInFlight = true;
  recoveryProblemIds = nextIds;
  const saveResult = options.skipPersist ? { ok: true } : await persist();
  recoveryMutationInFlight = false;
  if (!saveResult.ok) {
    restoreTrackerMutationState(stateBeforeMutation);
    setRecoveryMessage(saveResult.conflict
      ? "Another tab or device changed your tracker. Reload before updating Recovery Lane."
      : saveFailureText(saveResult, "Recovery Lane could not be updated because the save failed."));
    return;
  }
  render();
  if (!options.silent && problem) setRecoveryMessage(`${problem.title} removed from Recovery Lane.`);
}

function maybeGraduateRecoveryProblem(problem) {
  if (!canUseRecoveryLane()) return "";
  if (!problem || !recoveryProblemIds.includes(problem.id)) return "";
  if (clampStage(problem.stage) < RECOVERY_GRADUATION_STAGE) return "";

  recoveryProblemIds = recoveryProblemIds.filter((id) => id !== problem.id);
  return `${problem.title} graduated from Recovery Lane.`;
}

function normalizeRecoveryProblemIds(ids = []) {
  const existingIds = new Set(problems.map((problem) => problem.id));
  return [...new Set((Array.isArray(ids) ? ids : []).filter(Boolean))]
    .filter((id) => existingIds.has(id))
    .filter((id) => {
      const problem = problems.find((item) => item.id === id);
      return problem && clampStage(problem.stage) < RECOVERY_GRADUATION_STAGE;
    })
    .slice(0, RECOVERY_LANE_LIMIT);
}

function setRecoveryMessage(message) {
  if (els.gradeResult) els.gradeResult.textContent = message;
}

function renderMemoryHealth() {
  renderStudyListProgress();
  renderMemoryStarter();
  const evidence = buildMemoryEvidenceModel();
  renderApproachDepthCard();
  renderNewMediumScore();

  renderAttentionTopics(evidence);
  renderEvidenceChart(evidence);
  renderMemoryActivity();
  renderVelocity();
}

// Pace, skills and depth say little after one or two problems, so they wait for a few.
function renderMemoryStarter() {
  const graded = problems.filter((problem) => hasProperGradeHistory(problem)).length;
  const left = MEMORY_DETAIL_PROBLEMS - graded;
  els.memoryStarter.hidden = left <= 0;
  els.memoryStarter.textContent = `Finish ${left}${graded ? " more" : ""} ${left === 1 ? "problem" : "problems"} to see your pace, strengths and gaps.`;
  document.querySelectorAll("[data-memory-later]").forEach((section) => { section.hidden = left > 0; });
}

function renderApproachDepthCard() {
  if (!els.approachDepthCount) return;
  const solvedProblems = problems.filter((problem) =>
    (problem.reviewHistory || []).some((entry) => ["green", "yellow"].includes(entry.grade))
  );
  const solvedEntries = (problem) => problem.reviewHistory.filter((entry) => ["green", "yellow"].includes(entry.grade));
  // Solves where efficiency was left blank or unsure say nothing about how good the code was.
  const recorded = solvedProblems.filter((problem) => solvedEntries(problem).some((entry) =>
    entry.solutionQuality ? !["unknown", "not-applicable"].includes(entry.solutionQuality) : entry.approachTier
  ));
  const efficient = recorded.filter((problem) => solvedEntries(problem).some((entry) =>
    entry.solutionQuality === "expected" ||
    (!entry.solutionQuality && ["interview-alternative", "interview-optimal", "stretch"].includes(entry.approachTier))
  ));
  els.approachDepthCount.textContent = solvedProblems.length && !recorded.length ? "Not recorded yet" : `${efficient.length}/${recorded.length}`;
}

// How often a Medium you had never seen goes well: the closest thing here to an interview.
function renderNewMediumScore() {
  const now = new Date();
  const score = PRACTICE_V2_ENGINE?.unfamiliarMediums?.({
    problems, importHistory: trackerStateExtras.leetcodeImportHistory, today: toIsoDate(now), now: now.toISOString(),
  });
  document.querySelector("#newMediumScore").hidden = !score?.tries;
  if (!score?.tries) return;
  document.querySelector("#newMediumCount").textContent = `${score.alone}/${score.tries}`;
  const untimed = score.alone - score.timed;
  document.querySelector("#newMediumTime").textContent = score.alone
    ? `${score.within} within 30 minutes${untimed ? ` · ${untimed} without a time` : ""}` : "";
  const leftOut = [
    score.noHelpAnswer && `${score.noHelpAnswer} without a help answer`,
    score.unclear && `${score.unclear} with incomplete history`,
  ].filter(Boolean).join(", ");
  document.querySelector("#newMediumGaps").textContent = [
    leftOut && `Left out: ${leftOut}`,
    score.unchecked && `${score.unchecked === score.tries ? "None" : `${score.tries - score.unchecked} of ${score.tries}`} checked against an import`,
  ].filter(Boolean).join(" · ");
}

function renderStudyListProgress() {
  if (!els.listProgressPanel || !els.listProgressCards) return;

  const enabled = isFeatureEnabled("listProgress") && Boolean(PRACTICE_V2_ENGINE?.summarizeStudyListEvidence);
  els.listProgressPanel.hidden = !enabled;
  if (!enabled) {
    els.listProgressCards.innerHTML = "";
    return;
  }

  const allTime = listProgressRange === "all";
  els.listProgressPeriod?.querySelectorAll("[data-list-range]").forEach((button) => {
    const range = button.dataset.listRange === "all" ? "all" : "recent";
    if (range === "recent") button.textContent = `${PRACTICE_V2_EVIDENCE_WINDOW_DAYS} days`;
    button.setAttribute("aria-pressed", String(range === listProgressRange));
  });
  const now = new Date();
  const today = toIsoDate(now);
  const summarize = (catalog) => PRACTICE_V2_ENGINE.summarizeStudyListEvidence({
    problems,
    catalog,
    today,
    now: now.toISOString(),
    windowDays: allTime ? LIST_PROGRESS_ALL_TIME_DAYS : PRACTICE_V2_EVIDENCE_WINDOW_DAYS,
  });
  const lists = Object.values(STUDY_LISTS).map((studyList) => ({
    label: studyList.label,
    summary: summarize(studyList.problems),
  }));
  // The rest of LeetCode, plus your own problems that LeetCode's catalog doesn't have.
  const otherProblems = [
    ...BUILT_IN_CATALOG.catalog.filter((plan) => !plan.listMemberships.includes("neetcode250")),
    ...problems.filter((problem) => !BUILT_IN_CATALOG.match?.(problem)),
  ];
  lists.push({ label: "Beyond NeetCode 250", summary: summarize(otherProblems), other: true });
  const copy = allTime
    ? { qualifier: "" }
    : { qualifier: "recent " };

  const formatCount = (count) => count.toLocaleString("en-US");
  // Out of thousands, a few problems would be under a pixel wide.
  const barStyle = (count, width) => `width: ${width}%${count ? "; min-width: 3px" : ""}`;

  els.listProgressCards.innerHTML = lists
    .map(({ label, summary, other }) => {
      const independentWidth = summary.total ? (summary.independent / summary.total) * 100 : 0;
      const developingWidth = summary.total ? (summary.developing / summary.total) * 100 : 0;
      const ariaLabel = [
        `${label}:`,
        `${summary.independent} ${copy.qualifier}independent,`,
        `${summary.developing} ${copy.qualifier}developing,`,
        `${summary.unmeasured} ${allTime ? "never graded" : "without a current grade"}.`,
      ].join(" ");

      return `
        <article class="list-progress-item${other ? " list-progress-other" : ""}">
          <div class="list-progress-head">
            <div>
              <h3>${escapeHtml(label)}</h3>
            </div>
            <strong class="list-progress-ratio">${summary.measured}/${formatCount(summary.total)}</strong>
          </div>
          <div class="list-progress-track" role="img" aria-label="${escapeAttr(ariaLabel)}">
            <span class="list-progress-independent" style="${barStyle(summary.independent, independentWidth)}"></span>
            <span class="list-progress-developing" style="${barStyle(summary.developing, developingWidth)}"></span>
          </div>
          <div class="list-progress-legend">
            <span><i class="legend-swatch independent" aria-hidden="true"></i><strong>${summary.independent}</strong> independent</span>
            <span><i class="legend-swatch developing" aria-hidden="true"></i><strong>${summary.developing}</strong> developing</span>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderAttentionTopics(evidence = buildMemoryEvidenceModel()) {
  const allTopics = buildAttentionTopics(evidence);
  const topics = allTopics.slice(0, 3);
  els.viewAllTopicsBtn.disabled = allTopics.length === 0;

  if (topics.length === 0) {
    els.attentionTopics.innerHTML = `<p class="memory-empty">No skill gaps are asking for attention right now.</p>`;
    return;
  }

  els.attentionTopics.innerHTML = topics
    .map((topic) => `
        <button class="memory-priority-row" type="button" data-topic-filter="${escapeAttr(topic.topic)}">
          <span>
            <strong>${escapeHtml(topic.topic)}</strong>
            <small>${escapeHtml(sentence(topic.reasons))}</small>
          </span>
          <span aria-hidden="true">&#8594;</span>
        </button>
    `)
    .join("");
}

function sentence(parts) {
  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function openAttentionDialog() {
  renderAttentionTopicRows();
  els.attentionDialog.showModal();
}

function renderAttentionTopicRows() {
  const topics = buildAttentionTopics(buildMemoryEvidenceModel());
  if (topics.length === 0) {
    els.attentionTopicRows.innerHTML = `<p class="memory-empty">No attention topics yet.</p>`;
    return;
  }

  els.attentionTopicRows.innerHTML = topics
    .map((topic) => `
      <button class="attention-topic-row" type="button" data-topic-filter="${escapeAttr(topic.topic)}">
        <span>
          <strong>${escapeHtml(topic.topic)}</strong>
          <em>${attentionLevel(topic)} · Score ${topic.score}</em>
        </span>
        <small>${escapeHtml(topic.reasons.join(" · "))}</small>
      </button>
    `)
    .join("");
}

function filterDashboardByTopic(topic) {
  const targetTopic = canonicalTopic(topic);
  if (!targetTopic) return;
  els.attentionDialog.close();
  diagnosticsTopicFilter = targetTopic;
  navigateToRoute("library");
  renderTopicOptions();
  if (![...els.topicFilter.options].some((option) => option.value === targetTopic)) {
    const opt = document.createElement("option");
    opt.value = targetTopic;
    opt.textContent = targetTopic;
    els.topicFilter.appendChild(opt);
  }
  els.topicFilter.value = targetTopic;
  render();
  scrollProblemsIntoView();
}

function clearDiagnosticsTopicFilter() {
  diagnosticsTopicFilter = "";
  els.topicFilter.value = "all";
  render();
}

function renderFilterBanner() {
  const isActive = diagnosticsTopicFilter && els.topicFilter.value === diagnosticsTopicFilter;
  els.filterBanner.hidden = !isActive;
  if (isActive) els.filterBannerText.textContent = `Filtered to ${diagnosticsTopicFilter} from Memory.`;
}

function scrollProblemsIntoView() {
  requestAnimationFrame(() => {
    document.querySelector(".table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

function buildAttentionTopics(evidence = buildMemoryEvidenceModel()) {
  return evidence.skills
    .map((skill) => {
      const recent = evidence.recentAttempts.filter((attempt) => attempt.skillId === skill.id);
      const latest = recent[0] || null;
      const hasHistoricalEvidence = problems.some((problem) =>
        PRACTICE_V2_ENGINE?.skillIdFor(problem.topic) === skill.id && hasProperGradeHistory(problem),
      );
      const latestRed = latest?.grade === "red";
      const latestYellow = latest?.grade === "yellow";
      const score =
        (latestRed ? 8 : 0) +
        (latestYellow ? 6 : 0) +
        (!skill.checked ? 5 : 0) +
        (!skill.independent ? 4 : 0) +
        (skill.independent && !skill.transferSupported ? 2 : 0);

      return {
        topic: skill.label,
        score,
        checked: skill.checked,
        independent: skill.independent,
        transferSupported: skill.transferSupported,
        hasHistoricalEvidence,
        latestRed,
        latestYellow,
      };
    })
    .filter((topic) => topic.score > 0)
    .map((topic) => ({ ...topic, reasons: buildAttentionReasons(topic) }))
    .sort((a, b) => b.score - a.score || b.hasHistoricalEvidence - a.hasHistoricalEvidence || a.topic.localeCompare(b.topic));
}

function buildAttentionReasons(topic) {
  const reasons = [];
  if (topic.latestRed) reasons.push("couldn’t solve the last one");
  if (topic.latestYellow) reasons.push("the last one needed help or was a struggle");
  if (!topic.checked) reasons.push(topic.hasHistoricalEvidence ? "not practiced in the last 30 days" : "not started");
  if (!topic.independent && (topic.checked || topic.hasHistoricalEvidence)) reasons.push("no recent clean solve on your own");
  if (topic.independent && !topic.transferSupported) reasons.push("transfer not tested yet");
  return reasons.length ? reasons : ["evidence is current"];
}

function attentionLevel(topic) {
  if (topic.score >= 11) return "High";
  if (topic.score >= 6) return "Medium";
  return "Low";
}

function renderEvidenceChart(evidence = buildMemoryEvidenceModel()) {
  const rows = [
    [els.checkedSkillCount, evidence.checkedCount],
    [els.independentSkillCount, evidence.independentCount],
    [els.transferSkillCount, evidence.transferCount],
  ];
  for (const [counter, count] of rows) {
    counter.textContent = `${count}/${evidence.skillCount}`;
    const progress = counter.closest(".evidence-meter").querySelector("progress");
    progress.max = Math.max(evidence.skillCount, 1);
    progress.value = count;
    progress.setAttribute("aria-valuetext", `${count} of ${evidence.skillCount} skills`);
  }
}

function getMemoryActivityBuckets(today, entries) {
  if (memoryActivityDays !== "all") {
    const first = addDays(today, 1 - memoryActivityDays);
    return { unit: "day", keys: Array.from({ length: memoryActivityDays }, (_, index) => toIsoDate(addDays(first, index))) };
  }
  const earliest = entries.reduce((min, entry) => (entry.date < min ? entry.date : min), toIsoDate(today));
  const first = parseIsoDate(earliest);
  const spanDays = Math.round((today - first) / 86400000) + 1;
  if (spanDays <= 60) {
    const length = Math.max(spanDays, 7);
    const start = addDays(today, 1 - length);
    return { unit: "day", keys: Array.from({ length }, (_, index) => toIsoDate(addDays(start, index))) };
  }
  if (spanDays <= 7 * 104) {
    const keys = [];
    for (let week = startOfWeekMonday(first); week <= today; week = addDays(week, 7)) keys.push(toIsoDate(week));
    return { unit: "week", keys };
  }
  const keys = [];
  for (let month = new Date(first.getFullYear(), first.getMonth(), 1); month <= today; month = new Date(month.getFullYear(), month.getMonth() + 1, 1)) {
    keys.push(toIsoDate(month));
  }
  return { unit: "month", keys };
}

function memoryActivityBucketKey(date, unit) {
  if (unit === "day") return date;
  const value = parseIsoDate(date);
  return toIsoDate(unit === "week" ? startOfWeekMonday(value) : new Date(value.getFullYear(), value.getMonth(), 1));
}

function memoryActivityBucketLabel(key, unit, options = {}) {
  const start = parseIsoDate(key);
  if (unit === "month") return start.toLocaleDateString(undefined, { month: "short", year: "numeric" });
  const format = { month: "short", day: "numeric", ...(options.withYear ? { year: "numeric" } : {}) };
  const startLabel = start.toLocaleDateString(undefined, format);
  if (unit === "week" && options.detail) return `${startLabel} – ${addDays(start, 6).toLocaleDateString(undefined, format)}`;
  return startLabel;
}

function renderMemoryActivity() {
  const today = dateOnly(new Date());
  const todayIso = toIsoDate(today);
  const entries = getActivitySessions().filter((entry) => entry.date && entry.date <= todayIso
    && isProperGrade(entry.grade) && isHistoryEntryAtOrBeforeNow(entry));
  const { unit, keys } = getMemoryActivityBuckets(today, entries);
  const days = new Map(keys.map((key) => [key, [0, 0, 0]]));
  const practicedDates = new Set();
  for (const entry of entries) {
    const counts = days.get(memoryActivityBucketKey(entry.date, unit));
    if (!counts) continue;
    const outcome = entry.grade === "red" ? 2 : isIndependentHistoryEntry(entry) ? 0 : 1;
    counts[outcome] += 1;
    practicedDates.add(entry.date);
  }

  const dates = [...days.keys()];
  const totals = [...days.values()].map(([independent, assisted, repair]) => independent + assisted + repair);
  const reps = totals.reduce((sum, total) => sum + total, 0);
  const peak = Math.max(2, 2 * Math.ceil(Math.max(...totals) / 2));
  const allTime = memoryActivityDays === "all";
  const label = (date) => memoryActivityBucketLabel(date, unit, { withYear: allTime });
  const earliest = entries.reduce((min, entry) => (entry.date < min ? entry.date : min), todayIso);
  els.memoryActivityDates.textContent = allTime
    ? (reps ? `Since ${memoryActivityBucketLabel(earliest, "day", { withYear: true })}${unit === "day" ? "" : ` · by ${unit}`}` : "All time")
    : `${label(dates[0])} – ${label(dates.at(-1))}`;
  els.memoryActivityRepCount.textContent = reps;
  els.memoryActivityIndependent.textContent = [...days.values()].reduce((sum, counts) => sum + counts[0], 0);
  els.memoryActivityDayCount.textContent = practicedDates.size;
  els.memoryActivityPeriod.querySelectorAll("[data-memory-days]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.memoryDays === String(memoryActivityDays)));
  });
  els.memoryActivityPlot.hidden = reps === 0;
  els.memoryActivityLabels.hidden = reps === 0;
  els.memoryActivityDetail.hidden = reps === 0;
  els.memoryActivityEmpty.hidden = reps > 0;
  if (!reps) {
    els.memoryActivityBars.replaceChildren();
    return;
  }

  const unitName = { day: "Daily", week: "Weekly", month: "Monthly" }[unit];
  const unitNoun = { day: "days", week: "weeks", month: "months" }[unit];
  els.memoryActivityBars.setAttribute("aria-label", `${unitName} practice. Use left and right arrow keys to move between ${unitNoun}.`);
  const activeDay = els.memoryActivityBars.querySelector('[aria-pressed="true"]');
  const restoreFocus = els.memoryActivityBars.contains(document.activeElement);
  const sameUnit = els.memoryActivityBars.dataset.unit === unit;
  const selectedDate = sameUnit && days.has(activeDay?.dataset.memoryDate) ? activeDay.dataset.memoryDate : dates.at(-1);
  els.memoryActivityBars.dataset.unit = unit;
  els.memoryActivityPeak.textContent = peak;
  els.memoryActivityMidpoint.textContent = peak / 2;
  els.memoryActivityLabels.innerHTML = [dates[0], dates[Math.floor(dates.length / 2)], dates.at(-1)]
    .map((date) => `<span>${escapeHtml(label(date))}</span>`).join("");
  els.memoryActivityBars.style.setProperty("--activity-days", dates.length);
  els.memoryActivityBars.toggleAttribute("data-dense", dates.length > 31);
  els.memoryActivityBars.innerHTML = [...days].map(([date, counts], index) => {
    const description = counts.map((count, grade) => `${count} ${MEMORY_ACTIVITY_OUTCOMES[grade].toLowerCase()}`).join(", ");
    const selected = date === selectedDate;
    const stack = totals[index] ? counts.map((count, grade) => count > 0
      ? `<i class="memory-activity-grade-${grade}" style="height:${count / peak * 100}%"></i>`
      : "").join("") : '<i class="memory-activity-zero"></i>';
    const name = memoryActivityBucketLabel(date, unit, { detail: true, withYear: allTime });
    return `<button type="button" data-memory-date="${date}" data-memory-label="${escapeAttr(name)}" data-counts="${counts.join(",")}" aria-label="${escapeAttr(`${name}: ${description}`)}" aria-pressed="${selected}" tabindex="${selected ? 0 : -1}"><span aria-hidden="true">${stack}</span></button>`;
  }).join("");
  const selected = els.memoryActivityBars.querySelector('[aria-pressed="true"]');
  selectMemoryActivityDay(selected);
  if (restoreFocus) selected.focus({ preventScroll: true });
}

function selectMemoryActivityDay(day) {
  const previous = els.memoryActivityBars.querySelector('[aria-pressed="true"]');
  if (previous && previous !== day) {
    previous.setAttribute("aria-pressed", "false");
    previous.tabIndex = -1;
  }
  day.setAttribute("aria-pressed", "true");
  day.tabIndex = 0;
  const label = day.dataset.memoryLabel
    || parseIsoDate(day.dataset.memoryDate).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const counts = day.dataset.counts.split(",").map(Number);
  els.memoryActivityDetail.innerHTML = `<strong>${escapeHtml(label)}</strong>${counts.map((count, index) => `
    <span><i class="memory-activity-grade-${index}" aria-hidden="true"></i>${count} ${MEMORY_ACTIVITY_OUTCOMES[index].toLowerCase()}</span>
  `).join("")}`;
}

// Weekly pace, running totals and the pace the projection uses. "New" is the first graded rep of a
// problem; "independent" is the first graded rep solved without help.
function buildVelocityModel() {
  const today = dateOnly(new Date());
  const todayIso = toIsoDate(today);
  const entries = getActivitySessions()
    .filter((entry) => entry.date && entry.date <= todayIso && isProperGrade(entry.grade) && isHistoryEntryAtOrBeforeNow(entry))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!entries.length) return null;

  const firstTried = new Map();
  const firstIndependent = new Map();
  const thisWeek = startOfWeekMonday(today);
  const weeks = new Map(Array.from({ length: VELOCITY_WEEKS }, (_, index) =>
    [toIsoDate(addDays(thisWeek, 7 * (index + 1 - VELOCITY_WEEKS))), { fresh: 0, reviews: 0 }]));
  const paceStart = toIsoDate(addDays(today, 1 - VELOCITY_PACE_DAYS));
  let recentReviews = 0;
  for (const entry of entries) {
    const key = entry.problemId || entry.title;
    const isNew = !firstTried.has(key);
    if (isNew) firstTried.set(key, entry.date);
    if (isIndependentHistoryEntry(entry) && !firstIndependent.has(key)) firstIndependent.set(key, entry.date);
    if (!isNew && entry.date >= paceStart) recentReviews += 1;
    const week = weeks.get(toIsoDate(startOfWeekMonday(parseIsoDate(entry.date))));
    if (week) week[isNew ? "fresh" : "reviews"] += 1;
  }

  const historyDays = Math.round((today - parseIsoDate(entries[0].date)) / 86400000) + 1;
  // Someone who started 10 days ago is measured over 10 days, not 28; never over less than a week.
  const paceDays = Math.min(VELOCITY_PACE_DAYS, Math.max(7, historyDays));
  const triedDates = [...firstTried.values()];
  const independentDates = [...firstIndependent.values()];
  const recent = (dates) => dates.filter((date) => date >= paceStart).length;
  const upTo = (dates, date) => dates.filter((value) => value <= date).length;
  const recentTried = recent(triedDates);
  const recentIndependent = recent(independentDates);
  const enoughHistory = historyDays >= 7;
  const model = {
    today,
    weeks,
    paceDays,
    enoughHistory,
    tried: triedDates.length,
    independent: independentDates.length,
    triedPerDay: recentTried / paceDays,
    independentPerDay: recentIndependent / paceDays,
    reviewsPerDay: recentReviews / paceDays,
    canProjectTried: enoughHistory && recentTried >= VELOCITY_MIN_FIRSTS,
    canProjectIndependent: enoughHistory && recentIndependent >= VELOCITY_MIN_FIRSTS,
  };
  model.points = Array.from({ length: VELOCITY_WEEKS + 1 }, (_, index) => {
    const date = addDays(today, 7 * (index - VELOCITY_WEEKS));
    const iso = toIsoDate(date);
    return { date, tried: upTo(triedDates, iso), independent: upTo(independentDates, iso), projected: false };
  });
  if (model.canProjectTried) {
    for (let week = 1; week <= VELOCITY_WEEKS; week += 1) {
      const tried = model.tried + model.triedPerDay * 7 * week;
      model.points.push({
        date: addDays(today, 7 * week),
        tried,
        // Independent solves can catch up with the problems practiced, never pass them.
        independent: model.canProjectIndependent
          ? Math.min(tried, model.independent + model.independentPerDay * 7 * week)
          : null,
        projected: true,
      });
    }
  }
  return model;
}

// Days until a total is reached at the current pace: 0 when already there, null when there's no pace to use.
function velocityDaysTo(model, kind, target) {
  if (target <= model[kind]) return 0;
  if (!model.canProjectTried) return null;
  const triedDays = Math.max(0, (target - model.tried) / model.triedPerDay);
  if (kind === "tried") return Math.ceil(triedDays);
  if (!model.canProjectIndependent) return null;
  return Math.ceil(Math.max(triedDays, (target - model.independent) / model.independentPerDay));
}

function velocityDateText(model, days) {
  if (days === 0) return "Done";
  if (days === null) return "No date yet";
  if (days > VELOCITY_MAX_DAYS) return "2+ years";
  // Past three months, a pace can't point at a single day.
  return addDays(model.today, days)
    .toLocaleDateString(undefined, days > 90 ? { month: "short", year: "numeric" } : { month: "short", day: "numeric" });
}

function nextVelocityMilestone(count) {
  const step = count < 100 ? 25 : count < 500 ? 50 : 100;
  return (Math.floor(count / step) + 1) * step;
}

// The next round number of each kind, plus the study list closest to done.
function velocityMilestones(model) {
  const total = (kind, label) => {
    const target = nextVelocityMilestone(model[kind]);
    return { kind, target, label: `${target} ${label}`, done: model[kind], total: target };
  };
  const items = [total("tried", "practiced"), total("independent", "independent")];
  const today = toIsoDate(model.today);
  const lists = PRACTICE_V2_ENGINE?.summarizeStudyListEvidence ? Object.values(STUDY_LISTS).map((studyList) => ({
    label: studyList.label,
    ...PRACTICE_V2_ENGINE.summarizeStudyListEvidence({
      problems, catalog: studyList.problems, today, now: new Date().toISOString(), windowDays: LIST_PROGRESS_ALL_TIME_DAYS,
    }),
  })) : [];
  const next = lists.filter((list) => list.measured && list.measured < list.total)
    .sort((a, b) => (a.total - a.measured) - (b.total - b.measured))[0];
  if (next) {
    items.push({
      kind: "tried", target: model.tried + next.total - next.measured,
      label: `Try all of ${next.label}`, done: next.measured, total: next.total,
    });
  }
  return items.map((item) => ({ ...item, days: velocityDaysTo(model, item.kind, item.target) }));
}

function velocityTargetValue() {
  const target = Number(els.velocityTarget.value);
  return Number.isInteger(target) && target >= 1 && target <= 4000 ? target : null;
}

function renderVelocity() {
  const model = buildVelocityModel();
  velocityModel = model;
  els.velocityEmpty.hidden = Boolean(model);
  els.velocityContent.hidden = !model;
  els.velocityPeriod.textContent = !model ? "" : model.paceDays === VELOCITY_PACE_DAYS
    ? "Weekly average, last 4 weeks"
    : `Weekly average, last ${model.paceDays} days`;
  if (!model) return;

  const perWeek = (perDay) => String(Math.round(perDay * 70) / 10);
  els.velocityNewPace.textContent = perWeek(model.triedPerDay);
  els.velocityIndependentPace.textContent = perWeek(model.independentPerDay);
  els.velocityReviewPace.textContent = perWeek(model.reviewsPerDay);

  const weeks = [...model.weeks];
  const peak = Math.max(2, 2 * Math.ceil(Math.max(...weeks.map(([, week]) => week.fresh + week.reviews)) / 2));
  const selectedWeek = els.velocityBars.querySelector('[aria-pressed="true"]')?.dataset.velocityWeek;
  const activeWeek = model.weeks.has(selectedWeek) ? selectedWeek : weeks.at(-1)[0];
  const restoreFocus = els.velocityBars.contains(document.activeElement);
  els.velocityPeak.textContent = peak;
  els.velocityMidpoint.textContent = peak / 2;
  els.velocityBars.style.setProperty("--activity-days", weeks.length);
  els.velocityBars.innerHTML = weeks.map(([date, { fresh, reviews }], index) => {
    const name = index === weeks.length - 1 ? "This week" : memoryActivityBucketLabel(date, "week", { detail: true });
    const segments = [["velocity-new", fresh], ["velocity-review", reviews]].filter(([, count]) => count)
      .map(([className, count]) => `<i class="${className}" style="height:${count / peak * 100}%"></i>`).join("");
    const selected = date === activeWeek;
    return `<button type="button" data-velocity-week="${date}" data-label="${escapeAttr(name)}" data-counts="${fresh},${reviews}" aria-label="${escapeAttr(`${name}: ${fresh} new, ${reviews} reviews`)}" aria-pressed="${selected}" tabindex="${selected ? 0 : -1}"><span aria-hidden="true">${segments || '<i class="memory-activity-zero"></i>'}</span></button>`;
  }).join("");
  els.velocityLabels.innerHTML = `<span>${escapeHtml(memoryActivityBucketLabel(weeks[0][0], "week"))}</span><span>This week</span>`;
  const selected = els.velocityBars.querySelector('[aria-pressed="true"]');
  selectVelocityWeek(selected);
  if (restoreFocus) selected.focus({ preventScroll: true });

  els.velocityWaiting.hidden = model.canProjectTried;
  els.velocityWaiting.textContent = model.enoughHistory
    ? `Grade ${VELOCITY_MIN_FIRSTS} new problems within 4 weeks to see where your pace takes you.`
    : "After your first week, you'll see where your pace takes you.";
  els.velocityGoals.hidden = !model.canProjectTried;
  if (model.canProjectTried) {
    if (!els.velocityTarget.value) els.velocityTarget.value = nextVelocityMilestone(nextVelocityMilestone(model.tried));
    renderVelocityTarget();
    els.velocityMilestones.innerHTML = velocityMilestones(model).map((item) => `
      <div class="velocity-goal">
        <span>${escapeHtml(item.label)}</span>
        <strong>${escapeHtml(velocityDateText(model, item.days))}</strong>
        <div class="velocity-goal-track" aria-hidden="true"><i class="velocity-${item.kind === "tried" ? "new" : "independent"}" style="width:${item.done / item.total * 100}%"></i></div>
        <small>${item.total - item.done} to go</small>
      </div>`).join("");
  }
  els.velocityAbout.textContent = "New is the first time you grade a problem here. Independent is the first time you solve it cleanly on your own. Dates assume you keep your current pace, and a study list's date assumes every new problem comes from it.";
  els.velocityTable.innerHTML = '<tr><th scope="col">Date</th><th scope="col">Practiced</th><th scope="col">Independent</th></tr>'
    + model.points.map((point) => `<tr><th scope="row">${escapeHtml(formatPlanDate(toIsoDate(point.date)))}${point.projected ? " (estimate)" : ""}</th><td>${Math.floor(point.tried)}</td><td>${point.independent === null ? "–" : Math.floor(point.independent)}</td></tr>`).join("");
  drawVelocityChart();
}

function selectVelocityWeek(week) {
  const previous = els.velocityBars.querySelector('[aria-pressed="true"]');
  if (previous && previous !== week) {
    previous.setAttribute("aria-pressed", "false");
    previous.tabIndex = -1;
  }
  week.setAttribute("aria-pressed", "true");
  week.tabIndex = 0;
  const [fresh, reviews] = week.dataset.counts.split(",");
  els.velocityDetail.innerHTML = velocityReadout(week.dataset.label, [
    ["new", `${fresh} new`],
    ["review", `${reviews} ${reviews === "1" ? "review" : "reviews"}`],
  ]);
}

// One line under each chart that is both its legend and the values of the selected point.
function velocityReadout(label, values) {
  return `<strong>${escapeHtml(label)}</strong>${values.map(([className, text]) =>
    `<span><i class="velocity-${className}" aria-hidden="true"></i>${escapeHtml(text)}</span>`).join("")}`;
}

function renderVelocityTarget() {
  const model = velocityModel;
  if (!model) return;
  const target = velocityTargetValue();
  els.velocityTarget.setAttribute("aria-invalid", String(target === null));
  els.velocityTargetResult.innerHTML = target === null
    ? "<div><dt>Enter 1 to 4000</dt></div>"
    : [["tried", "new", "Practiced"], ["independent", "independent", "Independent"]].map(([kind, className, label]) =>
      `<div><dt><i class="velocity-${className}" aria-hidden="true"></i>${label}</dt><dd>${escapeHtml(velocityDateText(model, velocityDaysTo(model, kind, target)))}</dd></div>`).join("");
}

function drawVelocityChart() {
  const model = velocityModel;
  const width = els.velocityChart.clientWidth;
  const height = els.velocityChart.clientHeight;
  if (!model || !width || !height) return;
  const pad = { left: 33, right: 8, top: 8, bottom: 23 };
  const { points } = model;
  const values = points.flatMap((point) => [point.tried, point.independent]).filter((value) => value !== null);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000].find((size) => (high - low) / size <= 3) || 1000;
  const min = Math.floor(low / step) * step;
  const max = Math.max(min + step, Math.ceil(high / step) * step);
  const lastWeek = points.length - 1;
  const projecting = lastWeek > VELOCITY_WEEKS;
  const x = (week) => pad.left + week / lastWeek * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - (value - min) / (max - min) * (height - pad.top - pad.bottom);
  const line = (key, from, to) => points.slice(from, to + 1).filter((point) => point[key] !== null)
    .map((point, index) => `${index ? "L" : "M"}${x(from + index).toFixed(1)},${y(point[key]).toFixed(1)}`).join("");

  let svg = "";
  const todayX = x(VELOCITY_WEEKS);
  if (projecting) svg += `<rect class="velocity-future" x="${todayX}" y="${pad.top}" width="${width - pad.right - todayX}" height="${height - pad.top - pad.bottom}"/>`;
  for (let tick = min; tick <= max; tick += step) {
    svg += `<line class="velocity-grid" x1="${pad.left}" x2="${width - pad.right}" y1="${y(tick)}" y2="${y(tick)}"/><text x="${pad.left - 8}" y="${y(tick) + 4}" text-anchor="end">${tick}</text>`;
  }
  const dateLabel = (point) => escapeHtml(point.date.toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  svg += `<text x="${pad.left}" y="${height - 5}">${dateLabel(points[0])}</text>`;
  if (projecting) svg += `<text x="${todayX}" y="${height - 5}" text-anchor="middle">Today</text>`;
  svg += `<text x="${width - pad.right}" y="${height - 5}" text-anchor="end">${projecting ? dateLabel(points.at(-1)) : "Today"}</text>`;
  for (const [key, className] of [["tried", "new"], ["independent", "independent"]]) {
    if (projecting) svg += `<path class="velocity-line velocity-line-${className} velocity-line-ahead" d="${line(key, VELOCITY_WEEKS, lastWeek)}"/>`;
    svg += `<path class="velocity-line velocity-line-${className}" d="${line(key, 0, VELOCITY_WEEKS)}"/>`;
  }
  // The typed goal shows up on the lines when it falls inside the chart.
  const target = velocityTargetValue();
  if (projecting && target !== null) {
    for (const [kind, className] of [["tried", "new"], ["independent", "independent"]]) {
      const days = velocityDaysTo(model, kind, target);
      if (!days || days > VELOCITY_WEEKS * 7) continue;
      svg += `<circle class="velocity-dot velocity-dot-${className}" cx="${x(VELOCITY_WEEKS + days / 7)}" cy="${y(target)}" r="5"/>`;
    }
  }
  const last = points.at(-1);
  const label = `${model.tried} problems practiced and ${model.independent} solved independently today.`
    + (last.projected ? ` In ${VELOCITY_WEEKS} weeks at this pace, about ${Math.floor(last.tried)} practiced${last.independent === null ? "" : ` and ${Math.floor(last.independent)} independent`}.` : "");
  els.velocityChart.innerHTML = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeAttr(label)}">${svg}<line class="velocity-cursor" y1="${pad.top}" y2="${height - pad.bottom}" visibility="hidden"/></svg>`;

  const drawing = els.velocityChart.firstElementChild;
  const cursor = drawing.querySelector(".velocity-cursor");
  const show = (point) => {
    const about = point.projected ? "~" : "";
    els.velocityReadout.innerHTML = velocityReadout(
      point === points[VELOCITY_WEEKS] ? "Today" : point.date.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      [
        ["new", `${about}${Math.floor(point.tried)} practiced`],
        ...(point.independent === null ? [] : [["independent", `${about}${Math.floor(point.independent)} independent`]]),
      ],
    );
  };
  const inspect = (event) => {
    const ratio = (event.clientX - drawing.getBoundingClientRect().left - pad.left) / (width - pad.left - pad.right);
    const week = Math.max(0, Math.min(lastWeek, Math.round(ratio * lastWeek)));
    cursor.setAttribute("x1", x(week));
    cursor.setAttribute("x2", x(week));
    cursor.setAttribute("visibility", "visible");
    show(points[week]);
  };
  drawing.addEventListener("pointerdown", inspect);
  drawing.addEventListener("pointermove", inspect);
  drawing.addEventListener("pointerleave", () => {
    cursor.setAttribute("visibility", "hidden");
    show(points[VELOCITY_WEEKS]);
  });
  show(points[VELOCITY_WEEKS]);
}

function renderDailyPicks(options = {}) {
  if (els.practiceStudyList) els.practiceStudyList.hidden = !isFeatureEnabled("practiceV2");
  if (isFeatureEnabled("practiceV2")) {
    if (els.practiceV0Content) els.practiceV0Content.hidden = true;
    if (els.practiceV2Experience) els.practiceV2Experience.hidden = false;
    const pickOptions = els.todayPanel?.querySelector(".pick-options");
    const dailyIntent = els.todayPanel?.querySelector(".daily-intent");
    if (pickOptions) pickOptions.hidden = true;
    if (dailyIntent) dailyIntent.textContent = "One adaptive rep. The plan decides what matters now.";
    if (els.todaySummary) els.todaySummary.textContent = "Your evidence and recent work guide every pick.";
    renderPracticeV2();
    runPracticeV2Shadow();
    return;
  }
  if (els.practiceV0Content) els.practiceV0Content.hidden = false;
  if (els.practiceV2Experience) els.practiceV2Experience.hidden = true;
  els.habitActionBtn.hidden = false;
  const pickOptions = els.todayPanel?.querySelector(".pick-options");
  const dailyIntent = els.todayPanel?.querySelector(".daily-intent");
  if (pickOptions) pickOptions.hidden = false;
  if (dailyIntent) dailyIntent.textContent = "One review. One optional new problem.";
  dailyPicks = getDailyPicks(options);
  renderRecommendationCard("review", dailyPicks.review);
  renderRecommendationCard("new", dailyPicks.newProblem);
  renderSkipControls();

  const reviewText = dailyPicks.review ? dailyPicks.review.title : "no due review";
  const newText = dailyPicks.newProblem ? dailyPicks.newProblem.title : `no new ${getSelectedStudyList().label} pick`;
  els.todaySummary.textContent = `${reviewText} + ${newText}.`;
  runPracticeV2Shadow();
}

function practiceV2StorageKey() {
  return `leetcode-tracker.practice-v2-runtime.v1.${coldWorkflowOwner()}`;
}

function normalizeSharedPracticeV2Queue(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const recommendation = publicPracticeV2Recommendation(value.recommendation);
  if (!recommendation?.problemId || !value.recommendationDate) return null;
  return {
    version: 1,
    recommendation,
    recommendationDate: String(value.recommendationDate),
    algorithmVersion: String(value.algorithmVersion || ""),
    capacityMinutes: Number(value.capacityMinutes || trainingProfile.defaultSessionMinutes || 45),
    skippedProblemIds: Array.isArray(value.skippedProblemIds) ? [...new Set(value.skippedProblemIds.map(String).filter(Boolean))] : [],
    rotationHistory: Array.isArray(value.rotationHistory) ? cloneState(value.rotationHistory) : [],
    familiarOverrideProblemId: String(value.familiarOverrideProblemId || ""),
    updatedAt: String(value.updatedAt || ""),
  };
}

function sharedPracticeV2QueueFromRuntime(runtime = practiceV2Runtime) {
  const recommendation = publicPracticeV2Recommendation(runtime?.recommendation);
  if (!recommendation?.problemId || runtime?.phase !== "ready") return null;
  return normalizeSharedPracticeV2Queue({
    version: 1,
    recommendation,
    recommendationDate: runtime.recommendationDate || toIsoDate(new Date()),
    algorithmVersion: runtime.recommendation?.algorithmVersion || activePracticeV2AlgorithmVersion(),
    capacityMinutes: runtime.capacityMinutes,
    skippedProblemIds: runtime.skippedProblemIds,
    rotationHistory: runtime.rotationHistory,
    familiarOverrideProblemId: runtime.familiarOverrideProblemId,
    updatedAt: new Date().toISOString(),
  });
}

function hydrateSharedPracticeV2Queue(runtime, queue = practiceV2Queue) {
  if (!queue) return runtime;
  return PRACTICE_V2_WORKFLOW.normalizeRuntime({
    ...runtime,
    phase: "ready",
    chosenInLibrary: false,
    capacityMinutes: queue.capacityMinutes,
    recommendation: { public: queue.recommendation, algorithmVersion: queue.algorithmVersion },
    recommendationDate: queue.recommendationDate,
    expectedRevision: currentRevision,
    skippedProblemIds: queue.skippedProblemIds,
    rotationHistory: queue.rotationHistory,
    familiarOverrideProblemId: queue.familiarOverrideProblemId,
    staleRevision: false,
  });
}

function stageSharedPracticeV2Queue() {
  practiceV2Queue = sharedPracticeV2QueueFromRuntime();
}

function sharedPracticeV2QueueMatchesRuntime() {
  const next = sharedPracticeV2QueueFromRuntime();
  if (!next || !practiceV2Queue) return next === practiceV2Queue;
  return JSON.stringify({ ...next, updatedAt: "" }) === JSON.stringify({ ...practiceV2Queue, updatedAt: "" });
}

function syncSharedPracticeV2Queue() {
  if (practiceV2QueueSyncInFlight || !practiceV2Runtime || practiceV2Runtime.phase !== "ready") return practiceV2QueueSyncInFlight;
  const queueBeforeSync = practiceV2Queue ? cloneState(practiceV2Queue) : null;
  stageSharedPracticeV2Queue();
  writeBrowserFallbackState();
  const queue = practiceV2Queue;
  practiceV2QueueSyncInFlight = enqueueRemoteSave(() => writeSharedPracticeV2Queue(queue))
    .then(async (result) => {
      if (!result.ok) {
        practiceV2Queue = queueBeforeSync;
        if (result.conflict) {
          lastRemoteStateRefreshAt = 0;
          await refreshHostedStateIfIdle();
        }
      }
      return result;
    })
    .finally(() => {
      practiceV2QueueSyncInFlight = null;
    });
  return practiceV2QueueSyncInFlight;
}

async function writeSharedPracticeV2Queue(queue) {
  const revision = currentRevision;
  if (isPersonalTracker() && !sessionChanged) setSaveStatus("saving", "Saving to local file...");
  try {
    const response = await trackerFetch(API_PRACTICE_QUEUE_URL, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        revision,
        practiceV2Queue: queue,
      }),
      signal: AbortSignal.timeout(SAVE_REPLY_TIMEOUT_MS),
    });
    if (response.status === 409) {
      if (isPersonalTracker()) setSaveStatus("warning", "Another tab saved newer tracker data. Reload before saving again.");
      return { ok: false, conflict: true, revision: currentRevision };
    } else if (!response.ok) {
      // A new hosted account has no envelope until its first full save.
      if (!isPersonalTracker() && (response.status === 404 || response.status === 405)) {
        return performRemoteStateSave(buildTrackerStatePayload({ practiceV2Queue: queue }));
      }
      throw new Error(`Recommendation save failed with ${response.status}`); // It may still have been stored.
    } else {
      const data = await response.json();
      lastServerSavedAt = data.savedAt || lastServerSavedAt;
      currentRevision = Number(data.revision || currentRevision);
      if (isPersonalTracker()) setSavedStatus(lastServerSavedAt);
      if (practiceV2Runtime?.phase === "ready") {
        practiceV2Runtime.expectedRevision = currentRevision;
        practiceV2Runtime.staleRevision = false;
      }
      return { ok: true, revision: currentRevision };
    }
  } catch (error) {
    if (!isAbandonedRequest(error)) {
      if (queue?.updatedAt) unconfirmedQueues.set(queue.updatedAt, revision);
      const remoteState = await readStateAfterLostReply();
      if (!isAbandonedRequest() && remoteState && holdsUnconfirmedSave(remoteState)
        && queue?.updatedAt && remoteState.practiceV2Queue?.updatedAt === queue.updatedAt) {
        forgetUnconfirmedSaves();
        currentRevision = Number(remoteState.revision);
        lastServerSavedAt = remoteState.savedAt || lastServerSavedAt;
        if (isPersonalTracker()) setSavedStatus(lastServerSavedAt);
        if (practiceV2Runtime?.phase === "ready") {
          practiceV2Runtime.expectedRevision = currentRevision;
          practiceV2Runtime.staleRevision = false;
        }
        return { ok: true, revision: currentRevision };
      }
    }
    if (isPersonalTracker() && !sessionChanged && !isPageUnloading) {
      setSaveStatus("warning", "Could not save the recommendation. Check that the local tracker is running and reload.");
    }
    return { ok: false, conflict: false, revision: currentRevision };
  }
}

function publicPracticeV2Recommendation(value) {
  const source = value?.public && typeof value.public === "object" ? value.public : value;
  if (!source || typeof source !== "object" || !source.problemId || !source.title) return null;
  const goalTarget = source.goalTarget && typeof source.goalTarget === "object"
    ? {
        id: String(source.goalTarget.id || ""),
        goalType: String(source.goalTarget.goalType || ""),
        targetTier: String(source.goalTarget.targetTier || ""),
        targetComplexity: String(source.goalTarget.targetComplexity || ""),
      }
    : undefined;
  return {
    recommendationId: String(source.recommendationId || ""),
    algorithmVersion: String(source.algorithmVersion || value?.algorithmVersion || ""),
    problemId: String(source.problemId),
    title: String(source.title),
    url: String(source.url || ""),
    difficulty: String(source.difficulty || ""),
    ...(Object.hasOwn(STUDY_LISTS, source.curriculumList) ? { curriculumList: source.curriculumList } : {}),
    ...(Number.isFinite(Number(source.timeBoxMinutes)) && Number(source.timeBoxMinutes) >= 1
      ? { timeBoxMinutes: Math.round(Number(source.timeBoxMinutes)) }
      : {}),
    familiarityLimitReached: Boolean(source.familiarityLimitReached),
    ...(goalTarget ? { goalTarget } : {}),
    evidenceStatus: String(source.evidenceStatus || ""),
    publicReason: String(source.publicReason || ""),
  };
}

function sanitizePracticeV2Completion(value) {
  if (!value || typeof value !== "object") return null;
  const completion = { ...value };
  delete completion.recommendationRationale;
  delete completion.taskType;
  return completion;
}

function sanitizePersistedPracticeV2Runtime(value) {
  if (!value || typeof value !== "object") return null;
  const sanitized = { ...value };
  delete sanitized.private;
  return {
    ...sanitized,
    recommendation: publicPracticeV2Recommendation(value.recommendation),
    completion: sanitizePracticeV2Completion(value.completion),
  };
}

function startedPracticeV2Scope(runtime = practiceV2Runtime) {
  if (!runtime?.attemptId) return null;
  const started = practiceTelemetry.findLast((event) => event.kind === "practice-started" && event.attemptId === runtime.attemptId);
  return started?.studyListScope || null;
}

function restorePrivatePracticeV2Recommendation(publicRecommendation, runtime = practiceV2Runtime) {
  const publicPick = publicPracticeV2Recommendation(publicRecommendation);
  if (!publicPick?.problemId || !PRACTICE_V2_ENGINE) return null;
  const resumingAttempt = ["attempting", "grading", "reflecting", "saving"].includes(runtime?.phase)
    && Boolean(runtime?.attemptId && runtime?.startedAt);
  const recommender = practiceRecommenderForVersion(publicPick.algorithmVersion)
    || (resumingAttempt ? activePracticeV2Recommender() : null);
  if (!recommender) return null;
  const startTime = resumingAttempt ? Date.parse(runtime.startedAt) : NaN;
  // A saved attempt keeps the rules and evidence that applied when it started.
  const at = Number.isFinite(startTime) ? new Date(startTime) : new Date();
  const startScope = resumingAttempt ? startedPracticeV2Scope(runtime) : null;
  const input = {
    state: practiceRecommendationState(),
    useImportExposure: useImportExposure(),
    memoryChecks: isFeatureEnabled("memoryChecks"),
    catalog: practiceV2Catalog(),
    openOutsidePicks: !isFeatureEnabled("reviewedOutsidePicks"),
    releasedFollowUps: !isFeatureEnabled("followUpRules"),
    studyListScope: startScope || practiceScopeValue(),
    capacityMinutes: runtime?.capacityMinutes,
    today: resumingAttempt ? runtime.recommendationDate || toIsoDate(at) : toIsoDate(at),
    now: at.toISOString(),
    pinnedProblemId: publicPick.problemId,
    pinnedRecommendationId: publicPick.recommendationId,
    resumingAttempt,
    includeFamiliarDeferred: Boolean(runtime?.familiarOverrideProblemId),
    activeProblemId: "",
    chosenByUser: Boolean(runtime?.chosenInLibrary),
    skippedProblemIds: runtime?.chosenInLibrary ? [] : runtime?.skippedProblemIds || [],
    problemPreference: "smart",
  };
  let generated = recommender(input);
  if (resumingAttempt && generated?.public?.problemId !== publicPick.problemId && input.studyListScope !== "all") {
    // An in-progress title may be outside a scope selected after the attempt began.
    generated = recommender({ ...input, studyListScope: "all" });
  }
  if (
    generated?.public?.problemId !== publicPick.problemId ||
    (!resumingAttempt && generated.algorithmVersion !== publicPick.algorithmVersion)
  ) return null;
  if (resumingAttempt && publicPick.recommendationId) {
    generated.public.recommendationId = publicPick.recommendationId;
    generated.private.recommendationId = publicPick.recommendationId;
  }
  return generated;
}

function restorePracticeV2Runtime() {
  if (!PRACTICE_V2_WORKFLOW || !isFeatureEnabled("practiceV2")) return;
  let saved = null;
  try {
    const sessionValue = sessionStorage.getItem(practiceV2StorageKey());
    const legacyValue = isPersonalTracker() ? null : localStorage.getItem(practiceV2StorageKey());
    saved = sanitizePersistedPracticeV2Runtime(JSON.parse(sessionValue || legacyValue || "null"));
    if (!sessionValue && legacyValue) {
      sessionStorage.setItem(practiceV2StorageKey(), JSON.stringify(saved));
      localStorage.removeItem(practiceV2StorageKey());
    }
  } catch {
    saved = null;
  }
  // Ready recommendations, exclusions, and restores are cloud state. Ignore a
  // browser-only Ready session when there is no shared queue: it may be a
  // pre-sync session whose temporary skips would otherwise hide a valid rep.
  const savedPhase = saved?.phase === "session-complete" ? "completed" : saved?.phase;
  let hasLocalWork = ["attempting", "grading", "reflecting", "saving", "completed"].includes(savedPhase);
  if (appEnv.authRequired && hasLocalWork) {
    const attemptId = saved.attemptId || saved.completion?.attemptId;
    const recordedGrade = attemptId && (
      sessions.some((entry) => entry.attemptId === attemptId) ||
      problems.some((problem) => problem.reviewHistory?.some((entry) => entry.attemptId === attemptId))
    );
    const recordedStart = attemptId && savedPhase !== "completed" &&
      practiceTelemetry.some((event) => event.kind === "practice-started" && event.attemptId === attemptId);
    // An earlier account may have used the same email on this device.
    hasLocalWork = Boolean(recordedGrade || recordedStart);
    if (!hasLocalWork) saved = null;
  }
  // The rep reached the server but its reply was lost, so there is nothing left to save.
  const storedRep = problems.flatMap((problem) => problem.reviewHistory || [])
    .find((entry) => entry.attemptId && entry.attemptId === (saved?.attemptId || saved?.completion?.attemptId));
  let reloadNotice = "";
  if (storedRep && ["attempting", "grading", "reflecting", "saving"].includes(savedPhase)) {
    reloadNotice = saved.submittedAnswers === practiceV2Answers(saved)
      ? "Your last rep was saved."
      : "Your last rep was saved, but your latest changes may be missing. You can check it in Library.";
  } else if (!storedRep && savedPhase === "completed" && saved?.completion?.attemptId) {
    reloadNotice = "Your last rep is no longer in your history.";
  }
  if (reloadNotice) {
    hasLocalWork = false;
    saved = null;
  }
  if (!hasLocalWork && appEnv.authRequired && !practiceV2Queue) saved = null;
  practiceV2Runtime = PRACTICE_V2_WORKFLOW.normalizeRuntime(saved || {
    capacityMinutes: Number(trainingProfile.defaultSessionMinutes || 45),
    expectedRevision: currentRevision,
  });
  if (!hasLocalWork && practiceV2Queue) {
    practiceV2Runtime = hydrateSharedPracticeV2Queue(practiceV2Runtime);
  }
  if (reloadNotice) practiceV2Runtime.actionNotice = reloadNotice;
  reconcilePracticeV2RuntimeRevision();
  const { phase, recommendation } = practiceV2Runtime;
  if (recommendation && (phase === "ready" || phase === "completed")) {
    // Ready picks are evaluated with the enabled policy when rendered. A
    // completed pick only needs its original policy if the user chooses Undo.
    const publicPick = publicPracticeV2Recommendation(recommendation);
    practiceV2Runtime.recommendation = { public: publicPick, algorithmVersion: publicPick?.algorithmVersion };
  } else if (recommendation) {
    const restoredRecommendation = restorePrivatePracticeV2Recommendation(practiceV2Runtime.recommendation);
    if (restoredRecommendation) {
      practiceV2Runtime = PRACTICE_V2_WORKFLOW.refreshRuntimeRecommendation(practiceV2Runtime, restoredRecommendation);
    } else {
      practiceV2Runtime = {
        ...practiceV2Runtime,
        phase: "ready",
        recommendation: null,
        recommendationDate: "",
        attemptId: "",
        startedAt: "",
        lockedTimeBoxMinutes: null,
        provisionalGrade: "",
        expectedRevision: currentRevision,
        staleRevision: false,
      };
    }
  }
  if (practiceV2Runtime.undoReceipt && practiceV2Runtime.phase === "completed") {
    lastGradeUndo = cloneState(practiceV2Runtime.undoReceipt);
  }
  persistPracticeV2Runtime();
}

function reconcilePracticeV2RuntimeRevision() {
  if (!practiceV2Runtime || !PRACTICE_V2_WORKFLOW?.reconcileRuntimeRevision) return;
  if (practiceV2FamiliarMutationInFlight) {
    practiceV2Runtime.expectedRevision = currentRevision;
    practiceV2Runtime.staleRevision = false;
    persistPracticeV2Runtime();
    return;
  }
  const previousRevision = Number(practiceV2Runtime.expectedRevision || 0);
  const wasStale = Boolean(practiceV2Runtime.staleRevision);
  practiceV2Runtime = PRACTICE_V2_WORKFLOW.reconcileRuntimeRevision(practiceV2Runtime, currentRevision, {
    migratedFromRevision,
  });
  if (
    Number(practiceV2Runtime.expectedRevision || 0) !== previousRevision ||
    Boolean(practiceV2Runtime.staleRevision) !== wasStale
  ) {
    persistPracticeV2Runtime();
  }
}

function practiceV2Answers(runtime) {
  return JSON.stringify([runtime.provisionalGrade, runtime.reflectionDrafts, runtime.approachDraft]);
}

function persistPracticeV2Runtime() {
  if (hostedAccountDeleted || !practiceV2Runtime || !isFeatureEnabled("practiceV2")) return;
  try {
    // Persist the workflow so a reload can resume, but keep lane, pattern, and
    // rationale private. Those fields are regenerated from the current state.
    const persistable = {
      expectedRevision: Number(practiceV2Runtime.expectedRevision ?? currentRevision),
      capacityMinutes: practiceV2Runtime.capacityMinutes,
      skippedProblemIds: Array.isArray(practiceV2Runtime.skippedProblemIds) ? practiceV2Runtime.skippedProblemIds : [],
      rotationHistory: Array.isArray(practiceV2Runtime.rotationHistory) ? cloneState(practiceV2Runtime.rotationHistory) : [],
      familiarOverrideProblemId: String(practiceV2Runtime.familiarOverrideProblemId || ""),
      chosenInLibrary: Boolean(practiceV2Runtime.chosenInLibrary),
      actionNotice: String(practiceV2Runtime.actionNotice || ""),
      staleRevision: Boolean(practiceV2Runtime.staleRevision),
      phase: practiceV2Runtime.phase,
      attemptId: String(practiceV2Runtime.attemptId || ""),
      startedAt: String(practiceV2Runtime.startedAt || ""),
      attemptEndedAt: String(practiceV2Runtime.attemptEndedAt || ""),
      provisionalGrade: String(practiceV2Runtime.provisionalGrade || ""),
      reflectionDrafts: cloneState(practiceV2Runtime.reflectionDrafts),
      approachDraft: cloneState(practiceV2Runtime.approachDraft || {}),
      watcherSuggestion: cloneState(practiceV2Runtime.watcherSuggestion || null),
      watcherAnswered: cloneState(practiceV2Runtime.watcherAnswered || []),
      watcherReview: latestWatcherSuggestion?.attemptId === practiceV2Runtime.attemptId ? cloneState(latestWatcherSuggestion) : null,
      submittedAnswers: String(practiceV2Runtime.submittedAnswers || ""),
      recommendation: publicPracticeV2Recommendation(practiceV2Runtime.recommendation),
      recommendationDate: String(practiceV2Runtime.recommendationDate || ""),
      pendingStart: practiceV2Runtime.pendingStart ? { ...practiceV2Runtime.pendingStart } : null,
      completion: sanitizePracticeV2Completion(practiceV2Runtime.completion),
      undoReceipt: practiceV2Runtime.undoReceipt ? cloneState(practiceV2Runtime.undoReceipt) : null,
    };
    sessionStorage.setItem(practiceV2StorageKey(), JSON.stringify(persistable));
  } catch {
    // Runtime persistence is best effort; evidence remains in tracker state.
  }
}

function clearPracticeV2Runtime() {
  practiceV2Runtime = PRACTICE_V2_WORKFLOW?.createRuntime({
    expectedRevision: currentRevision,
  }) || null;
  try {
    sessionStorage.removeItem(practiceV2StorageKey());
    if (!isPersonalTracker()) localStorage.removeItem(practiceV2StorageKey());
  } catch {
    // Ignore unavailable browser storage in QA reset paths.
  }
}

function practiceV2Catalog() {
  return BUILT_IN_CATALOG.catalog;
}

function activePracticeV2AlgorithmVersion() {
  if (isFeatureEnabled("recommendationV4") && PRACTICE_V2_ENGINE?.recommendNextRepV4) {
    return PRACTICE_V2_ENGINE.V4_ALGORITHM_VERSION;
  }
  if (isFeatureEnabled("recommendationV3") && PRACTICE_V2_ENGINE?.recommendNextRepV3) {
    return PRACTICE_V2_ENGINE.V3_ALGORITHM_VERSION;
  }
  if (isFeatureEnabled("recommendationV22") && PRACTICE_V2_ENGINE?.recommendNextRepV22) {
    return PRACTICE_V2_ENGINE.V22_ALGORITHM_VERSION;
  }
  return isFeatureEnabled("recommendationV2")
    ? PRACTICE_V2_ENGINE?.V2_ALGORITHM_VERSION || "readiness-v2.1"
    : PRACTICE_V2_ENGINE?.ALGORITHM_VERSION || algorithmVersion;
}

// v4 reuses v3's eligibility, scope and familiarity behavior.
function isV3FamilyAlgorithm(version) {
  return Boolean(version) && (version === PRACTICE_V2_ENGINE?.V3_ALGORITHM_VERSION || version === PRACTICE_V2_ENGINE?.V4_ALGORITHM_VERSION);
}

function activePracticeAlgorithmVersion() {
  return isFeatureEnabled("practiceV2")
    ? activePracticeV2AlgorithmVersion()
    : PRACTICE_V2_ENGINE?.ALGORITHM_VERSION || algorithmVersion;
}

function activePracticeV2Recommender() {
  return practiceRecommenderForVersion(activePracticeV2AlgorithmVersion());
}

function practiceRecommenderForVersion(version) {
  if (!version || !PRACTICE_V2_ENGINE) return null;
  if (version === PRACTICE_V2_ENGINE.V4_ALGORITHM_VERSION) return PRACTICE_V2_ENGINE.recommendNextRepV4;
  if (version === PRACTICE_V2_ENGINE.V3_ALGORITHM_VERSION) return PRACTICE_V2_ENGINE.recommendNextRepV3;
  if (version === PRACTICE_V2_ENGINE.V22_ALGORITHM_VERSION) return PRACTICE_V2_ENGINE.recommendNextRepV22;
  if (version === PRACTICE_V2_ENGINE.V2_ALGORITHM_VERSION) return PRACTICE_V2_ENGINE.recommendNextRepV2;
  if (version === PRACTICE_V2_ENGINE.ALGORITHM_VERSION) return PRACTICE_V2_ENGINE.recommendNextRep;
  return null;
}

// Imported history shapes fresh picks wherever imports and v4 are on, in QA and production alike.
// Turning FEATURE_LEETCODE_IMPORT off stops that and leaves the saved history in place.
function useImportExposure() {
  return Boolean(canUseLeetcodeImport() && isFeatureEnabled("recommendationV4")
    && isFeatureEnabled("practiceV2") && PRACTICE_V2_ENGINE?.v4ImportExposure);
}

function practiceRecommendationState(history = getLeetcodeHistory()) {
  const state = buildTrackerStatePayload({}, { includeImportHistory: false });
  if (useImportExposure()) state.leetcodeImportHistory = history;
  return state;
}

function getPracticeV2Recommendation({
  importHistory,
  resetExclusions = false,
  pinnedProblemId = "",
  includeFamiliarDeferred = null,
  allowExclusionReset = true,
  rotateAwayFromProblemId = "",
  afterConsecutiveRepairSkips = false,
  tooEasyProblemId = "",
  tooHardProblemId = "",
  tooLongProblemId = "",
} = {}) {
  if (!PRACTICE_V2_ENGINE || !practiceV2Runtime) return null;
  if (resetExclusions) {
    practiceV2Runtime.skippedProblemIds = [];
    practiceV2Runtime.rotationHistory = (practiceV2Runtime.rotationHistory || [])
      .filter((action) => action.type === "familiarity");
  }
  const shouldIncludeFamiliarDeferred = includeFamiliarDeferred == null
    ? Boolean(practiceV2Runtime.familiarOverrideProblemId)
    : Boolean(includeFamiliarDeferred);
  const input = {
    state: practiceRecommendationState(importHistory),
    useImportExposure: useImportExposure(),
    memoryChecks: isFeatureEnabled("memoryChecks"),
    openOutsidePicks: !isFeatureEnabled("reviewedOutsidePicks"),
    releasedFollowUps: !isFeatureEnabled("followUpRules"),
    catalog: practiceV2Catalog(),
    studyListScope: practiceScopeValue(),
    capacityMinutes: practiceV2Runtime.capacityMinutes,
    today: toIsoDate(new Date()),
    now: new Date().toISOString(),
    activeProblemId: ["attempting", "grading", "reflecting", "saving"].includes(practiceV2Runtime.phase)
      ? practiceV2Runtime.recommendation?.public?.problemId || ""
      : "",
    skippedProblemIds: practiceV2Runtime.skippedProblemIds,
    recentRotationProblemIds: practiceV2Runtime.rotationHistory.slice(-2).map((action) => action.problemId),
    rotateAwayFromProblemId,
    afterConsecutiveRepairSkips,
    tooEasyProblemId,
    tooHardProblemId,
    tooLongProblemId,
    includeFamiliarDeferred: shouldIncludeFamiliarDeferred,
    pinnedProblemId: pinnedProblemId || practiceV2Runtime.familiarOverrideProblemId || "",
    problemPreference: "smart",
  };
  const recommender = activePracticeV2Recommender();
  if (!recommender) return null;
  let recommendation = recommender(input);
  if (allowExclusionReset && !recommendation.public && practiceV2Runtime.skippedProblemIds.length > 0) {
    practiceV2Runtime.skippedProblemIds = [];
    practiceV2Runtime.rotationHistory = (practiceV2Runtime.rotationHistory || [])
      .filter((action) => action.type === "familiarity");
    input.skippedProblemIds = [];
    input.recentRotationProblemIds = practiceV2Runtime.rotationHistory.slice(-2).map((action) => action.problemId);
    recommendation = recommender(input);
  }
  if (isFeatureEnabled("recommendationV22Shadow") && PRACTICE_V2_ENGINE.recommendNextRepV22) {
    const baseline = recommendation.algorithmVersion === PRACTICE_V2_ENGINE.V2_ALGORITHM_VERSION
      ? recommendation : PRACTICE_V2_ENGINE.recommendNextRepV2(input);
    const candidate = recommendation.algorithmVersion === PRACTICE_V2_ENGINE.V22_ALGORITHM_VERSION
      ? recommendation : PRACTICE_V2_ENGINE.recommendNextRepV22(input);
    window.__practiceV22Shadow = {
      baselineId: baseline.public?.problemId || null,
      candidateId: candidate.public?.problemId || null,
      baselineLane: baseline.private?.lane || null,
      candidateLane: candidate.private?.lane || null,
      capacityMinutes: input.capacityMinutes,
    };
  }
  return recommendation;
}

function isPracticeV2RuntimeStale(runtime = practiceV2Runtime) {
  if (!runtime) return false;
  return Boolean(runtime.staleRevision) || Number(runtime.expectedRevision ?? 0) !== currentRevision;
}

async function resetStalePracticeV2Rep() {
  if (!isPracticeV2RuntimeStale() || practiceV2Runtime.phase === "saving"
    || practiceV2FamiliarMutationInFlight || blockTrackerMutationWhileSaving()) return;
  const staleRuntime = practiceV2Runtime;
  const capacity = staleRuntime.capacityMinutes || Number(trainingProfile.defaultSessionMinutes || 45);
  practiceV2FamiliarMutationInFlight = true;
  renderPracticeV2();
  let remoteState;
  try {
    remoteState = await loadRemoteState();
  } catch {
    if (!sessionChanged) setSaveStatus("warning", "Couldn’t load the latest tracker data. Your rep is still here.");
  } finally {
    practiceV2FamiliarMutationInFlight = false;
  }
  if (sessionChanged) return;
  if (!remoteState || practiceV2Runtime !== staleRuntime || blockTrackerMutationWhileSaving()) {
    renderPracticeV2();
    return;
  }
  const reloadedRemote = Number(remoteState.revision || 0) > currentRevision;
  if (reloadedRemote) applyRemoteState(remoteState);
  practiceV2Runtime = PRACTICE_V2_WORKFLOW.createRuntime({
    capacityMinutes: capacity,
    expectedRevision: currentRevision,
    actionNotice: "Started fresh with your latest tracker data.",
  });
  if (practiceV2Queue) {
    practiceV2Runtime = hydrateSharedPracticeV2Queue(practiceV2Runtime);
    practiceV2Runtime.actionNotice = "Started fresh with your latest tracker data.";
  }
  if (els.practiceV2Error) els.practiceV2Error.textContent = "";
  persistPracticeV2Runtime();
  setSavedStatus(lastServerSavedAt);
  if (reloadedRemote) {
    render();
    return;
  }
  renderPracticeV2({ focusStep: true });
  renderMinimumPractice();
}

function ensurePracticeV2Recommendation() {
  if (practiceV2Runtime?.phase !== "ready") return;
  const today = toIsoDate(new Date());
  const atCurrentRevision = !practiceV2Runtime.staleRevision
    && Number(practiceV2Runtime.expectedRevision ?? 0) === currentRevision;
  const { recommendation, recommendationDate } = practiceV2Runtime;
  // Keep a past day's stored pick visible until the user refreshes it.
  if (atCurrentRevision && recommendationDate && recommendationDate !== today) return;

  if (
    !atCurrentRevision ||
    !recommendation?.private ||
    recommendation.algorithmVersion !== activePracticeV2AlgorithmVersion()
  ) {
    const pinnedProblemId = atCurrentRevision ? recommendation?.public?.problemId || "" : "";
    practiceV2Runtime.recommendation = getPracticeV2Recommendation({
      pinnedProblemId,
      allowExclusionReset: !pinnedProblemId,
    });
    practiceV2Runtime.expectedRevision = currentRevision;
    practiceV2Runtime.recommendationDate = today;
    practiceV2Runtime.staleRevision = false;
    persistPracticeV2Runtime();
  }
  if (practiceV2Runtime.recommendation?.public && !sharedPracticeV2QueueMatchesRuntime()) {
    void syncSharedPracticeV2Queue();
  }
}

function invalidateReadyPracticeV2Recommendation() {
  if (!practiceV2Runtime || practiceV2Runtime.phase !== "ready") return;
  practiceV2Runtime.recommendation = null;
  practiceV2Runtime.recommendationDate = "";
  practiceV2Runtime.skippedProblemIds = [];
  practiceV2Runtime.rotationHistory = [];
  practiceV2Runtime.familiarOverrideProblemId = "";
  practiceV2Runtime.actionNotice = "";
  practiceV2Queue = null;
  persistPracticeV2Runtime();
}

function renderPracticeV2({ focusStep = false } = {}) {
  if (!practiceV2Runtime || !els.practiceV2Experience) return;
  ensurePracticeV2Recommendation();
  const phase = practiceV2Runtime.phase === "saving" ? "reflecting" : practiceV2Runtime.phase;
  const recommendation = practiceV2Runtime.recommendation;
  const publicPick = recommendation?.public;
  const noRecommendationReasons = recommendation?.private?.reasonCodes || [];
  const allFamiliarDeferred = noRecommendationReasons.includes("all-candidates-familiar-deferred");
  const canReviewDeferred = isV3FamilyAlgorithm(recommendation?.algorithmVersion)
    ? noRecommendationReasons.includes("familiar-review-available") : allFamiliarDeferred;
  const hardAcquisitionGated = noRecommendationReasons.includes("hard-acquisition-gated");
  const outgoingState = document.activeElement?.closest("[data-v2-state]");
  const focusNextStep = !els.dashboardView.hidden
    && (focusStep || (outgoingState && outgoingState.dataset.v2State !== phase));
  els.habitActionBtn.hidden = Boolean(publicPick) || phase !== "ready";

  els.practiceV2Experience.querySelectorAll("[data-v2-state]").forEach((state) => {
    state.hidden = state.dataset.v2State !== phase;
  });
  const activeStep = { ready: 0, attempting: 1, grading: 2, reflecting: 2, completed: 3 }[phase] || 0;
  els.practiceV2Experience.querySelectorAll("[data-v2-step]").forEach((step, index) => {
    step.classList.toggle("active", index === activeStep);
    step.classList.toggle("complete", index < activeStep);
    if (index === activeStep) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
  });

  if (els.practiceV2Scope) {
    const scope = practiceScopeValue();
    const autoOption = els.practiceV2Scope.querySelector('option[value="auto"]');
    if (autoOption) autoOption.hidden = scope !== "auto" && !isV3FamilyAlgorithm(activePracticeV2AlgorithmVersion());
    els.practiceV2Scope.value = scope;
    els.practiceV2Scope.disabled = phase !== "ready" || practiceV2FamiliarMutationInFlight;
    if (els.practiceScopeHint) {
      els.practiceScopeHint.textContent = phase !== "ready"
        ? "You can change the study list when your next rep is ready."
        : scope === "auto"
          ? "Starts with Blind 75 and mixes in NeetCode 150 and 250."
          : "Your next rep comes from this list.";
    }
  }
  const goalTarget = publicPick?.goalTarget || null;
  if (publicPick) {
    els.practiceV2ReadyTitle.textContent = publicPick.title;
    els.practiceV2Difficulty.textContent = publicPick.difficulty;
    if (els.practiceV2GoalBadgeWrap && els.practiceV2GoalBadge) {
      els.practiceV2GoalBadgeWrap.hidden = !goalTarget;
      els.practiceV2GoalBadge.hidden = !goalTarget;
      els.practiceV2GoalBadge.textContent = goalTarget
        ? goalTarget.targetComplexity || approachTierLabel(goalTarget.targetTier)
        : "";
    }
    const firstPractice = phase === "ready" && isFirstPracticeVisit();
    els.practiceV2Evidence.textContent = publicPick.evidenceStatus;
    const sourceLabel = STUDY_LISTS[publicPick.curriculumList]?.label;
    els.practiceV2Source.hidden = !sourceLabel;
    els.practiceV2Source.textContent = sourceLabel || "";
    els.practiceV2Reason.textContent = firstPractice
      ? `Solve it${isFeatureEnabled("solveEditor") ? "" : " on LeetCode"}, then ${isFeatureEnabled("solveEditor") ? "" : "come back and "}say how it went. That shapes your next pick.`
      : (phase === "ready" && !goalTarget && importedPickContext(publicPick))
        || (phase === "ready" && recommendation?.private?.reasonCodes?.includes("import-medium-assessment")
          ? "You’ve solved problems in this topic on LeetCode. Try a Medium to see what stuck." : "")
        || (phase === "ready" && recommendation?.private?.reasonCodes?.includes("self-rated-medium")
          ? "You said you can solve a Medium in this topic. See how this one goes." : "")
        || publicPick.publicReason || "";
    els.practiceV2AttemptTitle.textContent = publicPick.title;
    if (els.practiceV2AttemptGoalBanner) {
      els.practiceV2AttemptGoalBanner.hidden = !goalTarget;
      els.practiceV2AttemptGoalBanner.textContent = goalTarget
        ? `Follow-up recall goal: ${goalTarget.targetComplexity || approachTierLabel(goalTarget.targetTier)}`
        : "";
    }
    const openUrl = safeUrl(publicPick.url);
    els.practiceV2OpenLink.href = openUrl || "#";
    els.practiceV2OpenLink.hidden = !openUrl;
    els.practiceV2OpenLink.textContent = problemLinkLabel(openUrl);
  } else if (phase === "ready") {
    els.practiceV2ReadyTitle.textContent = "No rep is ready right now.";
    els.practiceV2Difficulty.textContent = "-";
    els.practiceV2Source.hidden = true;
    if (els.practiceV2GoalBadgeWrap) els.practiceV2GoalBadgeWrap.hidden = true;
    const earliestFamiliarDate = recommendation?.private?.earliestFamiliarEligibleAt;
    els.practiceV2Evidence.textContent = allFamiliarDeferred
      ? earliestFamiliarDate
        ? `Your familiar problems are deferred. One can come back from ${formatDate(earliestFamiliarDate)}.`
        : "Your familiar problems are deferred until a later check."
      : hardAcquisitionGated
        ? "Some Hard problems need more foundation practice before they’re eligible."
        : "Reviews in this scope are scheduled for later.";
    els.practiceV2Reason.textContent = canReviewDeferred
      ? "You can review a deferred problem now."
      : "You can change your practice scope or come back when a review is due.";
  }
  const refreshRequired = phase === "ready"
    && Boolean(practiceV2Runtime.recommendationDate)
    && practiceV2Runtime.recommendationDate !== toIsoDate(new Date());
  els.practiceV2BeginBtn.hidden = refreshRequired;
  els.practiceV2BeginBtn.disabled = !publicPick || practiceV2FamiliarMutationInFlight || practiceV2BeginWaiting || refreshRequired;
  els.practiceV2BeginBtn.textContent = practiceV2FamiliarMutationInFlight || practiceV2BeginWaiting ? "Saving..." : "Begin rep";
  if (els.practiceV2RefreshBtn) {
    els.practiceV2RefreshBtn.hidden = !refreshRequired;
    els.practiceV2RefreshBtn.disabled = practiceV2FamiliarMutationInFlight;
  }
  if (els.practiceV2DismissGoalBtn) {
    els.practiceV2DismissGoalBtn.hidden = !publicPick || !goalTarget || phase !== "ready";
    els.practiceV2DismissGoalBtn.disabled = !publicPick || !goalTarget || practiceV2FamiliarMutationInFlight || refreshRequired;
  }
  els.practiceV2ChangeBtn.disabled = !publicPick || practiceV2FamiliarMutationInFlight || refreshRequired;
  els.practiceV2ChangeBtn.textContent = practiceV2FamiliarMutationInFlight ? "Saving..." : "Choose another";
  const canRestorePreviousPick = phase === "ready"
    && Array.isArray(practiceV2Runtime.rotationHistory)
    && practiceV2Runtime.rotationHistory.length > 0
    && !practiceV2FamiliarMutationInFlight
    && !refreshRequired;
  els.practiceV2RestoreBtn.hidden = !canRestorePreviousPick;
  els.practiceV2RestoreBtn.disabled = !canRestorePreviousPick;
  if (els.practiceV2HarderBtn) {
    // One tap for people who arrive already past the first Easy; "Too easy" only leads to harder picks on Auto.
    els.practiceV2HarderBtn.hidden = phase !== "ready" || !isFirstPracticeVisit() || publicPick?.difficulty !== "Easy" ||
      practiceScopeValue() !== "auto" || recommendation?.algorithmVersion !== PRACTICE_V2_ENGINE?.V4_ALGORITHM_VERSION ||
      els.practiceV2ChangeBtn.disabled;
  }
  if (els.practiceV2ReviewDeferredBtn) {
    els.practiceV2ReviewDeferredBtn.hidden = phase !== "ready" || !canReviewDeferred;
    els.practiceV2ReviewDeferredBtn.disabled = practiceV2FamiliarMutationInFlight || refreshRequired;
  }
  if (els.practiceV2ActionStatus) {
    els.practiceV2ActionStatus.textContent = refreshRequired
      ? "This is your previous pick. Refresh to see today’s recommendation before starting."
      : String(practiceV2Runtime.actionNotice || "");
  }
  const showStaleRecovery = ["attempting", "grading", "reflecting"].includes(phase) && isPracticeV2RuntimeStale();
  if (els.practiceV2StaleBanner) els.practiceV2StaleBanner.hidden = !showStaleRecovery;
  if (els.practiceV2ResetStaleBtn) els.practiceV2ResetStaleBtn.disabled = practiceV2FamiliarMutationInFlight || practiceV2Runtime.phase === "saving";
  if (els.practiceV2ErrorResetBtn) {
    els.practiceV2ErrorResetBtn.hidden = !showStaleRecovery || phase !== "reflecting";
    els.practiceV2ErrorResetBtn.disabled = practiceV2FamiliarMutationInFlight || practiceV2Runtime.phase === "saving";
  }

  renderPracticeV2Grade();
  renderPracticeV2Reflection();
  renderPracticeV2Completion();
  clearPracticeV2Spoilers(phase);
  renderSolveEditor(phase, publicPick);
  if (isFeatureEnabled("practiceFocus")) {
    window.PracticeReadyLayout?.render({
      phase,
      hasPick: Boolean(publicPick),
      refreshRequired,
      isGoalRep: Boolean(goalTarget),
    });
  }
  if (focusNextStep) {
    const heading = els.practiceV2Experience.querySelector('[data-v2-state]:not([hidden]) .practice-v2-title');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      const bounds = heading.getBoundingClientRect();
      if (bounds.top < 0 || bounds.top >= window.innerHeight) els.todayPanel.scrollIntoView({ block: "start" });
    }
  }
  maybeShowReleaseNotes();
  maybeShowNewUserSetup();
  maybeShowImportTour();
}

let solveEditorAssets = null;
let solveEditorView = null;
let watcherSuggestionPendingFor = "";

// The editor is large, so it loads only where the feature is on and it can be used.
function renderSolveEditor(phase, pick) {
  if (!isFeatureEnabled("solveEditor")) return;
  const providers = appEnv.interviewerProviders;
  const attemptId = practiceV2Runtime.attemptId || "";
  solveEditorView = {
    phase,
    attemptId,
    slug: /^https:\/\/leetcode\.com\/problems\/([a-z0-9-]+)(?:\/|$)/.exec(safeUrl(pick?.url) || "")?.[1] || "",
    title: pick?.title || "",
    difficulty: pick?.difficulty || "",
    url: safeUrl(pick?.url) || "",
    startedAt: practiceV2Runtime.startedAt || "",
    draftKey: solveEditorStorageKey(),
    // Read now, because the window can be widened while the editor's files load.
    openAtOnce: window.matchMedia("(min-width: 900px)").matches,
    page: els.dashboardView,
    container: els.practiceV2OpenLink.closest(".practice-v2-actions"),
    askInterviewer: isFeatureEnabled("interviewer") && providers?.length ? (turn) => askInterviewer(turn, providers) : null,
    interviewerProviders: providers,
    watcherConsentScope,
    rateReview: rateInterviewerReview,
    onSuggestion: (suggestion) => receiveWatcherSuggestion(attemptId, suggestion),
    onToggleTheme: () => els.themeShortcut?.click(),
    // A paused or reset timer replaces the time measured from start to finish. It can still be changed in Reflect.
    onFinish(minutes) {
      const drafts = practiceV2Runtime.reflectionDrafts;
      if (minutes !== null) drafts.shared.elapsedMinutes = String(minutes);
      movePracticeV2("finish");
    },
  };
  if (!solveEditorAssets) {
    // Also while a pick is ready, so Begin rep opens the editor without a wait. Small screens never show it.
    if (phase !== "attempting" && !(phase === "ready" && window.matchMedia("(min-width: 900px)").matches)) return;
    const load = (tag, props) => new Promise((resolve, reject) => {
      document.head.append(Object.assign(document.createElement(tag), { ...props, onload: resolve, onerror: reject }));
    });
    solveEditorAssets = Promise.all([
      load("link", { rel: "stylesheet", href: "/solve-editor.css?v=own-colors" }),
      load("script", { src: "/solve-debugger.js?v=1" }),
      load("script", { src: "/solve-codemirror.js?v=4" }),
      ...(isFeatureEnabled("interviewer") ? [load("script", { src: "/solve-interviewer.js?v=7" })] : []),
      load("script", { src: "/solve-editor.js?v=12" }),
    ]);
  }
  // Without the editor, the step still offers the link to LeetCode.
  solveEditorAssets.then(() => window.SolveEditor.render(solveEditorView), () => { solveEditorAssets = null; });
}

// Kept as the watcher wrote it, because the suggested grade also depends on the time, which the user can change.
let latestWatcherSuggestion = null;

function applyLatestWatcherSuggestion() {
  latestWatcherSuggestion ||= practiceV2Runtime?.watcherReview || null;
  if (!latestWatcherSuggestion || latestWatcherSuggestion.attemptId !== practiceV2Runtime?.attemptId) return;
  practiceV2Runtime = PRACTICE_V2_WORKFLOW.applyWatcherSuggestion(practiceV2Runtime, latestWatcherSuggestion.suggestion, { slow: isPracticeV2Slow() });
}

// The watcher's review can arrive after Finish. It only drafts answers: the user still picks the grade and saves the rep.
function receiveWatcherSuggestion(attemptId, suggestion) {
  if (practiceV2Runtime?.attemptId !== attemptId) return;
  watcherSuggestionPendingFor = suggestion === "waiting" ? attemptId : "";
  if (!["grading", "reflecting"].includes(practiceV2Runtime.phase)) return;
  if (suggestion && suggestion !== "waiting") {
    latestWatcherSuggestion = { attemptId, suggestion };
    applyLatestWatcherSuggestion();
    persistPracticeV2Runtime();
  }
  if (practiceV2Runtime.phase === "grading") renderPracticeV2Grade();
  else renderPracticeV2Reflection();
}

const WATCHER_FIELD_NAMES = { trouble: "what went wrong", efficiency: "approach efficiency", note: "your note", hard: "what was hard", slip: "a small slip" };

// Marks each answer that is still the watcher's, until the user picks their own.
function markWatcherAnswers() {
  const filled = PRACTICE_V2_WORKFLOW.filledByWatcher(practiceV2Runtime);
  if (practiceV2Runtime.watcherSuggestion?.filled.includes("grade")) filled.push(`grade-${practiceV2Runtime.provisionalGrade}`);
  document.querySelectorAll("[data-ai-mark]").forEach((mark) => { mark.hidden = !filled.includes(mark.dataset.aiMark); });
  return filled.filter((name) => WATCHER_FIELD_NAMES[name]).map((name) => WATCHER_FIELD_NAMES[name]);
}

const isWatcherSuggestionPending = () => Boolean(watcherSuggestionPendingFor) && watcherSuggestionPendingFor === practiceV2Runtime?.attemptId;

function renderWatcherNote(element, text) {
  if (!element || element.textContent === text) return;
  element.hidden = !text;
  element.textContent = text;
}

const postToInterviewer = (path, body, providers) => fetch(`/api/interviewer${path}`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Tracker-Session": hostedSessionBinding, ...(providers ? { "X-Interviewer-Providers": providers.join(",") } : {}) },
  body: JSON.stringify(body),
});

// A lost rating isn't worth interrupting anyone for.
const rateInterviewerReview = (id, useful) => postToInterviewer(`/reviews/${id}/useful`, { useful }).catch(() => {});

async function askInterviewer(turn, providers) {
  try {
    const response = await postToInterviewer("", turn, providers);
    const reply = await response.json();
    if (response.ok) return { ok: true, ...reply };
    if (reply.reason === "providers") return { ok: false, reason: "providers" };
    return { ok: false, reason: response.status === 401 || response.status === 409 ? "session" : reply.reason };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

function solveEditorStorageKey() {
  return `${practiceV2StorageKey()}.code`;
}

function practiceScopeValue() {
  const scope = practicePlan?.studyListScope || trainingProfile?.studyListScope;
  return STATE_V5?.STUDY_LIST_SCOPES?.includes(scope) ? scope : "auto";
}

function hasLeetcodePremium() {
  return trainingProfile?.leetcodePremium === true;
}

function renderLeetcodePremiumSetting() {
  if (els.leetcodePremiumToggle) els.leetcodePremiumToggle.checked = hasLeetcodePremium();
  if (els.leetcodePremiumStatus) {
    els.leetcodePremiumStatus.textContent = hasLeetcodePremium()
      ? "Premium problems can be picked, and their reviews come back."
      : "Practice skips Premium problems and their reviews. Your history on them is kept.";
  }
}

// Saved with the training profile. A waiting pick is cleared so the next one follows the new
// setting; an attempt already in progress is left alone.
function setLeetcodePremium(enabled) {
  if (blockTrackerMutationWhileSaving()) {
    renderLeetcodePremiumSetting();
    return;
  }
  trainingProfile = { ...trainingProfile, leetcodePremium: Boolean(enabled) };
  if (practiceV2Runtime?.phase === "ready") {
    practiceV2Runtime.recommendation = null;
    practiceV2Runtime.recommendationDate = "";
    practiceV2Runtime.skippedProblemIds = [];
    practiceV2Runtime.rotationHistory = [];
    practiceV2Runtime.actionNotice = "";
    persistPracticeV2Runtime();
  }
  renderLeetcodePremiumSetting();
  render();
  void persist();
}

function changePracticeV2Scope() {
  if (!practiceV2Runtime || practiceV2Runtime.phase !== "ready" || !els.practiceV2Scope || practiceV2FamiliarMutationInFlight) return;
  const nextScope = els.practiceV2Scope.value;
  if (!STATE_V4?.STUDY_LIST_SCOPES?.includes(nextScope) || nextScope === practiceScopeValue()) return;
  practicePlan = { ...practicePlan, studyListScope: nextScope };
  practiceV2Runtime.recommendation = null;
  practiceV2Runtime.recommendationDate = "";
  practiceV2Runtime.skippedProblemIds = [];
  practiceV2Runtime.rotationHistory = [];
  practiceV2Runtime.familiarOverrideProblemId = "";
  practiceV2Runtime.actionNotice = "";
  persistPracticeV2Runtime();
  renderPracticeV2();
  renderMinimumPractice();
  void persist();
}

function clearPracticeV2Spoilers(phase) {
  if (phase !== "reflecting" && els.practiceV2LadderPicker) {
    els.practiceV2LadderPicker.replaceChildren();
    delete els.practiceV2LadderPicker.dataset.problemId;
  }
  if (phase !== "reflecting" && els.practiceV2GoalRevealHint) {
    els.practiceV2GoalRevealHint.textContent = "";
  }
  if (phase !== "reflecting" && els.practiceV2SaveGoalTarget) {
    els.practiceV2SaveGoalTarget.textContent = "";
  }
  if (phase === "completed") return;
  if (els.practiceV2CompleteSkill) els.practiceV2CompleteSkill.textContent = "";
  if (els.practiceV2CompleteEvidence) els.practiceV2CompleteEvidence.textContent = "";
  if (els.practiceV2CompleteReview) els.practiceV2CompleteReview.textContent = "";
  if (els.practiceV2CompleteSummary) els.practiceV2CompleteSummary.textContent = "";
  if (els.practiceV2CompleteGoal) els.practiceV2CompleteGoal.textContent = "";
}

function movePracticeV2(event) {
  if (!practiceV2Runtime || !PRACTICE_V2_WORKFLOW) return;
  const previousPhase = practiceV2Runtime.phase;
  const result = PRACTICE_V2_WORKFLOW.transition(practiceV2Runtime, event);
  if (!result.ok) return;
  practiceV2Runtime = result.runtime;
  if (els.practiceV2Error) els.practiceV2Error.textContent = "";
  if (event === "finish") {
    practiceV2Runtime.attemptEndedAt = new Date().toISOString();
  } else if (event === "back" && previousPhase === "grading") {
    practiceV2Runtime.attemptEndedAt = "";
  } else if (event === "cancel") {
    practiceV2Runtime.startedAt = "";
    practiceV2Runtime.attemptEndedAt = "";
    practiceV2Runtime.attemptId = "";
    practiceV2Runtime.lockedTimeBoxMinutes = null;
    practiceV2Runtime.actionNotice = "";
    if (practiceV2Runtime.chosenInLibrary) {
      // Practice goes back to the pick it had before, which the shared queue still holds.
      practiceV2Runtime.chosenInLibrary = false;
      practiceV2Runtime.recommendation = null;
      practiceV2Runtime.recommendationDate = "";
      if (!isPracticeV2RuntimeStale()) practiceV2Runtime = hydrateSharedPracticeV2Queue(practiceV2Runtime);
    }
    if (isPracticeV2RuntimeStale()) {
      invalidateReadyPracticeV2Recommendation();
      practiceV2Runtime.expectedRevision = currentRevision;
      practiceV2Runtime.staleRevision = false;
    }
    if (appEnv.authRequired) void refreshHostedStateIfIdle();
  }
  persistPracticeV2Runtime();
  renderPracticeV2({ focusStep: true });
  renderMinimumPractice();
}

async function displayedPickSurvivesQueueSave() {
  const displayed = practiceV2Runtime?.recommendation?.public?.recommendationId;
  const result = await practiceV2QueueSyncInFlight;
  // Scope changes can enqueue a full state save behind the lightweight queue write.
  await remoteSaveTail;
  return result?.ok && Boolean(displayed) && practiceV2Runtime?.phase === "ready"
    && displayed === practiceV2Runtime.recommendation?.public?.recommendationId;
}

function rollbackFailedPracticeV2Mutation(stateBeforeMutation, saveResult, { conflictMessage, failureMessage }) {
  restoreTrackerMutationState(stateBeforeMutation);
  // Navigation/reload aborts should not persist an error banner into localStorage.
  if (!saveResult?.aborted) {
    practiceV2Runtime.actionNotice = saveResult?.unconfirmed
      ? "We couldn’t confirm that this was saved. Check your connection, then try again. It won’t be recorded twice."
      : saveResult?.conflict ? conflictMessage : failureMessage;
    persistPracticeV2Runtime();
  }
  renderPracticeV2();
}

async function displayedPickSurvivesEarlierSaves() {
  const displayed = practiceV2Runtime?.recommendation?.public?.recommendationId;
  practiceV2BeginWaiting = true;
  renderPracticeV2();
  let survives = false;
  try {
    survives = !practiceV2QueueSyncInFlight || await displayedPickSurvivesQueueSave();
    await earlierSavesDone();
  } finally {
    practiceV2BeginWaiting = false;
    renderPracticeV2();
  }
  return survives && Boolean(displayed) && practiceV2Runtime?.phase === "ready"
    && displayed === practiceV2Runtime.recommendation?.public?.recommendationId;
}

async function beginPracticeV2Rep() {
  if (practiceV2BeginWaiting) return;
  if (remoteSavePendingCount > 0 && !(await displayedPickSurvivesEarlierSaves())) return;
  if (
    !practiceV2Runtime?.recommendation?.public ||
    practiceV2FamiliarMutationInFlight ||
    blockTrackerMutationWhileSaving()
  ) return;
  if (practiceV2Runtime.recommendationDate !== toIsoDate(new Date())) {
    renderPracticeV2();
    return;
  }
  if (isPracticeV2RuntimeStale()) {
    invalidateReadyPracticeV2Recommendation();
    practiceV2Runtime.expectedRevision = currentRevision;
    practiceV2Runtime.staleRevision = false;
    persistPracticeV2Runtime();
    renderPracticeV2();
    return;
  }
  await startPracticeV2Rep(cloneState(practiceV2Runtime.recommendation));
}

// Returns an empty string once the rep has started, or what went wrong.
async function startPracticeV2Rep(recommendation, { chosenInLibrary = false } = {}) {
  // Pressing Begin again after a lost reply is the same start, even after a reload.
  const today = toIsoDate(new Date());
  const pending = practiceV2Runtime.pendingStart;
  const attemptId = pending?.problemId === recommendation.public.problemId && pending.date === today
    ? pending.attemptId : crypto.randomUUID();
  practiceV2Runtime.pendingStart = { attemptId, problemId: recommendation.public.problemId, date: today };
  persistPracticeV2Runtime();
  const stateBeforeMutation = captureTrackerMutationState();
  const now = new Date().toISOString();
  practiceTelemetry = PRACTICE_V2_WORKFLOW.retainPracticeTelemetry([
    ...practiceTelemetry.filter((event) => event.kind !== "practice-started" || event.attemptId !== attemptId),
    {
      id: crypto.randomUUID(),
      kind: "practice-started",
      date: toIsoDate(new Date()),
      occurredAt: now,
      source: "practice-v2",
      attemptId,
      problemId: recommendation.public.problemId,
      recommendationId: recommendation.public.recommendationId,
      algorithmVersion: recommendation.algorithmVersion,
      experience: recommendation.private?.experience || "",
      taskType: recommendation.private?.taskType || "",
      studyListScope: practicePlan.studyListScope || "",
      ...(chosenInLibrary ? { chosenInLibrary: true } : {}),
    },
  ], now);
  practiceV2FamiliarMutationInFlight = true;
  renderPracticeV2();
  writeBrowserFallbackState();
  const saveResult = await saveRemoteState();
  practiceV2FamiliarMutationInFlight = false;
  if (!saveResult.ok) {
    rollbackFailedPracticeV2Mutation(stateBeforeMutation, saveResult, {
      conflictMessage: "Another tab or device changed your tracker. Reload before starting this rep.",
      failureMessage: "This start could not be recorded. Try again when your connection is stable.",
    });
    return practiceV2Runtime.actionNotice || "This rep could not be started. Reload and try again.";
  }
  if (chosenInLibrary) {
    practiceV2Runtime.recommendation = recommendation;
    practiceV2Runtime.recommendationDate = today;
    navigateToRoute("dashboard");
  }
  practiceV2Runtime.chosenInLibrary = chosenInLibrary;
  practiceV2Runtime.pendingStart = null;
  practiceV2Runtime.attemptId = attemptId;
  practiceV2Runtime.startedAt = now;
  practiceV2Runtime.attemptEndedAt = "";
  practiceV2Runtime.expectedRevision = currentRevision;
  practiceV2Runtime.staleRevision = false;
  movePracticeV2("begin");
  return "";
}

// The same rules, evidence and saved format as a Practice pick, for a problem the user chose themselves.
function recommendationForChosenProblem(problem) {
  const recommender = activePracticeV2Recommender();
  if (!recommender) return null;
  const tracked = problems.find((item) => item.id === problem.id);
  const input = {
    state: practiceRecommendationState(),
    useImportExposure: useImportExposure(),
    memoryChecks: isFeatureEnabled("memoryChecks"),
    openOutsidePicks: !isFeatureEnabled("reviewedOutsidePicks"),
    releasedFollowUps: !isFeatureEnabled("followUpRules"),
    catalog: practiceV2Catalog(),
    capacityMinutes: practiceV2Runtime.capacityMinutes,
    today: toIsoDate(new Date()),
    now: new Date().toISOString(),
    pinnedProblemId: tracked?.id || problemIdentitySlug(problem),
    chosenByUser: true,
    problemPreference: "smart",
  };
  const isChosen = (pick) => pick && (pick.problemId === input.pinnedProblemId || slugFromUrl(pick.url) === problemIdentitySlug(problem));
  // A problem outside the study list in use is only found when every list is open.
  return [practiceScopeValue(), "all"]
    .map((studyListScope) => recommender({ ...input, studyListScope }))
    .find((result) => isChosen(result?.public)) || null;
}

const isPracticeV2Busy = () => ["attempting", "grading", "reflecting", "saving"].includes(practiceV2Runtime?.phase);

// Imported problems that LeetCode's algorithm catalog doesn't have, such as SQL ones, can't be saved as a rep.
function canSolveFromLibrary(problem) {
  return isFeatureEnabled("practiceV2") && Boolean(practiceV2Runtime) &&
    (problems.some((item) => item.id === problem.id) || Boolean(BUILT_IN_CATALOG.match?.(problem)));
}

// Library problems as the table shows them, including ones that were never tried.
function libraryProblem(id, slug) {
  return problems.find((problem) => problem.id === id) || problemsWithLeetcodeLibraryHistory().find((problem) => problemIdentitySlug(problem) === slug) ||
    BUILT_IN_CATALOG.catalog.filter((plan) => plan.slug === slug)
      .map((plan) => ({ ...plan, id: `catalog:${slug}`, titleSlug: slug, status: "todo", stage: 0, catalogOnly: true }))[0] || null;
}

async function solveFromLibrary(problem, button) {
  if (!problem || !canSolveFromLibrary(problem) || practiceV2BeginWaiting || practiceV2FamiliarMutationInFlight) return;
  if (isPracticeV2MidAttempt(problem)) {
    closeProblemDialog();
    navigateToRoute("dashboard");
    renderPracticeV2({ focusStep: true });
    return;
  }
  if (isPracticeV2Busy()) {
    if (!els.problemDialog.open) openDialog(problem.id, problemIdentitySlug(problem));
    return;
  }
  const label = button.textContent;
  const report = (message) => {
    setProblemDialogStatus(message);
    setLibraryActionStatus(message);
    if (!els.problemDialog.open) els.libraryActionStatus?.scrollIntoView({ block: "center" });
  };
  button.disabled = true;
  button.textContent = "Starting…";
  report("");
  practiceV2BeginWaiting = true;
  let error = "";
  try {
    await practiceV2QueueSyncInFlight;
    await earlierSavesDone();
    if (els.problemDialog.open && els.problemId.value && hasUnsavedProblemEditorChanges() &&
      !(await saveProblem(null, { keepOpen: true }))) return;
    if (practiceV2Runtime.phase === "completed") {
      getNextPracticeV2Rep();
      await practiceV2QueueSyncInFlight;
      await earlierSavesDone();
    }
    if (isPracticeV2RuntimeStale()) {
      invalidateReadyPracticeV2Recommendation();
      practiceV2Runtime.expectedRevision = currentRevision;
      practiceV2Runtime.staleRevision = false;
    }
    const recommendation = practiceV2Runtime.phase === "ready" && !blockTrackerMutationWhileSaving()
      ? recommendationForChosenProblem(problem) : null;
    error = recommendation ? await startPracticeV2Rep(recommendation, { chosenInLibrary: true })
      : "This rep could not be started. Reload and try again.";
    if (!error) closeProblemDialog();
  } finally {
    practiceV2BeginWaiting = false;
    button.disabled = false;
    button.textContent = label;
    renderPracticeV2();
  }
  if (error) report(error);
}

async function refreshPracticeV2Recommendation() {
  if (!practiceV2Runtime || practiceV2Runtime.phase !== "ready" || practiceV2FamiliarMutationInFlight) return;
  const stateBeforeMutation = captureTrackerMutationState();
  const today = toIsoDate(new Date());
  practiceV2Runtime.recommendation = getPracticeV2Recommendation({ resetExclusions: true });
  practiceV2Runtime.recommendationDate = today;
  practiceV2Runtime.actionNotice = "";
  stageSharedPracticeV2Queue();
  practiceV2FamiliarMutationInFlight = true;
  renderPracticeV2();
  writeBrowserFallbackState();
  const saveResult = await saveRemoteState();
  practiceV2FamiliarMutationInFlight = false;
  if (!saveResult.ok) {
    rollbackFailedPracticeV2Mutation(stateBeforeMutation, saveResult, {
      conflictMessage: "Another device changed your tracker. Reload before refreshing.",
      failureMessage: "The refreshed recommendation could not be saved. Your previous pick is still here.",
    });
    return;
  }
  practiceV2Runtime.expectedRevision = currentRevision;
  practiceV2Runtime.staleRevision = false;
  practiceV2Runtime.actionNotice = practiceV2Runtime.recommendation?.public
    ? "Recommendation refreshed."
    : "Recommendation refreshed. No eligible rep is available right now.";
  persistPracticeV2Runtime();
  render();
}

async function dismissActivePracticeV2Goal() {
  if (practiceV2QueueSyncInFlight && !(await displayedPickSurvivesQueueSave())) return;
  const publicPick = practiceV2Runtime?.recommendation?.public;
  const goalTarget = publicPick?.goalTarget;
  if (
    !publicPick?.problemId ||
    !goalTarget?.id ||
    practiceV2Runtime?.phase !== "ready" ||
    practiceV2FamiliarMutationInFlight ||
    blockTrackerMutationWhileSaving()
  ) return;

  const stateBeforeMutation = captureTrackerMutationState();
  const now = new Date().toISOString();
  practiceGoals = (practiceGoals || []).map((goal) => (
    goal.id === goalTarget.id ? { ...goal, status: "dismissed", resolvedAt: now, updatedAt: now } : goal
  ));
  practiceTelemetry = PRACTICE_V2_WORKFLOW.retainPracticeTelemetry([
    ...practiceTelemetry,
    {
      id: crypto.randomUUID(),
      kind: "goal-dismissed",
      date: toIsoDate(new Date()),
      occurredAt: now,
      problemId: publicPick.problemId,
      goalId: goalTarget.id,
      source: "practice-v2",
    },
  ], now);
  practiceV2Runtime.recommendation = getPracticeV2Recommendation();
  practiceV2Runtime.recommendationDate = toIsoDate(new Date());
  practiceV2Runtime.staleRevision = false;
  stageSharedPracticeV2Queue();
  practiceV2FamiliarMutationInFlight = true;
  practiceV2Runtime.actionNotice = "";
  renderPracticeV2();
  writeBrowserFallbackState();
  const saveResult = await saveRemoteState();
  practiceV2FamiliarMutationInFlight = false;
  if (!saveResult.ok) {
    rollbackFailedPracticeV2Mutation(stateBeforeMutation, saveResult, {
      conflictMessage: "Another tab or device changed your tracker. Reload before dismissing this goal.",
      failureMessage: "Could not dismiss the goal right now. Your current pick is unchanged.",
    });
    return;
  }
  practiceV2Runtime.expectedRevision = currentRevision;
  practiceV2Runtime.actionNotice = "Follow-up goal dismissed.";
  persistPracticeV2Runtime();
  render();
}

// What the skip reasons ask of the next pick. "Too easy" and "Too hard" together cancel out.
function skipFitInput(skipReasons, problemId) {
  const tooEasy = skipReasons.includes("too-easy");
  const tooHard = skipReasons.includes("too-hard");
  return {
    tooEasyProblemId: tooEasy && !tooHard ? problemId : "",
    tooHardProblemId: tooHard && !tooEasy ? problemId : "",
    tooLongProblemId: skipReasons.includes("too-time-consuming") && !tooEasy ? problemId : "",
  };
}

async function markPracticeV2Familiar(today, skipReasons, skipFeedback) {
  const stateBeforeMutation = captureTrackerMutationState();
  const recommendation = cloneState(practiceV2Runtime.recommendation);
  const currentId = recommendation.public.problemId;
  const eventId = crypto.randomUUID();
  const { problem } = materializeFamiliarPracticeV2Problem();
  if (!problem || !PRACTICE_V2_ENGINE?.calculateFamiliarityTransition) {
    restoreTrackerMutationState(stateBeforeMutation);
    practiceV2Runtime.actionNotice = "This recommendation changed. Choose a fresh rep and try again.";
    persistPracticeV2Runtime();
    renderPracticeV2();
    return;
  }
  const result = PRACTICE_V2_WORKFLOW.markFamiliar(practiceV2Runtime, currentId, eventId, problem.id);
  if (!result.ok) {
    restoreTrackerMutationState(stateBeforeMutation);
    return;
  }

  const now = new Date().toISOString();
  const transition = PRACTICE_V2_ENGINE.calculateFamiliarityTransition(problem, { today, now });
  const familiarityEntry = {
    id: eventId,
    kind: "familiarity",
    date: today,
    occurredAt: now,
    createdAt: now,
    recommendationId: recommendation.public.recommendationId,
    algorithmVersion: recommendation.algorithmVersion,
    source: "practice-v2",
    priorGrade: transition.priorGrade,
    priorNextReview: transition.priorNextReview,
    intervalDays: transition.intervalDays,
    eligibleAgainAt: transition.eligibleAgainAt,
    familiaritySequence: transition.familiaritySequence,
    revokedAt: "",
  };
  problems = problems.map((item) => item.id === problem.id
    ? normalizeProblem({
        ...item,
        status: isAttempted(item) ? item.status : "todo",
        reviewHistory: [...(item.reviewHistory || []), familiarityEntry],
        updatedAt: now,
      })
    : item);

  practiceV2Runtime = result.runtime;
  practiceV2Runtime.recommendation = getPracticeV2Recommendation({
    rotateAwayFromProblemId: skipReasons.includes("repeated-topic") ? problem.id : "",
    ...skipFitInput(skipReasons, problem.id),
  });
  practiceV2Runtime.recommendationDate = today;
  practiceV2Runtime.staleRevision = false;
  const nextRecommendation = practiceV2Runtime.recommendation;
  practiceTelemetry = PRACTICE_V2_WORKFLOW.retainPracticeTelemetry([
    ...practiceTelemetry,
    {
      id: eventId,
      kind: "choose-another-familiar",
      date: today,
      occurredAt: now,
      source: "practice-v2",
      problemId: currentId,
      recommendationId: recommendation.public.recommendationId,
      algorithmVersion: recommendation.algorithmVersion,
      studyListScope: practicePlan.studyListScope || "",
      nextProblemId: nextRecommendation?.public?.problemId || "",
      nextRecommendationId: nextRecommendation?.public?.recommendationId || "",
      priorTaskType: recommendation.private?.taskType || "",
      nextTaskType: nextRecommendation?.private?.taskType || "",
      rotationOutcome: nextRecommendation?.public ? "rotated" : "no-alternative",
      skipReasons,
      skipFeedback,
      restoredAt: "",
    },
  ], now);
  stageSharedPracticeV2Queue();
  practiceV2FamiliarMutationInFlight = true;
  practiceV2Runtime.actionNotice = "";
  renderPracticeV2();
  writeBrowserFallbackState();
  const saveResult = await saveRemoteState();
  practiceV2FamiliarMutationInFlight = false;
  if (!saveResult.ok) {
    rollbackFailedPracticeV2Mutation(stateBeforeMutation, saveResult, {
      conflictMessage: "Another tab or device changed your tracker. Reload before marking this problem familiar.",
      failureMessage: "Familiarity could not be saved. This recommendation is still here so you can try again.",
    });
    return;
  }

  practiceV2Runtime.expectedRevision = currentRevision;
  practiceV2Runtime.actionNotice = `Marked familiar. ${recommendation.public.title} can come back from ${formatDate(transition.eligibleAgainAt)}.`;
  persistPracticeV2Runtime();
  render();
}

function openPracticeV2Skip() {
  const pick = practiceV2Runtime?.recommendation?.public;
  if (!pick || practiceV2Runtime.phase !== "ready" || !els.practiceV2SkipDialog || !els.practiceV2SkipForm) return;
  els.practiceV2SkipForm.reset();
  els.practiceV2SkipForm.dataset.recommendationId = pick.recommendationId;
  const familiarReason = els.practiceV2SkipFamiliarReason;
  familiarReason.disabled = !canMarkPracticeV2Familiar(pick);
  familiarReason.closest("label").hidden = familiarReason.disabled;
  updatePracticeV2SkipSubmit();
  els.practiceV2SkipDialog.showModal();
}

function canMarkPracticeV2Familiar(pick) {
  return Boolean(pick && !pick.goalTarget && !pick.familiarityLimitReached);
}

function readPracticeV2SkipFeedback(form) {
  const formData = new FormData(form);
  return PRACTICE_V2_WORKFLOW.validateSkipFeedback({
    reasons: formData.getAll("skipReasons"),
    energy: formData.get("feedbackEnergy"),
    otherExplanation: formData.get("feedbackExplanation"),
  });
}

function updatePracticeV2SkipSubmit() {
  const { ok, feedback } = readPracticeV2SkipFeedback(els.practiceV2SkipForm);
  const showOther = feedback.reasons.includes("other");
  if (els.practiceV2SkipFitHint) {
    const { tooHardProblemId: tooHard, tooLongProblemId: tooLong } = skipFitInput(feedback.reasons, "current");
    const adaptsDifficulty = practiceScopeValue() === "auto" && !feedback.reasons.includes("too-hard") &&
      isV3FamilyAlgorithm(practiceV2Runtime?.recommendation?.algorithmVersion);
    const isV4 = practiceV2Runtime?.recommendation?.algorithmVersion === PRACTICE_V2_ENGINE?.V4_ALGORITHM_VERSION;
    const easesPick = isV4 && Boolean(tooHard || tooLong);
    els.practiceV2SkipFitHint.hidden = !feedback.reasons.includes("too-easy") && !easesPick;
    els.practiceV2SkipFitHint.textContent = easesPick
      ? tooHard
        ? feedback.reasons.includes("repeated-topic")
          ? "We’ll look for an easier problem in a different topic."
          : "We’ll look for an easier problem, starting with this topic."
        : "We’ll look for something shorter, like an easier problem or a quick review."
      : !adaptsDifficulty
      ? "We’ll save this feedback with your skip."
      : isV4 && feedback.reasons.includes("repeated-topic")
      ? "We’ll look for a different topic first; the next problem may not be harder."
      : isV4
      ? "We’ll look for a harder problem in this topic if one is available."
      : "We’ll use the reasons you choose and your practice history to look for a better next pick. An Easy from a different topic can still be a good fit.";
  }
  els.practiceV2SkipOtherField.hidden = !showOther;
  els.practiceV2SkipOtherInput.disabled = !showOther;
  if (!showOther) els.practiceV2SkipOtherInput.value = "";
  els.practiceV2SkipSubmitBtn.disabled = !ok;
  els.practiceV2SkipSubmitBtn.textContent = feedback.reasons.includes("mark-familiar")
    ? "Skip and review later"
    : "Skip problem";
}

function confirmPracticeV2Skip(event) {
  if (event.submitter?.value !== "skip") return;
  event.preventDefault();
  const form = event.currentTarget;
  const { ok, feedback } = readPracticeV2SkipFeedback(form);
  if (!ok) return;
  const clock = PRACTICE_V2_WORKFLOW.feedbackTimestamp(new Date(), browserTimezone());
  els.practiceV2SkipDialog.close();
  void chooseAnotherPracticeV2Rep(form.dataset.recommendationId, feedback, clock);
}

function skipPracticeV2AsTooEasy() {
  const pick = practiceV2Runtime?.recommendation?.public;
  if (!pick || practiceV2Runtime.phase !== "ready") return;
  const { feedback } = PRACTICE_V2_WORKFLOW.validateSkipFeedback({ reasons: ["too-easy"] });
  const clock = PRACTICE_V2_WORKFLOW.feedbackTimestamp(new Date(), browserTimezone());
  void chooseAnotherPracticeV2Rep(pick.recommendationId, feedback, clock);
}

async function chooseAnotherPracticeV2Rep(recommendationId, feedback, clock) {
  if (practiceV2QueueSyncInFlight && !(await displayedPickSurvivesQueueSave())) return;
  await earlierSavesDone();
  const displayedPick = practiceV2Runtime?.recommendation?.public;
  const currentId = displayedPick?.problemId;
  if (
    !currentId ||
    displayedPick.recommendationId !== recommendationId ||
    practiceV2Runtime?.phase !== "ready" ||
    practiceV2FamiliarMutationInFlight ||
    blockTrackerMutationWhileSaving()
  ) return;
  const today = toIsoDate(new Date());
  if (
    practiceV2Runtime.recommendationDate !== today ||
    Number(practiceV2Runtime.expectedRevision || 0) !== currentRevision
  ) {
    invalidateReadyPracticeV2Recommendation();
    renderPracticeV2();
    return;
  }

  const { reasons: skipReasons, ...context } = feedback;
  const skipFeedback = { ...context, ...clock, formVersion: PRACTICE_FEEDBACK_FORM_VERSION };
  if (skipReasons.includes("mark-familiar")) {
    if (canMarkPracticeV2Familiar(displayedPick)) await markPracticeV2Familiar(today, skipReasons, skipFeedback);
    return;
  }

  const stateBeforeMutation = captureTrackerMutationState();
  const currentRecommendation = cloneState(practiceV2Runtime.recommendation);
  const telemetryEventId = crypto.randomUUID();
  const previousRotation = practiceV2Runtime.rotationHistory.at(-1);
  const result = PRACTICE_V2_WORKFLOW.chooseAnother(practiceV2Runtime, currentId, telemetryEventId);
  if (!result.ok) return;
  practiceV2Runtime = result.runtime;
  const nextRecommendation = getPracticeV2Recommendation({
    allowExclusionReset: false,
    rotateAwayFromProblemId: skipReasons.includes("repeated-topic") ? currentId : "",
    ...skipFitInput(skipReasons, currentId),
    afterConsecutiveRepairSkips: currentRecommendation.private?.taskType === "repair"
      && previousRotation?.type === "choose-another"
      && practiceTelemetry.some((event) => event.id === previousRotation.telemetryEventId
        && event.kind === "choose-another" && event.priorTaskType === "repair" && !event.restoredAt),
  });
  if (!nextRecommendation?.public) {
    practiceV2Runtime = stateBeforeMutation.practiceV2Runtime;
    const canRestore = practiceV2Runtime.rotationHistory.length > 0;
    const notice = canRestore
      ? "Keep this pick or restore a previous one until another problem is ready."
      : "This is the only problem ready in your practice scope. You can change the scope for more options.";
    const now = new Date().toISOString();
    practiceTelemetry = PRACTICE_V2_WORKFLOW.retainPracticeTelemetry([
      ...practiceTelemetry,
      {
        id: telemetryEventId,
        kind: "choose-another-unavailable",
        date: today,
        occurredAt: now,
        source: "practice-v2",
        problemId: currentId,
        recommendationId: currentRecommendation.public.recommendationId,
        algorithmVersion: currentRecommendation.algorithmVersion,
        studyListScope: practicePlan.studyListScope || "",
        priorTaskType: currentRecommendation.private?.taskType || "",
        rotationOutcome: "no-alternative",
        reason: "no-alternative",
        skipReasons,
        skipFeedback,
      },
    ], now);
    stageSharedPracticeV2Queue();
    practiceV2FamiliarMutationInFlight = true;
    practiceV2Runtime.actionNotice = notice;
    renderPracticeV2();
    writeBrowserFallbackState();
    const saveResult = await saveRemoteState();
    practiceV2FamiliarMutationInFlight = false;
    if (!saveResult.ok) {
      rollbackFailedPracticeV2Mutation(stateBeforeMutation, saveResult, {
        conflictMessage: "Another tab or device changed your tracker. Reload before choosing another problem.",
        failureMessage: "That choice could not be recorded. Your current pick is unchanged.",
      });
      return;
    }
    practiceV2Runtime.expectedRevision = currentRevision;
    practiceV2Runtime.staleRevision = false;
    persistPracticeV2Runtime();
    render();
    return;
  }
  practiceV2Runtime.recommendation = nextRecommendation;
  practiceV2Runtime.recommendationDate = today;
  const now = new Date().toISOString();
  practiceTelemetry = PRACTICE_V2_WORKFLOW.retainPracticeTelemetry([
    ...practiceTelemetry,
    {
      id: telemetryEventId,
      kind: "choose-another",
      date: today,
      occurredAt: now,
      problemId: currentId,
      recommendationId: currentRecommendation.public.recommendationId,
      algorithmVersion: currentRecommendation.algorithmVersion,
      source: "practice-v2",
      studyListScope: practicePlan.studyListScope || "",
      nextProblemId: nextRecommendation.public.problemId,
      nextRecommendationId: nextRecommendation.public.recommendationId,
      reason: "user-requested-alternative",
      skipReasons,
      skipFeedback,
      priorTaskType: currentRecommendation.private?.taskType || "",
      nextTaskType: nextRecommendation?.private?.taskType || "",
      rotationOutcome: "rotated",
      restoredAt: "",
    },
  ], now);
  stageSharedPracticeV2Queue();
  practiceV2FamiliarMutationInFlight = true;
  practiceV2Runtime.actionNotice = "";
  renderPracticeV2();
  writeBrowserFallbackState();
  const saveResult = await saveRemoteState();
  practiceV2FamiliarMutationInFlight = false;
  if (!saveResult.ok) {
    rollbackFailedPracticeV2Mutation(stateBeforeMutation, saveResult, {
      conflictMessage: "Another tab or device changed your tracker. Reload before choosing another problem.",
      failureMessage: "Choose another could not be recorded. Your current recommendation is still here.",
    });
    return;
  }
  practiceV2Runtime.expectedRevision = currentRevision;
  practiceV2Runtime.staleRevision = false;
  const nextReasons = nextRecommendation.private?.reasonCodes || [];
  practiceV2Runtime.actionNotice = nextReasons.includes("only-topic-available")
    ? "Only this topic is available right now. Here’s a different problem."
    : nextReasons.includes("no-easier-available")
    ? "No easier problem is ready right now. Here’s a different one."
    : nextReasons.includes("no-shorter-available")
    ? "Nothing shorter is ready right now. Here’s a different problem."
    : "Different problem selected.";
  practiceV2Runtime.actionNotice += ` Restore previous pick to return to ${currentRecommendation.public.title}.`;
  persistPracticeV2Runtime();
  render();
}

async function restorePreviousPracticeV2Pick() {
  if (practiceV2QueueSyncInFlight && !(await displayedPickSurvivesQueueSave())) return;
  await earlierSavesDone();
  if (
    !practiceV2Runtime ||
    practiceV2Runtime.phase !== "ready" ||
    practiceV2FamiliarMutationInFlight ||
    blockTrackerMutationWhileSaving()
  ) return;
  const result = PRACTICE_V2_WORKFLOW.restorePreviousPick(practiceV2Runtime);
  if (!result.ok) return;
  const previousAction = result.previousAction;
  const stateBeforeMutation = captureTrackerMutationState();
  const currentProblemId = practiceV2Runtime.recommendation?.public?.problemId || "";
  if (previousAction.type === "familiarity") {
    const now = new Date().toISOString();
    let found = false;
    problems = problems.map((problem) => {
      let changed = false;
      const reviewHistory = (problem.reviewHistory || []).map((entry) => {
        if (entry.id !== previousAction.familiarityEventId || entry.kind !== "familiarity" || entry.revokedAt) return entry;
        found = true;
        changed = true;
        return { ...entry, revokedAt: now, revocationReason: "restore-previous-pick" };
      });
      return changed ? normalizeProblem({ ...problem, reviewHistory, updatedAt: now }) : problem;
    });
    if (!found) {
      stateBeforeMutation.practiceV2Runtime.rotationHistory = [];
      restoreTrackerMutationState(stateBeforeMutation);
      practiceV2Runtime.actionNotice = "That familiarity event could not be restored safely.";
      persistPracticeV2Runtime();
      renderPracticeV2();
      return;
    }
    practiceTelemetry = PRACTICE_V2_WORKFLOW.restoreChooseAnotherTelemetry(
      practiceTelemetry,
      previousAction.familiarityEventId,
      now,
    ).events;
  } else if (previousAction.telemetryEventId) {
    const restoredAt = new Date().toISOString();
    const restoredTelemetry = PRACTICE_V2_WORKFLOW.restoreChooseAnotherTelemetry(
      practiceTelemetry,
      previousAction.telemetryEventId,
      restoredAt,
    );
    if (!restoredTelemetry.found) {
      stateBeforeMutation.practiceV2Runtime.rotationHistory = [];
      restoreTrackerMutationState(stateBeforeMutation);
      practiceV2Runtime.actionNotice = "That Choose another event could not be restored safely.";
      persistPracticeV2Runtime();
      renderPracticeV2();
      return;
    }
    practiceTelemetry = restoredTelemetry.events;
  }
  practiceV2Runtime = result.runtime;
  practiceV2Runtime.recommendation = getPracticeV2Recommendation({
    pinnedProblemId: previousAction.problemId,
    allowExclusionReset: false,
  });
  practiceV2Runtime.recommendationDate = toIsoDate(new Date());
  if (practiceV2Runtime.recommendation?.public?.problemId !== previousAction.problemId) {
    // Keep exclusions and saved history, but discard an undo chain that cannot be followed.
    stateBeforeMutation.practiceV2Runtime.rotationHistory = [];
    restoreTrackerMutationState(stateBeforeMutation);
    practiceV2Runtime.actionNotice = "That previous problem is no longer available. Your current pick was kept.";
    persistPracticeV2Runtime();
    renderPracticeV2();
    return;
  }
  if (practiceV2Runtime.recommendation?.public?.problemId === currentProblemId) {
    stateBeforeMutation.practiceV2Runtime.rotationHistory = [];
    restoreTrackerMutationState(stateBeforeMutation);
    practiceV2Runtime.actionNotice = "The previous rotation also led to this problem, so nothing was restored.";
    persistPracticeV2Runtime();
    renderPracticeV2();
    return;
  }
  const now = new Date().toISOString();
  practiceTelemetry = PRACTICE_V2_WORKFLOW.retainPracticeTelemetry([
    ...practiceTelemetry,
    {
      id: crypto.randomUUID(),
      kind: "restore-previous-pick",
      date: toIsoDate(new Date()),
      occurredAt: now,
      source: "practice-v2",
      problemId: currentProblemId,
      restoredProblemId: practiceV2Runtime.recommendation.public.problemId,
      restorationType: previousAction.type,
      studyListScope: practicePlan.studyListScope || "",
      capacityMinutes: Number(practiceV2Runtime.capacityMinutes || 45),
    },
  ], now);
  stageSharedPracticeV2Queue();
  practiceV2FamiliarMutationInFlight = true;
  renderPracticeV2();
  writeBrowserFallbackState();
  const saveResult = await saveRemoteState();
  practiceV2FamiliarMutationInFlight = false;
  if (!saveResult.ok) {
    rollbackFailedPracticeV2Mutation(stateBeforeMutation, saveResult, {
      conflictMessage: "Another tab or device changed your tracker. Reload before restoring this pick.",
      failureMessage: "The previous pick could not be restored. Your current recommendation was kept.",
    });
    return;
  }
  practiceV2Runtime.expectedRevision = currentRevision;
  practiceV2Runtime.actionNotice = previousAction.type === "familiarity"
    ? "Familiarity mark undone. The previous problem is ready again."
    : "Previous pick restored.";
  persistPracticeV2Runtime();
  renderPracticeV2();
  renderMinimumPractice();
}

function reviewDeferredPracticeV2Problem() {
  if (!practiceV2Runtime || practiceV2Runtime.phase !== "ready" || practiceV2FamiliarMutationInFlight) return;
  const recommendation = getPracticeV2Recommendation({ includeFamiliarDeferred: true });
  if (!recommendation?.public) return;
  practiceV2Runtime.familiarOverrideProblemId = recommendation.public.problemId;
  practiceV2Runtime.recommendation = recommendation;
  practiceV2Runtime.recommendationDate = toIsoDate(new Date());
  practiceV2Runtime.actionNotice = "Showing one deferred problem. Its familiarity history remains unchanged unless you save a real result.";
  stageSharedPracticeV2Queue();
  persistPracticeV2Runtime();
  void syncSharedPracticeV2Queue();
  renderPracticeV2();
}

function approachTierLabel(tier) {
  return APPROACH_LADDERS?.APPROACH_TIER_META?.[tier]?.label || ({
    "brute-force": "Brute force",
    "better-than-brute": "Better than brute",
    "interview-alternative": "Interview alternative",
    "interview-optimal": "Interview optimal",
    stretch: "Stretch / follow-up",
    unverified: "Efficiency unverified",
  })[tier] || "Optimal";
}

function selectPracticeV2Grade(grade) {
  if (!practiceV2Runtime || practiceV2Runtime.phase !== "grading" || !isProperGrade(grade)) return;
  practiceV2Runtime.provisionalGrade = grade;
  PRACTICE_V2_WORKFLOW.answeredByUser(practiceV2Runtime, "grade");
  persistPracticeV2Runtime();
  renderPracticeV2Grade();
}

// The time an interview gives, the same for a new problem and a review.
function gradingTargetMinutesForRecommendation() {
  return targetMinutes(practiceV2Runtime?.recommendation?.public?.difficulty || practiceV2ProblemForRecommendation()?.difficulty);
}

// A quick time for a problem that was tried before. Shown only, never used for a grade or a review date.
function recallTargetMinutes() {
  const problem = practiceV2ProblemForRecommendation();
  if (!problem || !latestProperGradeEntry(problem)) return null;
  return { Easy: 10, Medium: 15, Hard: 20 }[practiceV2Runtime?.recommendation?.public?.difficulty || problem.difficulty] || null;
}

function targetMinutes(difficulty) {
  return { Easy: 20, Medium: 30, Hard: 45 }[difficulty] || 30;
}

function practiceV2Minutes() {
  const { shared } = practiceV2Runtime.reflectionDrafts;
  if (shared.omitElapsedTime) return null;
  return Number(shared.elapsedMinutes) ||
    PRACTICE_V2_WORKFLOW.computeAutoAttemptDuration(practiceV2Runtime.startedAt, practiceV2Runtime.attemptEndedAt).elapsedMinutes;
}

function isPracticeV2Slow() {
  return PRACTICE_V2_WORKFLOW.isSlowSolve(practiceV2Minutes(), gradingTargetMinutesForRecommendation());
}

// "Just slow" is offered only for a solve past the target, or one without a recorded time. Once chosen it
// stays in the list, so typing a new time can't clear the answer, and unticking it keeps the focus there.
function offerSlowAnswer(group, { grade, minutes, target }) {
  const input = group?.querySelector('input[value="time"]');
  if (input) input.closest(".choice-row").hidden = !input.checked && input !== document.activeElement && !(grade === "yellow" && (!minutes || minutes > target));
}

function capturePracticeV2GradeElapsed() {
  if (practiceV2Runtime?.phase !== "grading" || !els.practiceV2GradeElapsed ||
      practiceV2Runtime.reflectionDrafts.shared.omitElapsedTime) return;
  const raw = String(els.practiceV2GradeElapsed.value || "").trim();
  practiceV2Runtime.reflectionDrafts.shared.elapsedMinutes = raw;
  practiceV2Runtime.reflectionDrafts.shared.timeTracked = raw !== "";
  applyLatestWatcherSuggestion();
  persistPracticeV2Runtime();
  renderPracticeV2Grade();
}

function setPracticeV2OmitTime(event) {
  const phase = practiceV2Runtime?.phase;
  if (phase !== "grading" && phase !== "reflecting") return;
  practiceV2Runtime.reflectionDrafts.shared.omitElapsedTime = event.target.checked;
  applyLatestWatcherSuggestion();
  persistPracticeV2Runtime();
  if (phase === "grading") renderPracticeV2Grade();
  else renderPracticeV2Reflection();
}

const practiceGradeLabel = (grade) => ({ red: "Could not solve", yellow: "Solved with help or slowly", green: "Solved independently" })[grade] || "";

function renderPracticeV2Grade() {
  const grade = practiceV2Runtime?.provisionalGrade || "";
  document.querySelectorAll("[data-v2-grade]").forEach((button) => {
    const selected = button.dataset.v2Grade === grade;
    button.setAttribute("aria-checked", String(selected));
    button.classList.toggle("selected", selected);
  });
  if (practiceV2Runtime) markWatcherAnswers();
  const suggested = practiceV2Runtime?.watcherSuggestion;
  renderWatcherNote(els.practiceV2WatcherGrade, isWatcherSuggestionPending() ? "The AI watcher is writing its suggestion. You can also choose now."
    : suggested?.grade ? `The AI watcher ${suggested.filled.includes("grade") ? "picked" : "suggested"} “${practiceGradeLabel(suggested.grade)}”. ${suggested.why}${suggested.grade === "yellow" && isPracticeV2Slow() ? " It took well past the target time." : ""}${suggested.filled.includes("grade") ? " It’s only a suggestion, so change it if that’s wrong." : ""}` : "");
  const omitElapsedTime = Boolean(practiceV2Runtime?.reflectionDrafts?.shared?.omitElapsedTime);
  const autoDuration = omitElapsedTime ? null : PRACTICE_V2_WORKFLOW?.computeAutoAttemptDuration?.(
    practiceV2Runtime?.startedAt,
    practiceV2Runtime?.attemptEndedAt,
  );
  const timeBox = gradingTargetMinutesForRecommendation();
  const hasTimeBox = !omitElapsedTime && Number.isFinite(timeBox) && timeBox >= 1;
  const manualRaw = omitElapsedTime ? "" : String(practiceV2Runtime?.reflectionDrafts?.shared?.elapsedMinutes ?? "").trim();
  const manualNum = manualRaw !== "" ? Number(manualRaw) : NaN;
  const hasInvalidManual = manualRaw !== "" && (!Number.isFinite(manualNum) || manualNum < 0.1 || manualNum > 180);
  const validManual = manualRaw !== "" && !hasInvalidManual;
  const effectiveMinutes = validManual ? manualNum : (autoDuration?.elapsedMinutes ?? null);

  if (els.practiceV2GradeOmitTime) els.practiceV2GradeOmitTime.checked = omitElapsedTime;
  if (els.practiceV2GradeElapsed) {
    els.practiceV2GradeElapsed.disabled = omitElapsedTime;
    if (document.activeElement !== els.practiceV2GradeElapsed) {
      els.practiceV2GradeElapsed.value = manualRaw;
    }
    els.practiceV2GradeElapsed.placeholder = autoDuration?.elapsedMinutes != null
      ? `${autoDuration.elapsedMinutes}`
      : omitElapsedTime ? "Not tracked" : "Optional";
    els.practiceV2GradeElapsed.setAttribute("aria-invalid", hasInvalidManual ? "true" : "false");
  }

  if (els.practiceV2GreenTimeHint) {
    els.practiceV2GreenTimeHint.hidden = !hasTimeBox;
    if (hasTimeBox) {
      const within = effectiveMinutes != null && effectiveMinutes <= timeBox;
      const slow = PRACTICE_V2_WORKFLOW.isSlowSolve(effectiveMinutes, timeBox);
      els.practiceV2GreenTimeHint.dataset.paceMatch = effectiveMinutes != null && !slow ? "true" : "false";
      els.practiceV2GreenTimeHint.textContent = within
        ? `Within ${timeBox} min target`
        : effectiveMinutes != null && !slow
          ? `Close to the ${timeBox} min target`
          : `Target: ${timeBox} min`;
    }
  }

  if (els.practiceV2YellowTimeHint) {
    els.practiceV2YellowTimeHint.hidden = !hasTimeBox;
    if (hasTimeBox) {
      const slow = PRACTICE_V2_WORKFLOW.isSlowSolve(effectiveMinutes, timeBox);
      els.practiceV2YellowTimeHint.dataset.paceMatch = slow ? "true" : "false";
      els.practiceV2YellowTimeHint.textContent = slow
        ? `Well past the ${timeBox} min target (+${Math.round((effectiveMinutes - timeBox) * 10) / 10} min)`
        : `Over ${Math.floor(timeBox * 1.25)} min`;
    }
  }

  if (els.practiceV2GradeTiming) {
    if (omitElapsedTime) {
      els.practiceV2GradeTiming.hidden = false;
      els.practiceV2GradeTiming.dataset.timingState = "neutral";
      els.practiceV2GradeTiming.textContent = "Elapsed time will be left blank for this rep.";
    } else if (hasInvalidManual) {
      els.practiceV2GradeTiming.hidden = false;
      els.practiceV2GradeTiming.dataset.timingState = "invalid";
      els.practiceV2GradeTiming.textContent = "Enter 0.1–180 minutes, or leave blank.";
    } else if (effectiveMinutes != null && hasTimeBox) {
      els.practiceV2GradeTiming.hidden = false;
      const over = Math.round((effectiveMinutes - timeBox) * 10) / 10;
      els.practiceV2GradeTiming.dataset.timingState = over > 0 ? "over" : "within";
      if (validManual) {
        els.practiceV2GradeTiming.textContent = over > 0
          ? `${effectiveMinutes} min entered · ${over} min over the ${timeBox} min target`
          : `${effectiveMinutes} min entered · within ${timeBox} min target`;
      } else {
        els.practiceV2GradeTiming.textContent = over > 0
          ? `Attempt time: ${effectiveMinutes} min · ${over} min over ${timeBox} min target`
          : `Attempt time: ${effectiveMinutes} min · target ${timeBox} min`;
      }
    } else if (effectiveMinutes != null) {
      els.practiceV2GradeTiming.hidden = false;
      els.practiceV2GradeTiming.dataset.timingState = "neutral";
      els.practiceV2GradeTiming.textContent = validManual
        ? `${effectiveMinutes} min entered`
        : `Attempt time: ${effectiveMinutes} min`;
    } else if (hasTimeBox) {
      els.practiceV2GradeTiming.hidden = false;
      els.practiceV2GradeTiming.dataset.timingState = "neutral";
      els.practiceV2GradeTiming.textContent = `Target: ${timeBox} min. Enter your minutes above to check your pace.`;
    } else {
      els.practiceV2GradeTiming.hidden = true;
      els.practiceV2GradeTiming.dataset.timingState = "";
      els.practiceV2GradeTiming.textContent = "";
    }
  }
  const recall = omitElapsedTime ? null : recallTargetMinutes();
  els.practiceV2RecallTarget.hidden = !recall;
  els.practiceV2RecallTarget.textContent = recall
    ? `You’ve tried this before, so ${recall} min or less is quick recall. This doesn’t affect your grade.` : "";
  if (els.practiceV2ContinueGradeBtn) els.practiceV2ContinueGradeBtn.disabled = !grade || hasInvalidManual;
}

function continuePracticeV2Grade() {
  if (!practiceV2Runtime?.provisionalGrade || els.practiceV2ContinueGradeBtn?.disabled) return;
  movePracticeV2("continue");
}

function currentPracticeV2ProblemMeta() {
  const pub = practiceV2Runtime?.recommendation?.public;
  if (!pub) return null;
  const prob = practiceV2ProblemForRecommendation();
  return prob || findBuiltInPlan(slugFromUrl(pub.url), pub.title) || { title: pub.title, url: pub.url };
}

function activeLadderEntriesForReflection() {
  const meta = currentPracticeV2ProblemMeta();
  const slug = slugFromUrl(meta?.url || "") || slugifyTitle(meta?.title || "");
  return APPROACH_LADDERS?.getApproachLadder(slug) || APPROACH_LADDERS?.getFallbackLadder() || [];
}

function renderApproachLadderButtons(picker, {
  problemKey = "",
  entries = [],
  draft = {},
  customKey = PRACTICE_V2_WORKFLOW?.CUSTOM_APPROACH_KEY || "custom",
  disabled = false,
  customDetails = null,
} = {}) {
  if (!picker) return;
  const customSelected = draft.ladderTierKey === customKey ||
    (!draft.ladderTierKey && Boolean(draft.approachTitle || draft.timeComplexity || draft.spaceComplexity));
  if (picker.dataset.problemId !== problemKey) {
    picker.dataset.problemId = problemKey;
    picker.innerHTML = entries.map((entry) => {
      const tierName = approachTierLabel(entry.tier);
      const hideDuplicateTier = tierName.toLowerCase() === String(entry.label || "").trim().toLowerCase();
      const complexity = [entry.timeComplexity, entry.spaceComplexity].filter(Boolean).join(" / ");
      const fallbackDesc = hideDuplicateTier ? (APPROACH_LADDERS?.APPROACH_TIER_META?.[entry.tier]?.description || "") : "";
      const detailLine = complexity || fallbackDesc;
      return `
        <button
          type="button"
          class="ladder-chip"
          data-ladder-tier="${escapeAttr(entry.tier)}"
          data-ladder-key="${escapeAttr(entry.tierKey)}"
        >
          ${hideDuplicateTier ? "" : `<span class="ladder-chip-tier">${escapeHtml(tierName)}</span>`}
          <strong>${escapeHtml(entry.label)}</strong>
          ${detailLine ? `<small>${escapeHtml(detailLine)}</small>` : ""}
        </button>
      `;
    }).join("") + `
      <button type="button" class="ladder-chip" data-ladder-key="${escapeAttr(customKey)}">
        <strong>Other approach</strong>
        <small>Enter your time and space complexity</small>
      </button>
    `;
  }
  for (const button of picker.children) {
    const key = button.dataset.ladderKey;
    const selected = customSelected ? key === customKey : key === draft.ladderTierKey ||
      (!draft.ladderTierKey && key.startsWith("fallback-") && button.dataset.ladderTier === draft.approachTier);
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
    button.disabled = disabled;
  }
  if (customDetails) customDetails.hidden = !customSelected;
}

function renderPracticeV2LadderPicker() {
  const picker = els.practiceV2LadderPicker;
  if (!picker || !["reflecting", "saving"].includes(practiceV2Runtime?.phase)) return;
  picker.hidden = practiceV2Runtime.provisionalGrade === "red";
  if (picker.hidden) return;

  renderApproachLadderButtons(picker, {
    problemKey: practiceV2Runtime.recommendation?.public?.problemId || "",
    entries: activeLadderEntriesForReflection(),
    draft: practiceV2Runtime.approachDraft || {},
    customKey: PRACTICE_V2_WORKFLOW.CUSTOM_APPROACH_KEY,
    disabled: practiceV2Runtime.phase === "saving",
    customDetails: els.practiceV2CustomApproachDetails,
  });
}

function handlePracticeV2LadderPick(event) {
  const btn = event.target.closest("[data-ladder-key]");
  if (!btn || !practiceV2Runtime || practiceV2Runtime.phase !== "reflecting") return;
  const tierKey = btn.dataset.ladderKey;
  const ad = practiceV2Runtime.approachDraft || (practiceV2Runtime.approachDraft = {});
  const custom = tierKey === PRACTICE_V2_WORKFLOW.CUSTOM_APPROACH_KEY;
  const entry = activeLadderEntriesForReflection().find((item) => item.tierKey === tierKey);
  if (!entry && !custom) return;
  const changingApproach = tierKey !== ad.ladderTierKey;
  if (changingApproach) {
    ad.saveGoalForRecall = false;
  }
  PRACTICE_V2_WORKFLOW.answeredByUser(practiceV2Runtime, "efficiency");
  if (entry || changingApproach) {
    Object.assign(ad, {
      approachTier: entry?.tier || "",
      ladderTierKey: tierKey,
      approachTitle: entry?.label || "",
      timeComplexity: entry?.timeComplexity || "",
      spaceComplexity: entry?.spaceComplexity || "",
    });
    practiceV2Runtime.reflectionDrafts.shared.solutionQuality = custom
      ? "unknown"
      : PRACTICE_V2_WORKFLOW.qualityFromApproachTier(entry.tier);
  }
  persistPracticeV2Runtime();
  renderPracticeV2Reflection();
  if (custom) els.practiceV2ApproachTitle.focus();
}

function practiceV2GoalSuggestion() {
  if (practiceV2Runtime.provisionalGrade === "red" || practiceV2Runtime.recommendation?.private?.goalContext) return null;
  const ad = practiceV2Runtime.approachDraft || {};
  const meta = currentPracticeV2ProblemMeta();
  if (meta?.id && practiceGoals.some((goal) => goal.problemId === meta.id && goal.status === "active")) return null;
  const slug = slugFromUrl(meta?.url || "") || slugifyTitle(meta?.title || "");
  const practiced = APPROACH_LADDERS?.getApproachLadder(slug)?.find((item) => item.tierKey === ad.ladderTierKey);
  if (!practiced || PRACTICE_V2_WORKFLOW.qualityFromApproachTier(practiced.tier) !== practiceV2Runtime.reflectionDrafts.shared.solutionQuality) return null;
  return APPROACH_LADDERS.getSuggestedGoalTarget(slug, practiced.tier, practiced.tierKey);
}

function refreshSaveGoalTargetPreview() {
  if (!els.practiceV2SaveGoalBox || !practiceV2Runtime) return;
  const suggestion = practiceV2GoalSuggestion();
  els.practiceV2SaveGoalBox.hidden = !suggestion;
  els.practiceV2SaveGoalToggle.checked = Boolean(suggestion && practiceV2Runtime.approachDraft?.saveGoalForRecall);
  if (!suggestion) return;
  if (els.practiceV2SaveGoalLabel) {
    els.practiceV2SaveGoalLabel.textContent = suggestion.goalType === "stretch"
      ? "Review the stretch approach in 7 days"
      : suggestion.goalType === "alternative"
        ? "Review the alternative approach in 7 days"
        : "Review the faster approach in 7 days";
  }
  if (els.practiceV2SaveGoalTarget) {
    els.practiceV2SaveGoalTarget.textContent = suggestion.targetComplexity
      ? `Target: ${suggestion.targetComplexity} (${suggestion.label})`
      : suggestion.label;
  }
}

function capturePracticeV2Reflection(event) {
  if (!practiceV2Runtime || !["reflecting", "saving"].includes(practiceV2Runtime.phase)) return;
  if (els.practiceV2Error) els.practiceV2Error.textContent = "";
  const drafts = practiceV2Runtime.reflectionDrafts;
  const ad = practiceV2Runtime.approachDraft || (practiceV2Runtime.approachDraft = {});
  const answered = event?.target && [["note", els.practiceV2Note], ["efficiency", els.practiceV2SolutionQuality], ["hard", els.practiceV2Friction], ["slip", els.practiceV2Slip], ["trouble", els.practiceV2Blocker]]
    .find(([, control]) => control?.contains(event.target));
  if (answered) PRACTICE_V2_WORKFLOW.answeredByUser(practiceV2Runtime, answered[0]);
  drafts.shared.note = els.practiceV2Note?.value || "";
  drafts.shared.complexityStatus = els.practiceV2Complexity?.value || "not-checked";
  drafts.shared.complexityKnown = drafts.shared.complexityStatus === "explained";
  drafts.shared.solutionQuality = els.practiceV2SolutionQuality?.value || "";
  if (els.practiceV2PickFeedback) {
    const feedback = new FormData(els.practiceV2ReflectionForm);
    const rating = feedback.get("pickRating") || "";
    const sameRating = rating === drafts.shared.pickFeedback?.rating;
    drafts.shared.pickFeedback = PRACTICE_V2_WORKFLOW.normalizePickFeedback({
      rating,
      reasons: sameRating ? feedback.getAll("pickReasons") : [],
      energy: feedback.get("feedbackEnergy"),
      otherExplanation: sameRating ? feedback.get("feedbackExplanation") : "",
    });
  }
  if (els.practiceV2Elapsed && !drafts.shared.omitElapsedTime) {
    const rawElapsed = String(els.practiceV2Elapsed.value || "").trim();
    drafts.shared.elapsedMinutes = rawElapsed;
    drafts.shared.timeTracked = rawElapsed !== "";
  }
  drafts.nonIndependent = {
    ...PRACTICE_V2_WORKFLOW.multiChoiceFields("assistance", selectedChoices(els.practiceV2Assistance)),
    ...PRACTICE_V2_WORKFLOW.multiChoiceFields("blocker", selectedChoices(els.practiceV2Blocker)),
  };
  drafts.independent = PRACTICE_V2_WORKFLOW.frictionFields(selectedChoices(els.practiceV2Friction)[0], els.practiceV2Slip?.value || "none");
  if (els.practiceV2ApproachTitle) ad.approachTitle = els.practiceV2ApproachTitle.value;
  if (els.practiceV2ApproachTime) ad.timeComplexity = els.practiceV2ApproachTime.value;
  if (els.practiceV2ApproachSpace) ad.spaceComplexity = els.practiceV2ApproachSpace.value;
  if (els.practiceV2SaveGoalToggle) ad.saveGoalForRecall = Boolean(els.practiceV2SaveGoalToggle.checked);
  if (els.practiceV2GoalOutcome) ad.goalOutcome = els.practiceV2GoalOutcome.value || "";
  if (
    event?.target === els.practiceV2SolutionQuality &&
    ad.approachTier && ad.ladderTierKey !== PRACTICE_V2_WORKFLOW.CUSTOM_APPROACH_KEY &&
    PRACTICE_V2_WORKFLOW.qualityFromApproachTier(ad.approachTier) !== drafts.shared.solutionQuality
  ) {
    ad.approachTier = "";
    ad.saveGoalForRecall = false;
    if (ad.ladderTierKey) {
      Object.assign(ad, { ladderTierKey: "", approachTitle: "", timeComplexity: "", spaceComplexity: "" });
    }
  }
  persistPracticeV2Runtime();
  renderPracticeV2Reflection();
}

// A goal counts as reached when it was solved alone, slowly or not.
function updatePracticeV2GoalOutcome() {
  if (!els.practiceV2GoalOutcome || !practiceV2Runtime) return;
  const { provisionalGrade: grade, reflectionDrafts: drafts, approachDraft } = practiceV2Runtime;
  const alone = grade === "green" || (grade === "yellow" && drafts.nonIndependent.assistance === "none");
  const canConfirm = alone && ["expected", "suboptimal"].includes(drafts.shared.solutionQuality);
  const outcome = approachDraft?.goalOutcome || "";
  els.practiceV2GoalOutcome.querySelector('option[value="achieved"]').disabled = !canConfirm;
  els.practiceV2GoalOutcome.value = outcome === "achieved" && !canConfirm ? "" : outcome;
}

function renderPracticeV2Reflection() {
  if (!practiceV2Runtime) return;
  const saving = practiceV2Runtime.phase === "saving";
  const grade = practiceV2Runtime.provisionalGrade;
  const drafts = practiceV2Runtime.reflectionDrafts;
  const ad = practiceV2Runtime.approachDraft || {};
  const goalContext = practiceV2Runtime.recommendation?.private?.goalContext || null;
  if (grade === "red" && drafts.nonIndependent.blocker === "time" && !saving) {
    // Chosen or suggested for a solve, before the grade changed.
    drafts.nonIndependent.blocker = "";
    delete drafts.nonIndependent.blockerTypes;
    const suggestion = practiceV2Runtime.watcherSuggestion;
    if (suggestion) suggestion.filled = suggestion.filled.filter((field) => field !== "trouble");
  }
  const filled = markWatcherAnswers();
  renderWatcherNote(els.practiceV2WatcherReflection, isWatcherSuggestionPending() ? "The AI watcher is still writing its suggestion. It only fills in what you leave blank."
    : filled.length ? `The AI watcher suggested ${new Intl.ListFormat("en").format(filled)}. Change anything that’s wrong before you save.` : "");
  if (els.practiceV2SelectedGrade) {
    els.practiceV2SelectedGrade.textContent = practiceGradeLabel(grade);
    els.practiceV2SelectedGrade.dataset.grade = grade;
  }
  setSelectedChoices(els.practiceV2Assistance, PRACTICE_V2_WORKFLOW.recordedChoices("assistance", drafts.nonIndependent));
  setSelectedChoices(els.practiceV2Blocker, PRACTICE_V2_WORKFLOW.recordedChoices("blocker", drafts.nonIndependent));
  offerSlowAnswer(els.practiceV2Blocker, { grade, minutes: practiceV2Minutes(), target: gradingTargetMinutesForRecommendation() });
  const { hardPart, smallSlip } = PRACTICE_V2_WORKFLOW.recordedFriction(drafts.independent);
  setSelectedChoices(els.practiceV2Friction, [hardPart]);
  if (els.practiceV2Slip) els.practiceV2Slip.value = smallSlip;
  if (els.practiceV2SolutionQuality) {
    els.practiceV2SolutionQuality.value = drafts.shared.solutionQuality || "";
  }
  if (els.practiceV2Note) els.practiceV2Note.value = drafts.shared.note;
  if (els.practiceV2Complexity) els.practiceV2Complexity.value = drafts.shared.complexityStatus || "not-checked";
  if (els.practiceV2PickFeedback) {
    const feedback = drafts.shared.pickFeedback;
    els.practiceV2PickFeedback.disabled = saving;
    // There is no pick to rate when the user chose the problem.
    els.practiceV2PickFeedback.querySelector(".practice-feedback-main").hidden = Boolean(practiceV2Runtime.chosenInLibrary);
    for (const input of els.practiceV2PickFeedback.querySelectorAll('input[name="pickRating"]')) {
      input.checked = input.value === (feedback?.rating || "");
    }
    for (const reasons of els.practiceV2PickFeedback.querySelectorAll("[data-pick-reasons]")) {
      const active = reasons.dataset.pickReasons === feedback?.rating;
      reasons.hidden = !active;
      reasons.disabled = !active;
      for (const input of reasons.querySelectorAll('input[name="pickReasons"]')) {
        input.checked = active && feedback.reasons.includes(input.value);
      }
    }
    const showOther = Boolean(feedback?.reasons.includes("other"));
    if (els.practiceV2PickFitHint) {
      const { tooHardProblemId, tooLongProblemId } = skipFitInput(feedback?.rating === "bad" ? feedback.reasons || [] : [], "current");
      els.practiceV2PickFitHint.hidden = !(tooHardProblemId || tooLongProblemId) ||
        practiceV2Runtime.recommendation?.algorithmVersion !== PRACTICE_V2_ENGINE?.V4_ALGORITHM_VERSION;
    }
    els.practiceV2PickOtherField.hidden = !showOther;
    els.practiceV2PickOtherInput.disabled = saving || !showOther;
    els.practiceV2PickOtherInput.value = feedback?.otherExplanation || "";
    els.practiceV2PickEnergy.value = feedback?.energy || "";
  }
  const omitElapsedTime = drafts.shared.omitElapsedTime === true;
  const autoDuration = omitElapsedTime ? null : PRACTICE_V2_WORKFLOW.computeAutoAttemptDuration?.(
    practiceV2Runtime.startedAt,
    practiceV2Runtime.attemptEndedAt,
  );
  if (els.practiceV2OmitTime) {
    els.practiceV2OmitTime.checked = omitElapsedTime;
    els.practiceV2OmitTime.disabled = saving;
  }
  if (els.practiceV2Elapsed) {
    els.practiceV2Elapsed.disabled = omitElapsedTime || saving;
    els.practiceV2Elapsed.value = omitElapsedTime ? "" : drafts.shared.elapsedMinutes ?? "";
    els.practiceV2Elapsed.placeholder = autoDuration?.elapsedMinutes != null
      ? `${autoDuration.elapsedMinutes}`
      : omitElapsedTime ? "Not tracked" : "Optional";
  }
  if (els.practiceV2ElapsedAutoHint) {
    els.practiceV2ElapsedAutoHint.textContent = omitElapsedTime
      ? "Elapsed time will be left blank for this rep."
      : autoDuration?.elapsedMinutes != null
      ? `Auto-captured ${autoDuration.elapsedMinutes} min · optional override`
      : "Optional";
  }
  if (els.practiceV2ApproachTitle) els.practiceV2ApproachTitle.value = ad.approachTitle || "";
  if (els.practiceV2ApproachTime) els.practiceV2ApproachTime.value = ad.timeComplexity || "";
  if (els.practiceV2ApproachSpace) els.practiceV2ApproachSpace.value = ad.spaceComplexity || "";

  if (els.practiceV2GoalOutcomeField) {
    els.practiceV2GoalOutcomeField.hidden = !goalContext;
    updatePracticeV2GoalOutcome();
    if (els.practiceV2GoalRevealHint) {
      els.practiceV2GoalRevealHint.textContent = goalContext?.techniqueHint
        ? `Hint revealed: ${goalContext.techniqueHint}`
        : goalContext?.targetComplexity
          ? `Target: ${goalContext.targetComplexity}`
          : "";
    }
  }

  const independent = grade === "green";
  if (els.practiceV2Assistance) els.practiceV2Assistance.hidden = independent;
  if (els.practiceV2Blocker) els.practiceV2Blocker.hidden = independent;
  updatePracticeV2NoteRequirement();
  if (els.practiceV2Friction) els.practiceV2Friction.hidden = !independent;
  if (els.practiceV2SlipField) els.practiceV2SlipField.hidden = !independent;
  const outcomeGroup = document.getElementById("practiceV2OutcomeGroup");
  if (outcomeGroup) outcomeGroup.hidden = independent && !goalContext;
  if (els.practiceV2SolutionQualityField) {
    els.practiceV2SolutionQualityField.hidden = grade === "red";
  }
  const approachGroup = document.getElementById("practiceV2ApproachGroup");
  if (approachGroup) approachGroup.hidden = grade === "red";

  renderPracticeV2LadderPicker();
  refreshSaveGoalTargetPreview();

  [
    els.practiceV2GoalOutcome,
    els.practiceV2Assistance,
    els.practiceV2Blocker,
    els.practiceV2Friction,
    els.practiceV2Slip,
    els.practiceV2SolutionQuality,
    els.practiceV2SaveGoalToggle,
    els.practiceV2ApproachTitle,
    els.practiceV2ApproachTime,
    els.practiceV2ApproachSpace,
    els.practiceV2Note,
    els.practiceV2Complexity,
  ].filter(Boolean).forEach((control) => {
    control.disabled = saving;
  });
  if (els.practiceV2SaveBtn) {
    els.practiceV2SaveBtn.disabled = saving;
    els.practiceV2SaveBtn.textContent = saving ? "Saving..." : "Save rep";
  }
  if (els.practiceV2BackGradeBtn) els.practiceV2BackGradeBtn.disabled = saving;
}

function practiceV2ProblemForRecommendation() {
  const pick = practiceV2Runtime?.recommendation?.public;
  if (!pick) return null;
  return problems.find((problem) => problem.id === pick.problemId)
    || findProblemBySlug(slugFromUrl(pick.url))
    || findProblemByTitle(pick.title)
    || null;
}

function materializePracticeV2Problem() {
  const existing = practiceV2ProblemForRecommendation();
  if (existing) return { problem: existing, created: false };
  const pick = practiceV2Runtime?.recommendation?.public;
  const plan = findBuiltInPlan(slugFromUrl(pick?.url), pick?.title);
  if (!plan) return { problem: null, created: false };
  return { problem: addProblemFromPlan(plan), created: true };
}

function materializeFamiliarPracticeV2Problem() {
  const existing = practiceV2ProblemForRecommendation();
  if (existing) return { problem: existing, created: false };
  const pick = practiceV2Runtime?.recommendation?.public;
  const plan = findBuiltInPlan(slugFromUrl(pick?.url), pick?.title);
  if (!plan) return { problem: null, created: false };
  return { problem: addProblemFromPlan(plan, { status: "todo" }), created: true };
}

async function savePracticeV2Rep(event) {
  event.preventDefault();
  if (!practiceV2Runtime || practiceV2Runtime.phase !== "reflecting") return;
  capturePracticeV2Reflection();
  const autoDuration = PRACTICE_V2_WORKFLOW.computeAutoAttemptDuration?.(
    practiceV2Runtime.startedAt,
    practiceV2Runtime.attemptEndedAt,
  );
  const validation = PRACTICE_V2_WORKFLOW.validateReflection({
    grade: practiceV2Runtime.provisionalGrade,
    draft: {
      ...practiceV2Runtime.reflectionDrafts,
      approach: practiceV2Runtime.approachDraft,
    },
    lockedTimeBoxMinutes: null,
    autoElapsedMinutes: autoDuration?.elapsedMinutes ?? null,
    autoDurationSeconds: autoDuration?.durationSeconds ?? null,
    interviewTargetMinutes: gradingTargetMinutesForRecommendation(),
  });
  if (!validation.ok) {
    els.practiceV2Error.textContent = Object.values(validation.errors)[0];
    if (validation.errors.assistance) els.practiceV2Assistance?.querySelector("button")?.focus();
    else if (validation.errors.blocker) els.practiceV2Blocker?.querySelector("button")?.focus();
    else if (validation.errors.note) els.practiceV2Note?.focus();
    else if (validation.errors.solutionQuality) els.practiceV2SolutionQuality?.focus();
    else if (validation.errors.elapsedMinutes) els.practiceV2Elapsed?.focus();
    else if (validation.errors.pickFeedback) els.practiceV2PickOtherInput?.focus();
    return;
  }
  els.practiceV2Error.textContent = "";
  if (isPracticeV2RuntimeStale()) {
    els.practiceV2Error.textContent = "Tracker data changed after this rep started. Choose a fresh recommendation before saving.";
    renderPracticeV2();
    return;
  }
  const { problem, created } = materializePracticeV2Problem();
  if (!problem) {
    els.practiceV2Error.textContent = "This recommendation changed. Choose another rep and try again.";
    return;
  }

  const problemSnapshot = created ? null : cloneState(problem);
  const recommendation = cloneState(practiceV2Runtime.recommendation);
  const attemptType = isAttempted(problemSnapshot || problem) ? "review" : "new";
  const goalContext = recommendation.private?.goalContext || null;
  const goalSuggestion = validation.metadata.saveGoalForRecall ? practiceV2GoalSuggestion() : null;
  const metadata = {
    ...validation.metadata,
    gradingVersion: STATE_V5.GRADING_VERSION,
    saveGoalForRecall: Boolean(goalSuggestion),
    ...(validation.metadata.pickFeedback ? {
      pickFeedback: {
        ...validation.metadata.pickFeedback,
        ...PRACTICE_V2_WORKFLOW.feedbackTimestamp(new Date(), browserTimezone()),
        formVersion: PRACTICE_FEEDBACK_FORM_VERSION,
      },
    } : {}),
    attemptId: practiceV2Runtime.attemptId,
    recommendationId: recommendation.public.recommendationId,
    algorithmVersion: recommendation.algorithmVersion,
    attemptType,
    taskType: recommendation.private.taskType,
    studyListScope: startedPracticeV2Scope() || practiceScopeValue(),
    recommendationExperience: recommendation.private.experience || "",
    ...(!practiceV2Runtime.reflectionDrafts.shared.omitElapsedTime ? {
      startedAt: practiceV2Runtime.startedAt,
      attemptEndedAt: practiceV2Runtime.attemptEndedAt || "",
    } : {}),
    lockedTimeBoxMinutes: null,
    ...(goalContext?.id ? { goalId: goalContext.id } : {}),
  };
  const queueBeforeGrade = practiceV2Queue ? cloneState(practiceV2Queue) : null;
  // A completed grade changes the recommendation inputs. Do not let another
  // device begin the now-stale Ready pick while this grade is being saved.
  practiceV2Queue = null;
  watcherSuggestionPendingFor = "";
  // After two saves with different answers there is no telling which one was stored.
  const answers = practiceV2Answers(practiceV2Runtime);
  practiceV2Runtime.submittedAnswers = [answers, "", undefined].includes(practiceV2Runtime.submittedAnswers) ? answers : "several";
  practiceV2Runtime.phase = "saving";
  persistPracticeV2Runtime();
  renderPracticeV2();
  renderMinimumPractice();
  const gradeResult = await applyGrade(problem.id, practiceV2Runtime.provisionalGrade, {
    createdProblemId: created ? problem.id : "",
    problemSnapshot,
    attemptType,
    attemptContext: "practice-v2",
    attemptMetadata: metadata,
    goalContext,
    goalSuggestion,
    complexityKnown: validation.metadata.complexityStatus === "not-checked" ? null : validation.metadata.complexityKnown,
    suppressPostGradePrompt: true,
  });
  if (!gradeResult.ok) {
    practiceV2Queue = queueBeforeGrade;
    practiceV2Runtime.phase = "reflecting";
    if (gradeResult.saveResult?.conflict) practiceV2Runtime.staleRevision = true;
    els.practiceV2Error.textContent = gradeResult.saveResult?.conflict
      ? "Another tab or device saved newer tracker data after this rep started. Copy any notes you want to keep, then choose a fresh recommendation."
      : gradeResult.saveResult?.unconfirmed
        ? "We couldn’t confirm that this rep was saved. Your reflection is still here. Check your connection, then save again. It won’t be recorded twice."
        : "This rep could not be saved. Your reflection is still here so you can try again.";
    persistPracticeV2Runtime();
    renderPracticeV2();
    return;
  }

  const savedProblem = problems.find((item) => item.id === problem.id);
  const savedEntry = [...(savedProblem?.reviewHistory || [])].reverse().find((entry) => entry.attemptId === metadata.attemptId);
  const savedSolutionQuality = savedEntry?.solutionQuality || validation.metadata.solutionQuality;
  const resolvedGoalOutcome = savedEntry?.goalOutcome || gradeResult.resolvedGoalOutcome || "";
  const createdOrUpdatedGoal = gradeResult.goalRecord ? cloneState(gradeResult.goalRecord) : null;
  practiceV2Runtime.phase = "completed";
  practiceV2Runtime.completion = {
    problemId: problem.id,
    attemptId: metadata.attemptId,
    title: savedProblem?.title || recommendation.public.title,
    topic: savedProblem?.topic || "General",
    grade: practiceV2Runtime.provisionalGrade,
    assistance: savedEntry?.assistance || "",
    friction: savedEntry?.friction || "",
    solvedSlowly: STATE_V5.isSoloYellow(savedEntry),
    recommendationRationale: recommendation.private.rationale,
    nextReview: savedEntry?.nextReview || savedProblem?.nextReview || "",
    scheduleReason: gradeResult.preserveBaselineForGoal
      ? "baseline-preserved"
      : savedEntry?.heldForEarly
        ? "early-clean-hold"
        : savedEntry?.heldForOverdue
          ? "overdue-hold"
          : practiceV2Runtime.provisionalGrade === "red"
            ? "reset"
            : "rescheduled",
    taskType: recommendation.private.taskType,
    elapsedMinutes: validation.metadata.elapsedMinutes,
    solutionQuality: savedSolutionQuality,
    approachTier: savedEntry?.approachTier || validation.metadata.approachTier || "",
    approachTitle: savedEntry?.approachTitle || validation.metadata.approachTitle || "",
    timeComplexity: savedEntry?.timeComplexity || validation.metadata.timeComplexity || "",
    spaceComplexity: savedEntry?.spaceComplexity || validation.metadata.spaceComplexity || "",
    timingStatus: validation.metadata.timingStatus,
    minutesOverTarget: validation.metadata.minutesOverTarget,
    goalOutcome: resolvedGoalOutcome,
    goalCreated: Boolean(gradeResult.goalCreated),
    goalRecord: createdOrUpdatedGoal,
  };
  practiceV2Runtime.undoReceipt = cloneState(lastGradeUndo);
  practiceV2Runtime.expectedRevision = currentRevision;
  practiceV2Runtime.staleRevision = false;
  practiceV2Runtime.skippedProblemIds = [...new Set([...practiceV2Runtime.skippedProblemIds, recommendation.public.problemId])];
  persistPracticeV2Runtime();
  renderPracticeV2({ focusStep: true });
  renderMinimumPractice();
}

function renderPracticeV2Completion() {
  const completion = practiceV2Runtime?.completion;
  if (!completion) return;
  const copy = {
    red: ["Useful evidence captured.", "The plan can now prioritize the blocker before another independent check."],
    yellow: ["Partial independence recorded.", "The next rep can reinforce the weak point before testing transfer."],
    green: ["Independent evidence recorded.", "The plan can spend less time proving this exact answer and look for broader transfer."],
  }[completion.grade];
  const solutionQualityCopy = completion.solutionQuality === "brute-force"
    ? " Working brute-force credit saved; a faster approach keeps advancing."
    : completion.solutionQuality === "suboptimal"
      ? " An independent working solution keeps its credit, with faster complexity open."
      : completion.solutionQuality === "unknown"
        ? " Solution efficiency remains unverified."
        : "";
  els.practiceV2CompleteTitle.textContent = copy?.[0] || "That rep changed the plan.";
  els.practiceV2CompleteSummary.textContent = `${copy?.[1] || "The saved result will guide the next recommendation."}${solutionQualityCopy}`;
  els.practiceV2CompleteSkill.textContent = completion.topic;
  els.practiceV2CompleteEvidence.textContent = PRACTICE_V2_WORKFLOW.completionPlanUpdate(completion);
  const dates = currentV4DueDates();
  const review = dates && v4ReviewSummary({ id: completion.problemId }, dates);
  const v4Copy = dates && dates !== V4_SCHEDULE_UNAVAILABLE ? v4CompletionCopy(completion, dates[completion.problemId]) : null;
  if (els.practiceV2CompleteKicker) els.practiceV2CompleteKicker.textContent = v4Copy ? "Rep saved" : "Evidence captured";
  if (els.practiceV2CompleteEvidenceLabel) els.practiceV2CompleteEvidenceLabel.textContent = v4Copy ? "What happens next" : "Plan update";
  if (els.practiceV2CompleteReviewLabel) els.practiceV2CompleteReviewLabel.textContent = v4Copy ? "This problem" : "Exact-title review";
  if (v4Copy) {
    els.practiceV2CompleteTitle.textContent = v4Copy.title;
    els.practiceV2CompleteSummary.textContent = v4Copy.summary;
    els.practiceV2CompleteEvidence.textContent = v4Copy.next;
  }
  // The line above already gives the date, or says a retired Easy won't come back.
  els.practiceV2CompleteReview.parentElement.hidden = Boolean(v4Copy && dates[completion.problemId]?.dueDate);
  els.practiceV2CompleteReview.textContent = review
    ? (dates?.[completion.problemId]?.retired ? "No routine review scheduled." : [review.label, review.detail].filter(Boolean).join(" · "))
    : completion.nextReview
    ? `${completion.scheduleReason === "baseline-preserved" ? "Baseline kept · " : ["early-clean-hold", "overdue-hold"].includes(completion.scheduleReason) ? "Still due " : "Next "}${formatDate(completion.nextReview)}`
    : "No exact-title review scheduled";

  if (els.practiceV2CompleteGoalRow && els.practiceV2CompleteGoal) {
    let goalSummary = "";
    if (completion.goalCreated && completion.goalRecord) {
      goalSummary = `Due ${formatDate(completion.goalRecord.dueDate)}: ${completion.goalRecord.targetComplexity || approachTierLabel(completion.goalRecord.targetTier)}`;
    } else if (completion.goalOutcome === "achieved") {
      goalSummary = `Target achieved (${approachTierLabel(completion.approachTier)})`;
    } else if (completion.goalOutcome === "in-progress") {
      goalSummary = `Queued +7d${completion.goalRecord?.dueDate ? ` (${formatDate(completion.goalRecord.dueDate)})` : ""}`;
    } else if (completion.goalOutcome === "skipped") {
      goalSummary = "Baseline kept; follow-up dismissed";
    }
    els.practiceV2CompleteGoalRow.hidden = !goalSummary;
    els.practiceV2CompleteGoal.textContent = goalSummary;
  }
  renderPastSolves(completion);
}

// Earlier graded attempts at the problem you just finished, newest first. The rep being saved is left out.
function renderPastSolves(completion) {
  const section = document.querySelector("#practiceV2PastSolves");
  const problem = problems.find((item) => item.id === completion.problemId);
  const graded = (problem?.reviewHistory || [])
    .filter((entry) => isProperGrade(entry.grade) && isHistoryEntryAtOrBeforeNow(entry))
    .sort(compareHistoryEntriesNewestFirst);
  // Only tries from before this rep: another device may have undone it, or added a newer one.
  const current = graded.findIndex((entry) => entry.id === practiceV2Runtime.undoReceipt?.historyEntryId);
  const past = graded.slice(current + 1, current + 4);
  section.hidden = past.length === 0;
  document.querySelector("#practiceV2PastSolvesTitle").textContent = past.length === 1 ? "Last time" : `Your last ${past.length} tries`;
  document.querySelector("#practiceV2PastSolvesList").innerHTML = past.map((entry) => {
    const minutes = Number(entry.durationMinutes || entry.elapsedMinutes);
    const independent = isIndependentHistoryEntry(entry);
    const key = entry.grade === "red" ? "repair" : independent ? "independent" : "assisted";
    const label = entry.grade === "green" && !independent ? "Solved with help" : gradedEntryLabel(entry);
    const otherYear = String(entry.date).slice(0, 4) !== String(new Date().getFullYear());
    return `<li>
      <time datetime="${escapeAttr(entry.date)}">${escapeHtml(formatDate(entry.date, { includeYear: otherYear }))}</time>
      <span class="evidence-badge evidence-${key}">${escapeHtml(label)}</span>
      <span class="past-solve-time">${minutes > 0 ? `${minutes} min` : ""}</span>
    </li>`;
  }).join("");
}

function getNextPracticeV2Rep() {
  if (!practiceV2Runtime) return;
  const fresh = PRACTICE_V2_WORKFLOW.createRuntime();
  // Problems finished or skipped earlier are only held back for the rest of that day. A rep saved
  // yesterday must not hide today's due redo of the same problem.
  const lastRepDay = toIsoDate(new Date(practiceV2Runtime.attemptEndedAt || practiceV2Runtime.startedAt || Date.now()));
  if (lastRepDay !== toIsoDate(new Date())) practiceV2Runtime.skippedProblemIds = [];
  practiceV2Runtime.phase = "ready";
  practiceV2Runtime.chosenInLibrary = false;
  practiceV2Runtime.recommendation = null;
  practiceV2Runtime.recommendationDate = "";
  practiceV2Runtime.attemptId = "";
  practiceV2Runtime.startedAt = "";
  practiceV2Runtime.attemptEndedAt = "";
  practiceV2Runtime.lockedTimeBoxMinutes = null;
  practiceV2Runtime.provisionalGrade = "";
  practiceV2Runtime.reflectionDrafts = fresh.reflectionDrafts;
  practiceV2Runtime.approachDraft = fresh.approachDraft;
  practiceV2Runtime.completion = null;
  practiceV2Runtime.undoReceipt = null;
  practiceV2Runtime.rotationHistory = [];
  practiceV2Runtime.familiarOverrideProblemId = "";
  practiceV2Runtime.actionNotice = "";
  practiceV2Runtime.expectedRevision = currentRevision;
  practiceV2Runtime.staleRevision = false;
  if (els.gradeResult) els.gradeResult.textContent = "";
  if (els.practiceV2Error) els.practiceV2Error.textContent = "";
  persistPracticeV2Runtime();
  renderPracticeV2({ focusStep: true });
  renderMinimumPractice();
}

async function undoPracticeV2Rep() {
  if (!practiceV2Runtime?.undoReceipt) return;
  if (["attempting", "grading", "reflecting"].includes(practiceV2Runtime.phase)) {
    if (!window.confirm("Discard this unsaved attempt and undo the last saved rep?")) return;
  }
  const receipt = cloneState(practiceV2Runtime.undoReceipt);
  const problem = problems.find((item) => item.id === receipt.problemId);
  const entry = problem?.reviewHistory?.find((item) => item.id === receipt.historyEntryId);
  const pick = publicPracticeV2Recommendation(practiceV2Runtime.recommendation) || (problem && {
    problemId: receipt.createdProblemId ? `planned-${problem.titleSlug || slugFromUrl(problem.url)}` : problem.id,
    title: problem.title,
    recommendationId: entry?.recommendationId,
    algorithmVersion: entry?.algorithmVersion,
  });
  const result = await undoLastGrade({ receipt, suppressMessage: true });
  if (!result.ok) {
    window.alert(result.reason || "That rep could not be undone safely.");
    return;
  }
  practiceV2Runtime.phase = "reflecting";
  practiceV2Runtime.completion = null;
  practiceV2Runtime.undoReceipt = null;
  practiceV2Runtime.expectedRevision = currentRevision;
  practiceV2Runtime.staleRevision = false;
  practiceV2Runtime.skippedProblemIds = practiceV2Runtime.skippedProblemIds.filter((id) => id !== pick?.problemId);
  practiceV2Runtime.recommendation = restorePrivatePracticeV2Recommendation(pick);
  if (!practiceV2Runtime.recommendation) {
    practiceV2Runtime.phase = "ready";
    practiceV2Runtime.actionNotice = "Rep undone. The earlier recommendation is no longer available in this scope.";
  }
  if (els.gradeResult) els.gradeResult.textContent = "";
  if (els.practiceV2Error) els.practiceV2Error.textContent = "";
  persistPracticeV2Runtime();
  renderPracticeV2();
  renderMinimumPractice();
}

function runPracticeV2Shadow() {
  if (!isFeatureEnabled("practiceV2Shadow") || !PRACTICE_V2_ENGINE) return;

  const catalog = practiceV2Catalog();
  const skippedProblemIds = [
    ...skippedDailyPicks.review,
    ...skippedDailyPicks.new,
  ];
  const input = {
    state: buildTrackerStatePayload({}, { includeImportHistory: false }),
    catalog,
    today: toIsoDate(new Date()),
    now: new Date().toISOString(),
    capacityMinutes: Number(trainingProfile.defaultSessionMinutes || 45),
    activeProblemId: activeAttempt?.problemId || "",
    skippedProblemIds,
  };
  const readinessV1 = PRACTICE_V2_ENGINE.recommendNextRep(input);
  const readinessV2 = PRACTICE_V2_ENGINE.recommendNextRepV2
    ? PRACTICE_V2_ENGINE.recommendNextRepV2(input)
    : null;
  const trace = {
    generatedAt: new Date().toISOString(),
    liveV0: {
      reviewProblemId: dailyPicks.review?.id || null,
      newProblemId: dailyPicks.newProblem?.id || null,
    },
    readinessV1,
  };
  if (readinessV2) trace.readinessV2 = readinessV2;

  window.__practiceV2Shadow = trace;
  console.info("[practice-v2 shadow]", trace);
}

function renderSkipControls() {
  els.skipReviewBtn.disabled = !dailyPicks.review;
  els.skipNewBtn.disabled = !dailyPicks.newProblem;
}

function skipDailyPick(type) {
  const item = type === "review" ? dailyPicks.review : dailyPicks.newProblem;
  const key = item ? dailyPickKey(type, item) : "";
  if (!key) return;

  if (type === "new" && isColdPracticePick(item)) {
    if (coldGradeDraft && !window.confirm("Discard the unfinished cold-check record and remove this pick?")) return;
    coldGradeDraft = null;
    coldPracticeProblemId = "";
    if (activeAttempt?.problemId === item.id) activeAttempt = null;
    clearPostGradeNote();
    persistColdWorkflowSession();
    renderDailyPicks({ preserveReview: true });
    return;
  }
  const attemptContext = attemptContextFor(type, item);
  if (activeAttempt?.type === attemptContext && activeAttempt.problemId === item.id) {
    if (!window.confirm(`You started ${item.title}. Skip it and leave that attempt?`)) return;
    activeAttempt = null;
    persistColdWorkflowSession();
  }
  skippedDailyPicks[type].add(key);
  renderDailyPicks({
    preserveNew: type === "review",
    preserveReview: type === "new",
  });
}

function renderRecommendationCard(type, item) {
  const card = type === "review" ? els.reviewCard : els.newCard;
  const title = type === "review" ? els.reviewTitle : els.newTitle;
  const meta = type === "review" ? els.reviewMeta : els.newMeta;
  const openLink = type === "review" ? els.reviewOpenLink : els.newOpenLink;
  const buttons = card.querySelectorAll("[data-grade]");
  const recoveryButton = type === "review" ? els.reviewRecoveryBtn : null;
  const isColdCheck = type === "new" && isColdPracticePick(item);
  const cardLabel = card.querySelector(".card-label");
  const timerNudge = card.querySelector(".leetcode-timer-nudge");
  const startButton = type === "review" ? els.reviewStartAttemptBtn : els.newStartAttemptBtn;
  const attemptState = type === "review" ? els.reviewAttemptState : els.newAttemptState;
  resetAttemptState(type);
  if (cardLabel) cardLabel.textContent = isColdCheck ? "Cold check" : type === "review" ? "Review" : "New";
  if (startButton) startButton.textContent = isColdCheck ? "Start cold check" : type === "review" ? "Start review" : "Start new";
  if (timerNudge) {
    timerNudge.textContent = type === "review"
      ? "Use LeetCode's stopwatch while solving. Review target: 10-20 min."
      : "Use LeetCode's stopwatch while solving. Easy 20 min, Medium 30 min, Hard 45 min.";
  }

  if (!item) {
    card.dataset.problemId = "";
    title.textContent = type === "review" ? "No due review" : `No unattempted ${getSelectedStudyList().label}`;
    meta.textContent =
      type === "review"
        ? "Nothing is due today. New graded work will schedule future reviews."
        : `Seed ${getSelectedStudyList().label} or add more problems when you want a larger queue.`;
    if (type === "review") {
      els.reviewReason.textContent = "";
      setReviewReasonVisibility(false);
    }
    openLink.hidden = true;
    openLink.removeAttribute("href");
    if (recoveryButton) {
      recoveryButton.hidden = true;
      recoveryButton.classList.remove("is-passive");
      recoveryButton.removeAttribute("aria-disabled");
    }
    setAttemptUnavailable(type);
    buttons.forEach((button) => (button.disabled = true));
    return;
  }

  card.dataset.problemId = item.id || "";
  card.dataset.slug = item.titleSlug || "";
  card.dataset.attemptContext = isColdCheck ? "cold" : type;
  const timebox = attemptTimebox(type, item);
  if (attemptState) {
    const heading = attemptState.querySelector("strong");
    const copy = attemptState.querySelector("span");
    if (heading) heading.textContent = isColdCheck ? "Cold check started" : type === "review" ? "Review started" : "New attempt started";
    if (copy) copy.textContent = `${timebox} target · record the final time after grading`;
  }
  if (timerNudge && isColdCheck) {
    timerNudge.textContent = `Start LeetCode's stopwatch. Target: ${timebox}. After grading, record the final time, result, assistance, and blocker here.`;
  } else if (timerNudge) {
    timerNudge.textContent = type === "review"
      ? "Use LeetCode's stopwatch while solving. Review target: 10-20 min."
      : "Use LeetCode's stopwatch while solving. Easy 20 min, Medium 30 min, Hard 45 min.";
  }
  title.textContent = item.title;
  meta.innerHTML = renderRecommendationMeta([
    { label: "Topic", value: item.topic || "General" },
    { label: "Difficulty", value: item.difficulty || "Medium" },
    {
      label: type === "review" ? "Timing" : "Source",
      value: type === "review"
        ? reviewTimingLabel(item.nextReview)
        : isColdCheck
          ? "Previously seen; current recall unverified"
          : `Next unattempted ${getSelectedStudyList().label}`,
    },
    { label: "Stage", value: isColdCheck ? "Cold baseline" : stageName(item.stage) },
    { label: "Target", value: timebox },
  ]);
  if (type === "review") {
    els.reviewReason.textContent = explainReviewPick(item);
    setReviewReasonVisibility(Boolean(els.reviewReason.textContent));
  }
  const openUrl = safeUrl(item.url);
  if (openUrl) {
    openLink.href = openUrl;
    openLink.textContent = problemLinkLabel(openUrl);
    openLink.hidden = false;
  } else {
    openLink.hidden = true;
    openLink.removeAttribute("href");
  }
  if (recoveryButton) {
    if (!canUseRecoveryLane()) {
      recoveryButton.hidden = true;
      recoveryButton.classList.remove("is-passive");
      recoveryButton.removeAttribute("aria-disabled");
    } else {
      const inRecoveryLane = recoveryProblemIds.includes(item.id);
      const canAddToRecovery = item.id && !inRecoveryLane && clampStage(item.stage) < RECOVERY_GRADUATION_STAGE;
      recoveryButton.textContent = inRecoveryLane ? "In Recovery Lane" : "Add to Recovery Lane";
      recoveryButton.classList.toggle("is-passive", inRecoveryLane);
      recoveryButton.disabled = !inRecoveryLane && !canAddToRecovery;
      recoveryButton.setAttribute("aria-disabled", inRecoveryLane ? "true" : "false");
      recoveryButton.hidden = false;
    }
  }
  buttons.forEach((button) => (button.disabled = false));
  syncAttemptState(type, item);
}

function attemptTimebox(type, item) {
  if (type === "review") return "10-20 min";
  const difficulty = normalizeDifficulty(item?.difficulty);
  return `${NEW_ATTEMPT_TIMEBOX_MINUTES[difficulty]} min`;
}

function resetAttemptState(type) {
  const card = type === "review" ? els.reviewCard : els.newCard;
  const startButton = type === "review" ? els.reviewStartAttemptBtn : els.newStartAttemptBtn;
  const attemptState = type === "review" ? els.reviewAttemptState : els.newAttemptState;
  card?.classList.remove("is-attempting");
  if (startButton) {
    startButton.hidden = false;
    startButton.disabled = false;
  }
  if (attemptState) attemptState.hidden = true;
}

function attemptContextFor(type, item) {
  return type === "new" && isColdPracticePick(item) ? "cold" : type;
}

function syncAttemptState(type, item) {
  if (!item || !activeAttempt) return;
  const context = attemptContextFor(type, item);
  if (activeAttempt.problemId !== item.id || activeAttempt.type !== context) return;

  const card = type === "review" ? els.reviewCard : els.newCard;
  const startButton = type === "review" ? els.reviewStartAttemptBtn : els.newStartAttemptBtn;
  const attemptState = type === "review" ? els.reviewAttemptState : els.newAttemptState;
  card?.classList.add("is-attempting");
  if (startButton) startButton.hidden = true;
  if (attemptState) attemptState.hidden = false;
}

function setAttemptUnavailable(type) {
  const startButton = type === "review" ? els.reviewStartAttemptBtn : els.newStartAttemptBtn;
  const attemptState = type === "review" ? els.reviewAttemptState : els.newAttemptState;
  if (startButton) {
    startButton.hidden = false;
    startButton.disabled = true;
  }
  if (attemptState) attemptState.hidden = true;
}

function startAttempt(type) {
  const item = type === "review" ? dailyPicks.review : dailyPicks.newProblem;
  if (!item) return;
  const context = attemptContextFor(type, item);
  if (!allowAttemptSwitch(context, item)) return;
  activeAttempt = { type: context, problemId: item.id, title: item.title };
  persistColdWorkflowSession();
  syncAttemptState(type, item);
  const card = type === "review" ? els.reviewCard : els.newCard;
  window.setTimeout(() => {
    card?.querySelector(".grade-btn:not(:disabled)")?.focus({ preventScroll: true });
  }, 80);
}

function allowAttemptSwitch(nextType, nextProblem) {
  if (!activeAttempt || (activeAttempt.type === nextType && activeAttempt.problemId === nextProblem.id)) return true;
  const activeProblem = problems.find((problem) => problem.id === activeAttempt.problemId);
  const activeTitle = activeProblem?.title || activeAttempt.title || "the current problem";
  if (coldGradeDraft) {
    const discard = window.confirm(
      `You have an unfinished cold-check record for ${activeTitle}. Discard that draft and switch to ${nextProblem.title}?`,
    );
    if (!discard) {
      resumeColdGradeDraft();
      return false;
    }
    cancelColdGradeDraft({ keepSelection: true, renderAfter: false });
  } else if (!window.confirm(`You started ${activeTitle}. Switch to ${nextProblem.title}?`)) {
    return false;
  }
  activeAttempt = null;
  persistColdWorkflowSession();
  return true;
}

function setReviewReasonVisibility(isVisible) {
  const reasonDetail = els.reviewReason?.closest(".pick-reason-detail");
  if (reasonDetail) reasonDetail.hidden = !isVisible;
}

function renderRecommendationMeta(items) {
  return items
    .map(
      (item) => `
        <span>
          <small>${escapeHtml(item.label)}</small>
          <strong>${escapeHtml(item.value)}</strong>
        </span>
      `,
    )
    .join("");
}

function explainReviewPick(item) {
  if (!item?.nextReview) return "";

  const daysOverdue = getDaysOverdue(item.nextReview);
  const timing =
    daysOverdue > 0
      ? `Why this review: it has the earliest due date and is ${daysOverdue} ${daysOverdue === 1 ? "day" : "days"} overdue.`
      : "Why this review: it has the earliest due date and is due today.";
  const sameDateReviews = getDueReviews().filter((problem) => problem.nextReview === item.nextReview);
  if (sameDateReviews.length <= 1) return timing;

  const recentTopics = getRecentTopics(7);
  const pickedPenalty = topicPenalty(item.topic, recentTopics);
  const minPenalty = Math.min(...sameDateReviews.map((problem) => topicPenalty(problem.topic, recentTopics)));
  return pickedPenalty === minPenalty
    ? `${timing} It also fits the same-day topic balance.`
    : timing;
}

function renderLibrary() {
  const recorded = problemsWithLeetcodeLibraryHistory();
  const otherOption = els.listFilter.querySelector('option[value="other"]');
  const hasOther = recorded.some((problem) => !effectiveMemberships(problem).includes("neetcode250"));
  if (otherOption) otherOption.hidden = !hasOther;
  if (!hasOther && els.listFilter.value === "other") els.listFilter.value = "neetcode250";
  const otherScopeNote = document.querySelector("#otherScopeNote");
  if (otherScopeNote) otherScopeNote.hidden = els.listFilter.value !== "other";
  const dates = currentV4DueDates();
  renderRows(getFilteredProblems(recorded, dates), dates);
}

function renderRows(rows, dates) {
  renderFilterBanner();
  renderSortHeaders();
  els.resultCount.textContent = `${rows.length} ${rows.length === 1 ? "problem" : "problems"}`;
  els.emptyLibraryImportBtn.hidden = problems.length > 0 || getLeetcodeHistory().length > 0 || !canUseLeetcodeImport() || isPhoneOrTablet();
  els.emptyState.style.display = rows.length ? "none" : "block";
  if (els.resetLibraryFiltersBtn) els.resetLibraryFiltersBtn.hidden = rows.length > 0;

  const fragment = document.createDocumentFragment();
  const shown = rows.length <= LIBRARY_FULL_LIST_MAX ? rows.length : libraryRowLimit;
  const hiddenRows = Math.max(0, rows.length - shown);
  rows.slice(0, shown).forEach((problem) => {
    const tr = document.createElement("tr");
    if (problem.leetcodeLibraryOnly && !isPracticeV2LibraryAttemptActive(problem)) {
      tr.innerHTML = renderImportedLeetcodeLibraryRow(problem);
      if (isFeatureEnabled("practiceV2")) tr.className = "library-v2-row";
      fragment.appendChild(tr);
      return;
    }
    if (isFeatureEnabled("practiceV2")) {
      tr.className = "library-v2-row";
      tr.innerHTML = renderPracticeV2LibraryRow(problem, dates);
      fragment.appendChild(tr);
      return;
    }

    const seenUnverified = isSeenUnverified(problem);
    const displayStatus = problemDisplayStatus(problem);
    const displayStage = problemDisplayStage(problem);
    const displayReview = problemDisplayReview(problem);
    const reviewClass = !seenUnverified && isReviewDue(problem.nextReview) ? "review-due" : "";
    const titleNode = problem.catalogOnly
      ? `<strong class="library-problem-title">${escapeHtml(problem.title)}</strong>`
      : `<button type="button" data-edit="${escapeAttr(problem.id)}">${escapeHtml(problem.title)}</button>`;
    const openUrl = safeUrl(problem.url);
    const openNode = openUrl
      ? `<a class="icon-btn row-open-link row-action-btn row-action-primary" href="${escapeAttr(openUrl)}" target="_blank" rel="noreferrer" aria-label="${escapeAttr(problemLinkLabel(openUrl))}: ${escapeAttr(problem.title)}">${escapeHtml(problemLinkLabel(openUrl))}</a>`
      : "";
    const recoveryNode =
      !problem.catalogOnly && canUseRecoveryLane() && clampStage(problem.stage) < RECOVERY_GRADUATION_STAGE && !recoveryProblemIds.includes(problem.id)
        ? `<button class="icon-btn row-action-btn recovery-row-btn" type="button" data-recovery-add="${escapeAttr(problem.id)}" aria-label="Add ${escapeAttr(problem.title)} to Recovery Lane">Recover</button>`
        : "";
    const practiceNode = seenUnverified && !isFeatureEnabled("practiceV2")
      ? `<button class="icon-btn row-action-btn cold-practice-btn" type="button" data-cold-practice="${escapeAttr(problem.id)}" aria-label="Practice ${escapeAttr(problem.title)} now">Practice now</button>`
      : "";
    const memberships = renderMembershipBadges(problem);
    const attempts = Number(problem.completionCount || 0);
    const compactMeta = [
      problem.difficulty,
      problem.topic || "General",
      `${attempts} ${attempts === 1 ? "attempt" : "attempts"}`,
      displayReview,
    ]
      .filter(Boolean)
      .map((item) => `<span>${escapeHtml(item)}</span>`)
      .join("");
    const compactSignals = `
      <span class="stage-pill ${seenUnverified ? "stage-unverified" : ""}">${escapeHtml(displayStage)}</span>
      <span class="pill ${seenUnverified ? "status-unverified" : `status-${problem.status}`}">${escapeHtml(displayStatus)}</span>
      <span class="review-date ${reviewClass}">${escapeHtml(displayReview)}</span>
    `;

    tr.innerHTML = `
      <td>
        <div class="problem-title">
          ${titleNode}
          <span class="problem-meta-compact">${compactMeta}</span>
          <span class="notes-preview">${escapeHtml(problem.notes || "No notes yet")}</span>
          ${memberships}
          ${renderLeetcodeHistoryBadge(problem.leetcodeImported)}
          <span class="row-mobile-signals">${compactSignals}</span>
        </div>
      </td>
      <td><span class="pill ${seenUnverified ? "status-unverified" : `status-${problem.status}`}">${escapeHtml(displayStatus)}</span></td>
      <td><span class="stage-pill ${seenUnverified ? "stage-unverified" : ""}">${escapeHtml(displayStage)}</span></td>
      <td><span class="difficulty-${problem.difficulty}">${problem.difficulty}</span></td>
      <td>${escapeHtml(problem.topic || "General")}</td>
      <td>${Number(problem.completionCount || 0)}</td>
      <td><span class="review-date ${reviewClass}">${escapeHtml(displayReview)}</span></td>
      <td>
        <div class="row-actions">
          ${openNode}
          ${practiceNode}
          ${recoveryNode}
          ${renderLibraryBackfillButton(problem, "row-action-btn")}
          ${problem.catalogOnly ? "" : `<button class="icon-btn row-action-btn" type="button" data-edit="${escapeAttr(problem.id)}" aria-label="Edit ${escapeAttr(problem.title)}">Details</button>`}
        </div>
      </td>
    `;

    fragment.appendChild(tr);
  });
  if (hiddenRows > 0) {
    const tr = document.createElement("tr");
    tr.className = "library-more-row";
    const columns = els.problemRows.closest("table")?.querySelectorAll("thead th").length || 1;
    tr.innerHTML = `<td colspan="${columns}"><button class="ghost-btn small-btn" type="button" data-library-more>Show ${Math.min(LIBRARY_PAGE_SIZE, hiddenRows)} more</button> <small>${hiddenRows} more match these filters. Search or filter to narrow them down.</small></td>`;
    fragment.appendChild(tr);
  }
  els.problemRows.replaceChildren(fragment);
}

function renderLibraryBackfillButton(problem, buttonClass = "small-btn") {
  const target = problem.catalogOnly || problem.leetcodeLibraryOnly
    ? `data-catalog-backfill="${escapeAttr(problem.titleSlug)}"`
    : `data-backfill="${escapeAttr(problem.id)}"`;
  return `<button class="ghost-btn ${buttonClass} library-backfill-btn" type="button" ${target} aria-label="Log attempt for ${escapeAttr(problem.title)}">Log attempt</button>`;
}

function renderPracticeV2LibraryRow(problem, dates) {
  const activeAttempt = isPracticeV2LibraryAttemptActive(problem);
  const phase = practiceV2Runtime?.phase || "ready";
  const evidence = activeAttempt
    ? {
        key: "active",
        label: phase === "ready" ? "Active recommendation" : "Attempt in progress",
        detail: phase === "ready"
          ? "Topic & spoilers hidden until reflection."
          : "Finish or cancel the attempt to reveal evidence.",
        stale: false,
      }
    : getProblemEvidenceSummary(problem);
  const exactReview = activeAttempt
    ? { label: phase === "ready" ? "Hidden while queued" : "Hidden during attempt", detail: "Your exact-title schedule is unchanged." }
    : dates ? v4ReviewSummary(problem, dates) : getExactReviewSummary(problem);
  const untracked = problem.catalogOnly || problem.leetcodeLibraryOnly;
  const titleNode = activeAttempt
    ? `<strong class="library-problem-title is-locked">${escapeHtml(problem.title)}</strong>`
    : untracked ? renderUntrackedTitle(problem) : `<button class="library-problem-title" type="button" data-edit="${escapeAttr(problem.id)}" aria-label="Open details for ${escapeAttr(problem.title)}">${escapeHtml(problem.title)}</button>`;
  const topic = activeAttempt ? "Topic hidden during active rep" : problem.topic || "General";
  const memberships = renderMembershipBadges(problem, { smallestListOnly: true });
  const approaches = !activeAttempt && Array.isArray(problem.approaches) ? problem.approaches : [];
  const activeGoal = !activeAttempt
    ? (practiceGoals || []).filter((goal) => goal.problemId === problem.id && goal.status === "active")
      .sort((a, b) => (a.dueDate || "9999-99-99").localeCompare(b.dueDate || "9999-99-99"))[0]
    : null;
  const tierRank = { "brute-force": 1, "better-than-brute": 2, "interview-alternative": 3, "interview-optimal": 4, stretch: 5 };
  const topApproach = approaches.length > 0
    ? [...approaches].sort((a, b) => (tierRank[b.tier] || 0) - (tierRank[a.tier] || 0))[0]
    : null;
  const extraBadges = [
    topApproach
      ? `<span class="library-approach-chip">${escapeHtml(approachTierLabel(topApproach.tier))}${approaches.length > 1 ? ` · ${approaches.length}` : ""}</span>`
      : "",
    activeGoal
      ? `<span class="library-goal-chip">${escapeHtml(activeGoal.targetComplexity || "Recall goal")}</span>`
      : "",
  ].filter(Boolean).join("");
  const openUrl = safeUrl(problem.url);
  const inActiveRep = activeAttempt && ["attempting", "grading", "reflecting", "saving"].includes(phase);
  const openNode = openUrl
    ? renderLibraryOpenLink(openUrl, problem.title)
    : "";
  const backfillNode = inActiveRep ? "" : renderLibraryBackfillButton(problem);

  return `
    <td class="library-problem-cell">
      <div class="library-problem-main">
        ${titleNode}
        <p class="library-problem-meta">
          <span class="difficulty-${escapeAttr(problem.difficulty)}">${escapeHtml(problem.difficulty)}</span>
          <span aria-hidden="true">&middot;</span>
          <span>${escapeHtml(topic)}</span>
          ${memberships}
        </p>
        ${extraBadges || problem.leetcodeImported ? `<div class="library-memberships">${extraBadges}${renderLeetcodeHistoryBadge(problem.leetcodeImported)}</div>` : ""}
      </div>
    </td>
    <td class="library-evidence-cell">
      <div class="library-evidence">
        <span class="evidence-badge evidence-${escapeAttr(evidence.key)}">${escapeHtml(evidence.label)}</span>
        ${evidence.stale && !isFeatureEnabled("recommendationV4") ? `<span class="evidence-modifier">Stale</span>` : ""}
        ${evidence.detail ? `<small>${escapeHtml(evidence.detail)}</small>` : ""}
      </div>
    </td>
    <td class="library-review-cell">
      <div class="library-exact-review">
        <strong>${escapeHtml(exactReview.label)}</strong>
        <small>${escapeHtml(exactReview.detail)}</small>
      </div>
    </td>
    <td class="library-action-cell">
      <div class="library-v2-actions">
        ${renderLibrarySolveButton(problem)}
        ${backfillNode}
        ${openNode}
      </div>
    </td>
  `;
}

const renderUntrackedTitle = (problem) => `<button class="library-problem-title" type="button" data-open-slug="${escapeAttr(problemIdentitySlug(problem))}" aria-label="Open details for ${escapeAttr(problem.title)}">${escapeHtml(problem.title)}</button>`;

const renderLibraryOpenLink = (url, title) => `<a class="library-external-link library-open-link" href="${escapeAttr(url)}" target="_blank" rel="noreferrer" title="${escapeAttr(problemLinkLabel(url))}" aria-label="${escapeAttr(problemLinkLabel(url))}: ${escapeAttr(title)}"><span aria-hidden="true">&#8599;</span></a>`;

function renderLibrarySolveButton(problem) {
  if (!canSolveFromLibrary(problem)) return "";
  const label = isPracticeV2MidAttempt(problem) ? "Continue" : "Solve";
  return `<button class="ghost-btn small-btn library-solve-btn" type="button" data-solve="${escapeAttr(problem.id)}" data-slug="${escapeAttr(problemIdentitySlug(problem))}" aria-label="${label} ${escapeAttr(problem.title)}">${label}</button>`;
}

function isPracticeV2LibraryAttemptActive(problem) {
  if (!isFeatureEnabled("practiceV2") || !practiceV2Runtime) return false;
  if (!["ready", "attempting", "grading", "reflecting", "saving"].includes(practiceV2Runtime.phase)) return false;
  const pick = practiceV2Runtime.recommendation?.public;
  if (!pick) return false;
  const slug = slugFromUrl(pick.url);
  return pick.problemId === problem.id || (slug ? slug === problemIdentitySlug(problem) :
    practiceV2ProblemForRecommendation()?.id === problem.id);
}

function isPracticeV2MidAttempt(problem) {
  return ["attempting", "grading", "reflecting", "saving"].includes(practiceV2Runtime?.phase) &&
    isPracticeV2LibraryAttemptActive(problem);
}

function toggleLibrarySecondaryFilters() {
  if (!els.secondaryFiltersRow || !els.toggleFiltersBtn) return;
  const open = els.secondaryFiltersRow.classList.toggle("is-open");
  els.toggleFiltersBtn.setAttribute("aria-expanded", String(open));
  els.toggleFiltersBtn.textContent = open ? "Hide filters" : "More filters";
}

function getProblemEvidenceSummary(problem) {
  const latestGrade = latestProperGradeEntry(problem);
  if (!latestGrade) {
    const hasPriorContext = Boolean(problem.leetcodeImported) || isSeenUnverified(problem) || isAttempted(problem);
    return hasPriorContext
      ? {
          key: "unverified",
          label: "Assessment pending",
          detail: "Historical exposure only; current recall is unverified.",
          stale: false,
        }
      : {
          key: "unseen",
          label: "Unseen",
          detail: "",
          stale: false,
        };
  }

  const date = normalizeDate(latestGrade.date);
  const ageDays = date ? Math.max(0, Math.floor((dateOnly(new Date()) - parseIsoDate(date)) / 86400000)) : 0;
  const byGrade = {
    red: { key: "repair", label: "Needs repair" },
    yellow: STATE_V5.isSoloYellow(latestGrade)
      ? { key: "independent", label: "Independent" }
      : { key: "assisted", label: "Assisted" },
    green: isIndependentHistoryEntry(latestGrade)
      ? { key: "independent", label: "Independent" }
      : { key: "assisted", label: "Assisted" },
  };
  const state = byGrade[latestGrade.grade] || byGrade.yellow;
  return {
    ...state,
    detail: date ? `Last tried ${formatDate(date)}` : "Latest honest result recorded",
    stale: Boolean(date && ageDays > PRACTICE_V2_EVIDENCE_WINDOW_DAYS),
  };
}

function isIndependentHistoryEntry(entry) {
  return STATE_V5.isIndependentAttempt(entry);
}

function latestProperGradeEntry(problem) {
  const today = toIsoDate(new Date());
  const now = new Date().toISOString();
  const latestHistoryEntry = PRACTICE_V2_ENGINE?.properAttempts
    ? PRACTICE_V2_ENGINE.properAttempts(problem, {
        throughDate: today,
        throughTimestamp: now,
      }).at(-1) || null
    : (problem.reviewHistory || [])
      .filter((entry) => isProperGrade(entry.grade) && isHistoryEntryAtOrBeforeNow(entry))
      .map((entry, index) => ({ entry, index, value: libraryHistoryDateValue(entry.date) }))
      .sort((a, b) => a.value - b.value || a.index - b.index)
      .at(-1)?.entry;

  if (latestHistoryEntry) return latestHistoryEntry;
  if (!isProperGrade(problem.lastGrade)) return null;

  const fallbackDate = normalizeDate(problem.lastReviewedAt || problem.firstAttemptAt);
  if (fallbackDate && fallbackDate > today) return null;

  return {
    grade: problem.lastGrade,
    date: fallbackDate,
    source: "legacy-summary",
  };
}

function isHistoryEntryAtOrBeforeNow(entry) {
  const today = toIsoDate(new Date());
  const date = normalizeDate(entry?.date || entry?.occurredAt || entry?.completedAt || entry?.createdAt);
  if (!date || date > today) return false;

  const timestamp = PRACTICE_V2_ENGINE?.attemptOccurrenceTimestamp?.(entry);
  return !Number.isFinite(timestamp) || timestamp <= Date.now();
}

function libraryHistoryDateValue(value) {
  const normalized = normalizeDate(value);
  return normalized ? parseIsoDate(normalized).getTime() : 0;
}

function latestLibraryActivityValue(problem) {
  return Math.max(
    libraryHistoryDateValue(problem.leetcodeImported?.lastSubmitted),
    ...(problem.reviewHistory || [])
      .filter(isHistoryEntryAtOrBeforeNow)
      .map((entry) => libraryHistoryDateValue(entry.date || entry.occurredAt || entry.completedAt || entry.createdAt)),
  );
}

function getExactReviewSummary(problem) {
  const familiarity = latestActiveFamiliarityEntry(problem);
  const familiarReview = normalizeDate(familiarity?.eligibleAgainAt);
  const nextReview = getPracticeV2EffectiveReviewDate(problem);
  if (
    familiarReview &&
    familiarReview > toIsoDate(new Date()) &&
    familiarReview === nextReview
  ) {
    return {
      label: "Marked familiar",
      detail: `${formatDate(familiarReview)} · next exact-title eligibility`,
    };
  }
  if (!hasProperGradeHistory(problem)) {
    return {
      label: "Not scheduled",
      detail: isAttempted(problem) ? "Starts after an honest assessment." : "Starts after the first grade.",
    };
  }

  if (!nextReview) return { label: "Not scheduled", detail: "No exact-title date set." };
  return {
    label: isReviewDue(nextReview) ? "Due now" : "Scheduled",
    detail: `${formatDate(nextReview)} · same-title recall`,
  };
}

function getPracticeV2EffectiveReviewDate(problem) {
  const scheduledReview = normalizeDate(problem?.nextReview);
  if (!isFeatureEnabled("practiceV2")) return scheduledReview;

  const familiarReview = normalizeDate(latestActiveFamiliarityEntry(problem)?.eligibleAgainAt);
  if (!scheduledReview) return familiarReview;
  if (!familiarReview) return scheduledReview;
  return familiarReview > scheduledReview ? familiarReview : scheduledReview;
}

function latestActiveFamiliarityEntry(problem) {
  if (!PRACTICE_V2_ENGINE?.familiarityEvents) return null;
  return PRACTICE_V2_ENGINE.familiarityEvents(problem, {
    throughDate: toIsoDate(new Date()),
    throughTimestamp: new Date().toISOString(),
  }).at(-1) || null;
}

// The lists nest (Blind 75 is part of NeetCode 150, which is part of 250), so a row only needs the smallest one.
function renderMembershipBadges(problem, { smallestListOnly = false } = {}) {
  const memberships = effectiveMemberships(problem);
  const premium = BUILT_IN_CATALOG.match?.(problem)?.premium ? `<span class="mini-pill premium-pill">Premium</span>` : "";
  return Object.values(STUDY_LISTS)
    .filter((list) => memberships.includes(list.membership))
    .slice(0, smallestListOnly ? 1 : undefined)
    .map((list) => `<span class="mini-pill">${escapeHtml(list.label)}</span>`)
    .join("") + premium;
}

function renderTopicOptions() {
  const current = els.topicFilter.value;
  const topics = getKnownTopics();
  els.topicFilter.innerHTML = `<option value="all">All topics</option>`;

  topics.forEach((topic) => {
    const option = document.createElement("option");
    option.value = topic;
    option.textContent = topic;
    els.topicFilter.appendChild(option);
  });

  els.topicFilter.value = topics.includes(current) ? current : "all";
}

function renderProblemTopicOptions(selectedTopic = "") {
  const normalizedSelected = canonicalTopic(selectedTopic);
  const topics = getKnownTopics(normalizedSelected);
  els.topicInput.innerHTML = "";

  topics.forEach((topic) => {
    const option = document.createElement("option");
    option.value = topic;
    option.textContent = topic;
    els.topicInput.appendChild(option);
  });

  els.topicInput.value = normalizedSelected;
}

function getKnownTopics(extraTopic = "") {
  return [
    ...new Set(
      [
        "General",
        extraTopic,
        ...problems.map((problem) => problem.topic),
        ...Object.values(STUDY_LISTS).flatMap((list) => list.problems.map((problem) => problem.topic)),
      ]
        .map(canonicalTopic)
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b));
}

function renderImportMeta() {
  if (!els.importMeta) return;
  if (!importMeta) {
    els.importMeta.textContent = "";
    els.importMeta.hidden = true;
    return;
  }

  els.importMeta.hidden = false;
  els.importMeta.textContent = `Imported ${importMeta.rowCount} rows from ${importMeta.sourceFileName} on ${formatDate(importMeta.importedAt)}. Solved problems count as earlier attempts.`;
}

function getFilteredProblems(recorded, v4Dates) {
  const query = els.searchInput.value.trim().toLowerCase();
  const querySlug = slugFromUrl(query) || slugifyTitle(query);
  const status = els.statusFilter.value;
  const difficulty = els.difficultyFilter.value;
  const topic = els.topicFilter.value;
  const list = els.listFilter.value;
  const usesAdaptivePractice = isFeatureEnabled("practiceV2");
  let candidates = recorded;
  if (list !== "other" && list !== "due") {
    const bySlug = new Map(recorded.map((problem) => [problemIdentitySlug(problem), problem]));
    const inCatalog = new Set();
    candidates = BUILT_IN_CATALOG.catalog
      .filter((plan) => list === "leetcode" || plan.listMemberships.includes(list))
      .map((plan) => {
        inCatalog.add(plan.slug);
        return bySlug.get(plan.slug) || {
          ...plan, id: `catalog:${plan.slug}`, titleSlug: plan.slug, status: "todo", stage: 0, catalogOnly: true,
        };
      });
    // All LeetCode also keeps your own problems that aren't in the catalog (custom ones).
    if (list === "leetcode") {
      candidates.push(...recorded.filter((problem) => !inCatalog.has(problemIdentitySlug(problem))));
      // Without Premium, premium problems you haven't practiced or imported stay hidden.
      if (!hasLeetcodePremium()) candidates = candidates.filter((problem) => !(problem.catalogOnly && problem.premium));
    }
  }

  return candidates
    .filter((problem) => {
      const activeAttempt = usesAdaptivePractice && isPracticeV2LibraryAttemptActive(problem);
      const midAttempt = usesAdaptivePractice && isPracticeV2MidAttempt(problem);
      const evidence = usesAdaptivePractice
        ? (activeAttempt
            ? { key: "active", label: "Active rep", stale: false }
            : getProblemEvidenceSummary(problem))
        : null;
      const derivedStatus = usesAdaptivePractice
        ? evidence.key
        : isSeenUnverified(problem)
          ? "unverified"
          : problem.status;
      const haystack = [
        problem.title,
        activeAttempt ? "" : problem.topic,
        usesAdaptivePractice ? "" : problem.notes,
        problem.difficulty,
        activeAttempt ? "" : derivedStatus,
        usesAdaptivePractice ? evidence.label : problemDisplayStage(problem),
      ]
        .join(" ")
        .toLowerCase();
      return (
        (!query || haystack.includes(query) || (querySlug && querySlug === problemIdentitySlug(problem))) &&
        (status === "all" || (!midAttempt && (status === "due" && v4Dates
          ? isV4ProblemDue(v4Dates, problem)
          : usesAdaptivePractice ? evidenceFilterMatches(usesAdaptivePractice ? getProblemEvidenceSummary(problem) : evidence, status) : derivedStatus === status))) &&
        (difficulty === "all" || problem.difficulty === difficulty) &&
        (topic === "all" || (!midAttempt && canonicalTopic(problem.topic) === canonicalTopic(topic))) &&
        (list !== "other" || !effectiveMemberships(problem).includes("neetcode250")) &&
        (list !== "due" || (effectiveMemberships(problem).includes("neetcode250") && hasProperGradeHistory(problem) && isReviewDue(
            usesAdaptivePractice ? getPracticeV2EffectiveReviewDate(problem) : problem.nextReview,
          )))
      );
    })
    .sort((a, b) => sortProblems(a, b, v4Dates));
}

// Reserve null for v4 being off. A failed calculation must never show the old schedule.
const V4_SCHEDULE_UNAVAILABLE = Object.freeze({});
function currentV4DueDates() {
  if (!isFeatureEnabled("practiceV2") || !isFeatureEnabled("recommendationV4")) return null;
  if (!PRACTICE_V2_ENGINE?.v4DueDates) return V4_SCHEDULE_UNAVAILABLE;
  try {
    return PRACTICE_V2_ENGINE.v4DueDates({
      state: buildTrackerStatePayload({}, { includeImportHistory: false }),
      catalog: practiceV2Catalog(),
      studyListScope: practiceScopeValue(),
      today: toIsoDate(new Date()),
      now: new Date().toISOString(),
    });
  } catch {
    return V4_SCHEDULE_UNAVAILABLE;
  }
}

function isV4ProblemDue(v4Dates, problem) {
  const entry = v4Dates?.[problem.id];
  return Boolean(entry && !entry.retired && !entry.coolingDown && !entry.deferredUntil && entry.dueDate && isReviewDue(entry.dueDate));
}

// Shown on a problem's details when v4 is on.
function v4ReviewSummary(problem, dates = currentV4DueDates()) {
  const entry = dates?.[problem.id];
  if (!dates || dates === V4_SCHEDULE_UNAVAILABLE) return { label: "Schedule unavailable", detail: "Refresh to try again." };
  if (!entry?.dueDate) {
    if (BUILT_IN_CATALOG.match(problem)?.premium && !hasLeetcodePremium()) {
      return { label: "Paused", detail: "LeetCode Premium is off." };
    }
    return { label: "Not scheduled", detail: hasProperGradeHistory(problem) ? "Outside your practice scope." : "Starts after your first graded attempt." };
  }
  if (entry.deferredUntil) return { label: "Marked familiar", detail: `Eligible again from ${formatDate(entry.deferredUntil)}` };
  if (entry.coolingDown) return { label: "Scheduled", detail: "Available after the 24-hour break." };
  if (entry.retired) return { label: "Retired", detail: "No routine review scheduled." };
  if (entry.lane === "goal") return { label: "Approach goal", detail: `Due ${formatDate(entry.dueDate)}` };
  if (isReviewDue(entry.dueDate)) {
    const late = getDaysOverdue(entry.dueDate);
    return { label: "Due for review", detail: late > 0 ? `Since ${formatDate(entry.dueDate)}` : "Today" };
  }
  return { label: "Scheduled", detail: `From ${formatDate(entry.dueDate)}` };
}

// Done screen wording for v4: what was saved and when this problem returns, by its v4 lane.
function v4CompletionCopy(completion, entry) {
  const slow = Boolean(completion.solvedSlowly);
  const hard = String(completion.friction || "").startsWith("hard-");
  const independent = slow || isIndependentHistoryEntry(completion);
  const bruteForce = completion.approachTier === "brute-force" || completion.solutionQuality === "brute-force";
  const title = completion.grade === "red"
    ? "Missed this time."
    : completion.grade === "yellow"
    ? slow ? "Solved alone, but slowly." : "Solved with help."
    : !independent
    ? "Solved with help."
    : bruteForce
    ? "Solved with brute force."
    : "Solved on your own.";
  const summary = slow && !bruteForce
    ? "It counts as solved on your own. Because it was slow, a similar problem will follow."
    : completion.grade === "yellow"
    ? "Saved as solved. A follow-up will help you practice the part that took extra work."
    : completion.grade === "red"
    ? "Your attempt is saved. We’ll use it to plan your next review."
    : !independent || bruteForce
    ? "Saved. It counts as solved, but not yet cleanly."
    : hard && isFeatureEnabled("followUpRules") ? "Clean solve saved. If this technique is hard again, a similar problem will follow." : "Clean solve saved.";
  const when = entry?.dueDate ? formatDate(entry.dueDate) : "";
  // Round the distance between local midnights so a clock change doesn't lose a day.
  const days = entry?.dueDate ? Math.round((parseIsoDate(entry.dueDate) - dateOnly(new Date())) / 86400000) : 0;
  const gap = days >= 56 ? `about ${Math.round(days / 30.44)} months` : days >= 14 ? `about ${Math.round(days / 7)} weeks` : "";
  const timing = gap ? `${when} (${gap} from now)` : when;
  let next;
  if (!entry?.dueDate) next = "Your next rep will be picked from your plan.";
  else if (entry.retired) next = "You solved this one on your own, so there’s room for a new problem.";
  else if (entry.deferredUntil) next = `You marked this problem familiar. It’s eligible again from ${timing}.`;
  else if (entry.coolingDown) next = "This problem is eligible again after the 24-hour break.";
  else if (entry.lane === "goal") next = `Your approach goal for this problem is due ${timing}.`;
  else if (entry.lane === "long") next = `Eligible for a check-in from ${timing}. Your next pick depends on what else is due.`;
  else if (entry.lane === "drill" || entry.lane === "stubborn") {
    next = `Eligible for review from ${timing}. Solve it cleanly a week or more after your last struggle and reviews get further apart.`;
  } else next = `Eligible for review from ${timing}. You may see a related problem first.`;
  return { title, summary, next };
}

function evidenceFilterMatches(evidence, filter) {
  if (filter === "stale") return Boolean(evidence.stale);
  return evidence.key === filter;
}

function sortProblems(a, b, v4Dates) {
  const difficultyRank = { Easy: 1, Medium: 2, Hard: 3 };
  const statusRank = { todo: 1, solving: 2, review: 3, solved: 4 };
  const direction = tableSort.direction === "desc" ? -1 : 1;

  let result = 0;

  if (tableSort.column === "nextReview") {
    const aReviewDate = v4Dates ? v4Dates[a.id]?.dueDate || "" : isSeenUnverified(a) ? "" : getPracticeV2EffectiveReviewDate(a);
    const bReviewDate = v4Dates ? v4Dates[b.id]?.dueDate || "" : isSeenUnverified(b) ? "" : getPracticeV2EffectiveReviewDate(b);
    result = compareReviewDates(aReviewDate, bReviewDate, tableSort.direction);
  } else if (tableSort.column === "updated") {
    result = new Date(a.updatedAt || 0) - new Date(b.updatedAt || 0);
  } else if (tableSort.column === "lastActivity") {
    result = latestLibraryActivityValue(a) - latestLibraryActivityValue(b);
  } else if (tableSort.column === "difficulty") {
    result = difficultyRank[a.difficulty] - difficultyRank[b.difficulty];
  } else if (tableSort.column === "topic") {
    result = (a.topic || "").localeCompare(b.topic || "");
  } else if (tableSort.column === "title") {
    result = a.title.localeCompare(b.title);
  } else if (tableSort.column === "status") {
    result = (statusRank[a.status] || 0) - (statusRank[b.status] || 0);
  } else if (tableSort.column === "stage") {
    result = clampStage(a.stage) - clampStage(b.stage);
  } else if (tableSort.column === "attempts") {
    result = Number(a.completionCount || 0) - Number(b.completionCount || 0);
  } else if (tableSort.column === "studyListOrder") {
    result = getCatalogOrder(a, els.listFilter.value) - getCatalogOrder(b, els.listFilter.value);
  }

  return (tableSort.column === "nextReview" ? result : result * direction) || a.title.localeCompare(b.title);
}

function compareReviewDates(aDate, bDate, direction) {
  const aMissing = !aDate;
  const bMissing = !bDate;
  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;

  const comparison = dateValue(aDate) - dateValue(bDate);
  return direction === "desc" ? -comparison : comparison;
}

function sortSelectValueToTableSort(value) {
  const mappings = {
    recentPractice: { column: "lastActivity", direction: "desc" },
    studyListOrder: { column: "studyListOrder", direction: "asc" },
    title: { column: "title", direction: "asc" },
    due: { column: "nextReview", direction: "asc" },
    dueDesc: { column: "nextReview", direction: "desc" },
    updated: { column: "updated", direction: "desc" },
    difficulty: { column: "difficulty", direction: "desc" },
    topic: { column: "topic", direction: "asc" },
  };
  return mappings[value] || (isFeatureEnabled("practiceV2") ? mappings.recentPractice : mappings.due);
}

function syncSortSelect() {
  const valueBySort = {
    "lastActivity:desc": "recentPractice",
    "studyListOrder:asc": "studyListOrder",
    "title:asc": "title",
    "nextReview:asc": "due",
    "nextReview:desc": "dueDesc",
    "updated:desc": "updated",
    "difficulty:desc": "difficulty",
    "topic:asc": "topic",
  };
  const value = valueBySort[`${tableSort.column}:${tableSort.direction}`] || "";
  if (value) els.sortSelect.value = value;
}

function renderSortHeaders() {
  tableSortHeaders.forEach((header) => {
    const isActive = header.dataset.sortColumn === tableSort.column;
    header.setAttribute("aria-sort", isActive ? (tableSort.direction === "asc" ? "ascending" : "descending") : "none");
  });

  tableSortButtons.forEach((button) => {
    const isActive = button.dataset.tableSort === tableSort.column;
    button.classList.toggle("is-active", isActive);
    button.dataset.direction = isActive ? tableSort.direction : "";
  });
}

function getDailyPicks(options = {}) {
  const review =
    options.preserveReview && isCurrentReviewPickAvailable(dailyPicks.review)
      ? dailyPicks.review
      : getNextReviewPick();
  const coldProblem = getColdPracticeProblem();
  const newProblem = coldProblem || (
    options.preserveNew && isCurrentNewPickAvailable(dailyPicks.newProblem)
      ? dailyPicks.newProblem
      : getNextStudyListProblem(review?.topic, getSelectedStudyListId())
  );
  return { review, newProblem };
}

function getNextReviewPick() {
  const dueReviews = getDueReviews().filter((problem) => !skippedDailyPicks.review.has(problem.id));
  if (!canUseRecoveryLane()) return dueReviews[0] || null;
  return dueReviews.find((problem) => recoveryProblemIds.includes(problem.id)) || dueReviews[0] || null;
}

function getDueReviews() {
  const recentTopics = getRecentTopics(7);
  return problems
    .filter((problem) => hasProperGradeHistory(problem) && problem.nextReview && isReviewDue(problem.nextReview))
    .sort((a, b) => {
      const dateDiff = dateValue(a.nextReview) - dateValue(b.nextReview);
      if (dateDiff !== 0) return dateDiff;
      return topicPenalty(a.topic, recentTopics) - topicPenalty(b.topic, recentTopics);
    });
}

function getSelectedStudyListId() {
  return STUDY_LISTS[els.newSourceSelect.value] ? els.newSourceSelect.value : "blind75";
}

function getSelectedStudyList() {
  return STUDY_LISTS[getSelectedStudyListId()];
}

function getNextStudyListProblem(reviewTopic = "", listId = "blind75") {
  const studyList = STUDY_LISTS[listId] || STUDY_LISTS.blind75;
  const recentTopics = getRecentTopics(7);
  const candidates = studyList.problems.map((planProblem) => {
    const existing = findProblemByPlan(planProblem);
    return existing || planToProblem(planProblem, studyList.membership);
  }).filter((problem) => !isAttempted(problem) && !skippedDailyPicks.new.has(problem.titleSlug));

  if (candidates.length === 0) return null;

  const sorted = candidates.sort((a, b) => {
    const orderA = getStudyListOrder(a, studyList);
    const orderB = getStudyListOrder(b, studyList);
    const balanceA = topicPenalty(a.topic, recentTopics) + (a.topic && a.topic === reviewTopic ? 2 : 0);
    const balanceB = topicPenalty(b.topic, recentTopics) + (b.topic && b.topic === reviewTopic ? 2 : 0);
    return orderA + balanceA * 5 - (orderB + balanceB * 5);
  });

  return sorted[0];
}

function isCurrentReviewPickAvailable(item) {
  if (!item?.id || skippedDailyPicks.review.has(item.id)) return false;
  return problems.some((problem) =>
    problem.id === item.id &&
    hasProperGradeHistory(problem) &&
    problem.nextReview &&
    isReviewDue(problem.nextReview)
  );
}

function isCurrentNewPickAvailable(item) {
  if (isColdPracticePick(item)) return isSeenUnverified(item);
  const key = item ? dailyPickKey("new", item) : "";
  if (!key || skippedDailyPicks.new.has(key)) return false;
  if (!item.listMemberships?.includes(getSelectedStudyList().membership)) return false;
  const existing = findProblemBySlug(item.titleSlug) || findProblemByTitle(item.title);
  return !existing || !isAttempted(existing);
}

function getColdPracticeProblem() {
  if (!coldPracticeProblemId) return null;
  const selectedProblemId = coldPracticeProblemId;
  const problem = problems.find((item) => item.id === selectedProblemId);
  if (!problem || !isSeenUnverified(problem)) {
    coldPracticeProblemId = "";
    if (coldGradeDraft?.problemId === selectedProblemId) coldGradeDraft = null;
    if (activeAttempt?.problemId === selectedProblemId) activeAttempt = null;
    persistColdWorkflowSession();
    return null;
  }
  return problem;
}

function isColdPracticePick(item) {
  return Boolean(item?.id && coldPracticeProblemId && item.id === coldPracticeProblemId);
}

function startColdPractice(id) {
  const problem = problems.find((item) => item.id === id);
  if (!problem || !isSeenUnverified(problem)) return;
  if (coldGradeDraft && coldGradeDraft.problemId !== id) {
    const existing = problems.find((item) => item.id === coldGradeDraft.problemId);
    if (!window.confirm(`Discard the unfinished cold-check record for ${existing?.title || "the current problem"}?`)) return;
  }
  coldPracticeProblemId = id;
  coldGradeDraft = null;
  activeAttempt = null;
  clearPostGradeNote();
  persistColdWorkflowSession();
  skippedDailyPicks.new = new Set();
  navigateToRoute("dashboard");
  renderDailyPicks({ preserveReview: true });
  els.newCard?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function dailyPickKey(type, item) {
  return type === "review" ? item.id || "" : item.titleSlug || slugifyTitle(item.title);
}

function getRecentTopics(days) {
  const cutoff = addDays(dateOnly(new Date()), -days).getTime();
  return getActivitySessions()
    .filter((session) => dateValue(session.date) >= cutoff)
    .map((session) => session.topic)
    .filter(Boolean);
}

function getActivitySessions() {
  return STATE_V5.projectActivitySessions({ problems, sessions }).sort((a, b) => dateValue(b.date) - dateValue(a.date));
}

function getBackfillSessionsForProblem(problem) {
  return (problem?.reviewHistory || [])
    .filter((entry) => entry.backfilled && isProperGrade(entry.grade))
    .map((entry) => ({
      date: normalizeDate(entry.date),
      problemId: problem.id,
      title: problem.title,
      topic: problem.topic,
      grade: entry.grade,
      attemptType: entry.attemptType || inferBackfillAttemptType(problem, entry),
      attemptContext: entry.attemptContext || "backfill",
      taskType: entry.taskType || "",
      stage: entry.newStage ?? problem.stage,
      status: problem.status,
      backfilled: true,
      historyEntryId: entry.id || "",
      durationMinutes: entry.durationMinutes ?? entry.elapsedMinutes ?? null,
      elapsedMinutes: entry.elapsedMinutes ?? entry.durationMinutes ?? null,
      timeTracked: entry.timeTracked !== false,
      timingStatus: entry.timingStatus || "untracked",
      minutesOverTarget: entry.minutesOverTarget ?? null,
      ...(entry.gradingVersion ? { gradingVersion: entry.gradingVersion } : {}),
      assistance: entry.assistance || (entry.grade === "green" ? "none" : "unknown"),
      ...(entry.assistanceTypes ? { assistanceTypes: entry.assistanceTypes } : {}),
      blocker: entry.grade === "green" ? null : entry.blocker || "unknown",
      ...(entry.blockerTypes ? { blockerTypes: entry.blockerTypes } : {}),
      friction: entry.grade === "green" ? entry.friction || "none" : null,
      ...(entry.smallSlip ? { smallSlip: entry.smallSlip } : {}),
      solutionQuality: entry.solutionQuality || "unknown",
      approachTier: entry.approachTier || "",
      ladderTierKey: entry.ladderTierKey || "",
      approachTitle: entry.approachTitle || "",
      timeComplexity: entry.timeComplexity || "",
      spaceComplexity: entry.spaceComplexity || "",
      complexityStatus: entry.complexityStatus || "not-checked",
      complexityKnown: Boolean(entry.complexityKnown),
      note: entry.note || "",
    }))
    .filter((session) => session.date);
}

function refreshBackfillSessionsForProblem(problem) {
  const generated = getBackfillSessionsForProblem(problem);
  const generatedKeys = new Set(generated.map(sessionActivityKey));
  const otherSessions = sessions.filter((session) => {
    if (generatedKeys.has(sessionActivityKey(session))) return false;
    return !(session.backfilled && session.problemId === problem?.id);
  });
  return [...otherSessions, ...generated].sort((a, b) => dateValue(b.date) - dateValue(a.date));
}

function sessionActivityKey(session) {
  return (
    session.historyEntryId ||
    [session.problemId || "", normalizeDate(session.date), session.grade || "", session.backfilled ? "backfilled" : "session"].join("|")
  );
}

function topicPenalty(topic, recentTopics) {
  return recentTopics.filter((recentTopic) => recentTopic === topic).length;
}

async function gradeDailyPick(cardType, grade) {
  const pick = cardType === "review" ? dailyPicks.review : dailyPicks.newProblem;
  if (!pick) return;

  const existing = pick.id ? problems.find((problem) => problem.id === pick.id) : findProblemBySlug(pick.titleSlug);
  const isColdCheck = cardType === "new" && (isColdPracticePick(pick) || isSeenUnverified(existing));
  const attemptContext = isColdCheck ? "cold" : cardType === "review" ? "review" : "new";
  if (!allowAttemptSwitch(attemptContext, existing || pick)) return;
  if (isColdCheck && existing) {
    beginColdGradeDraft(existing, grade);
    return;
  }

  const problemSnapshot = existing ? cloneState(existing) : null;
  if (existing && cardType === "new" && !isColdCheck) {
    existing.listMemberships = mergeMemberships(existing.listMemberships, [getSelectedStudyList().membership]);
  }
  const problem = existing || addProblemFromPlan(pick);
  activeAttempt = null;
  persistColdWorkflowSession();
  await applyGrade(problem.id, grade, {
    createdProblemId: existing ? "" : problem.id,
    problemSnapshot,
    attemptType: attemptContext,
    attemptContext,
  });
}

function beginColdGradeDraft(problem, grade) {
  if (!problem || !isSeenUnverified(problem) || !isProperGrade(grade)) return;
  if (coldGradeDraft?.problemId === problem.id) {
    coldGradeDraft.grade = grade;
    persistColdWorkflowSession();
    showColdGradeDraftPrompt(problem);
    return;
  }
  coldPracticeProblemId = problem.id;
  activeAttempt = { type: "cold", problemId: problem.id, title: problem.title };
  coldGradeDraft = {
    problemId: problem.id,
    grade,
    durationMinutes: "",
    result: grade === "red" ? "incomplete" : "accepted",
    assistance: grade === "green" ? "none" : grade === "yellow" ? "hint" : "solution",
    blocker: "",
    coldScore: grade === "green" ? "4" : grade === "yellow" ? "2" : "0",
    note: "",
    tags: [],
    complexityKnown: Boolean(problem.complexityKnown),
  };
  persistColdWorkflowSession();
  showColdGradeDraftPrompt(problem);
}

function upsertProblemApproachEntry(problem, {
  ladderTierKey = "",
  tier = "",
  title = "",
  timeComplexity = "",
  spaceComplexity = "",
  explanation = "",
  solutionQuality = "",
  now = new Date().toISOString(),
} = {}) {
  const existingList = Array.isArray(problem?.approaches) ? cloneState(problem.approaches) : [];
  const classifiedTier = APPROACH_LADDERS?.APPROACH_TIER_META?.[tier]
    ? tier
    : STATE_V5?.APPROACH_TIERS?.includes(tier)
      ? tier
      : solutionQuality === "brute-force"
        ? "brute-force"
        : solutionQuality === "suboptimal"
          ? "better-than-brute"
          : "interview-optimal";
  const normalizedTier = solutionQuality === "unknown" ? "unverified" : classifiedTier;
  const cleanTitle = String(title || "").trim() || approachTierLabel(normalizedTier);
  const cleanTime = String(timeComplexity || "").trim();
  const cleanSpace = String(spaceComplexity || "").trim();
  const cleanExpl = String(explanation || "").trim();
  const cleanKey = String(ladderTierKey || "").trim();

  if (
    !tier &&
    !title &&
    !cleanTime &&
    !cleanSpace &&
    !cleanExpl &&
    !cleanKey &&
    !["expected", "suboptimal", "brute-force"].includes(solutionQuality)
  ) {
    return existingList;
  }

  const candidate = STATE_V5?.normalizeProblemApproach
    ? STATE_V5.normalizeProblemApproach({
        ladderTierKey: cleanKey,
        tier: normalizedTier,
        title: cleanTitle,
        timeComplexity: cleanTime,
        spaceComplexity: cleanSpace,
        explanation: cleanExpl,
        achieved: true,
        achievedAt: now,
        createdAt: now,
        updatedAt: now,
      }, problem?.id || "")
    : {
        id: `app-${Date.now()}`,
        problemId: problem?.id || "",
        ladderTierKey: cleanKey,
        tier: normalizedTier,
        title: cleanTitle,
        timeComplexity: cleanTime,
        spaceComplexity: cleanSpace,
        isExpected: normalizedTier === "interview-optimal" || normalizedTier === "stretch",
        explanation: cleanExpl,
        achieved: true,
        achievedAt: now,
        attemptCount: 1,
        createdAt: now,
        updatedAt: now,
      };
  if (!candidate) return existingList;

  const matchIdx = existingList.findIndex((item) => (
    (cleanKey && item.ladderTierKey && item.ladderTierKey === cleanKey) ||
    (item.tier === candidate.tier && String(item.title || "").trim().toLowerCase() === candidate.title.trim().toLowerCase())
  ));

  if (matchIdx >= 0) {
    const prev = existingList[matchIdx];
    existingList[matchIdx] = {
      ...prev,
      ladderTierKey: cleanKey || prev.ladderTierKey || "",
      tier: candidate.tier,
      title: cleanTitle || prev.title,
      timeComplexity: cleanTime || prev.timeComplexity || "",
      spaceComplexity: cleanSpace || prev.spaceComplexity || "",
      explanation: cleanExpl || prev.explanation || "",
      achieved: true,
      achievedAt: now,
      attemptCount: Number(prev.attemptCount || 1) + 1,
      updatedAt: now,
    };
    return existingList;
  }
  return [...existingList, candidate];
}

function createOrActivatePracticeGoal({
  problemId,
  goalType = "optimize",
  targetTier = "interview-optimal",
  targetComplexity = "",
  techniqueHint = "",
  sourceAttemptId = "",
  sourceApproachId = "",
  dueInDays = 7,
  now = new Date().toISOString(),
} = {}) {
  if (!problemId) return { goal: null, created: false };
  const today = toIsoDate(new Date());
  const dueDate = toIsoDate(addDays(parseIsoDate(today), dueInDays));
  const list = Array.isArray(practiceGoals) ? cloneState(practiceGoals) : [];
  const activeIdx = list.findIndex((g) => g.problemId === problemId && g.status === "active" && g.goalType === goalType);
  if (activeIdx >= 0) {
    const updated = STATE_V5?.normalizePracticeGoal
      ? STATE_V5.normalizePracticeGoal({
          ...list[activeIdx],
          targetTier,
          targetComplexity: targetComplexity || list[activeIdx].targetComplexity,
          techniqueHint: techniqueHint || list[activeIdx].techniqueHint,
          sourceAttemptId: sourceAttemptId || list[activeIdx].sourceAttemptId,
          sourceApproachId: sourceApproachId || list[activeIdx].sourceApproachId,
          dueDate,
          updatedAt: now,
        })
      : { ...list[activeIdx], targetTier, targetComplexity, techniqueHint, dueDate, updatedAt: now };
    list[activeIdx] = updated;
    practiceGoals = list;
    return { goal: updated, created: true };
  }
  const newGoal = STATE_V5?.normalizePracticeGoal
    ? STATE_V5.normalizePracticeGoal({
        id: `goal-${crypto.randomUUID()}`,
        problemId,
        goalType,
        targetTier,
        targetComplexity,
        techniqueHint,
        sourceAttemptId,
        sourceApproachId,
        dueDate,
        status: "active",
        attemptCount: 0,
        lastAttemptedAt: "",
        resolvedAt: "",
        createdAt: now,
        updatedAt: now,
      })
    : {
        id: `goal-${crypto.randomUUID()}`,
        problemId,
        goalType,
        targetTier,
        targetComplexity,
        techniqueHint,
        sourceAttemptId,
        sourceApproachId,
        dueDate,
        status: "active",
        attemptCount: 0,
        lastAttemptedAt: "",
        resolvedAt: "",
        createdAt: now,
        updatedAt: now,
      };
  practiceGoals = [newGoal, ...list];
  return { goal: newGoal, created: true };
}

async function applyGrade(id, grade, undoContext = {}) {
  if (blockTrackerMutationWhileSaving()) {
    return { ok: false, saveResult: { ok: false, busy: true, conflict: false }, receipt: null };
  }
  const today = toIsoDate(new Date());
  const now = new Date().toISOString();
  const previousUndo = lastGradeUndo;
  const wasInRecoveryBefore = recoveryProblemIds.includes(id);
  const milestoneBefore = MILESTONE_CELEBRATIONS?.buildSnapshot(problems, BUILT_IN_CATALOG) || null;
  const goalsSnapshot = cloneState(practiceGoals);
  const meta = undoContext.attemptMetadata || {};
  const goalContext = undoContext.goalContext || null;
  const approachTier = meta.approachTier || "";
  const solutionQuality = meta.solutionQuality || "";

  const solvedAlone = grade === "green" || STATE_V5.isSoloYellow({ ...meta, grade });
  let resolvedGoalOutcome = "";
  if (goalContext?.id) {
    if (meta.goalOutcome === "skipped") resolvedGoalOutcome = "skipped";
    else if (meta.goalOutcome === "achieved" && solvedAlone && ["expected", "suboptimal"].includes(solutionQuality)) {
      resolvedGoalOutcome = "achieved";
    } else {
      resolvedGoalOutcome = "in-progress";
    }
  }

  let gradeTransition = null;
  let preserveBaselineForGoal = false;
  let savedApproachesAfter = null;

  problems = problems.map((problem) => {
    if (problem.id !== id) return problem;

    const previousCount = Number(problem.completionCount || 0);
    const coldStart = isSeenUnverified(problem);
    const prevProper = [...(problem.reviewHistory || [])].reverse().find((item) => isProperGrade(item?.grade));
    const prevDate = normalizeDate(prevProper?.date || prevProper?.occurredAt || "");
    const consecutiveRedRepair = Boolean(
      grade === "red" &&
      prevProper?.grade === "red" &&
      prevDate &&
      (parseIsoDate(today) - parseIsoDate(prevDate)) <= 3 * 86400000
    );
    const transition = getGradeTransition({
      grade,
      currentStage: problem.stage,
      currentGreenStreak: problem.greenStreak,
      scheduledReview: problem.nextReview,
      attemptDate: today,
      coldStart,
      solutionQuality,
      approachTier,
      consecutiveRedRepair,
      solvedAlone: STATE_V5.isSoloYellow({ ...meta, grade }),
    });
    const keepBaseline = Boolean(
      goalContext &&
      isAttempted(problem) &&
      !solvedAlone &&
      (["alternative", "stretch"].includes(goalContext.goalType) || resolvedGoalOutcome === "in-progress")
    );
    preserveBaselineForGoal = keepBaseline;

    const updatedApproaches = grade !== "red"
      ? upsertProblemApproachEntry(problem, {
          ladderTierKey: meta.ladderTierKey,
          tier: approachTier,
          title: meta.approachTitle,
          timeComplexity: meta.timeComplexity,
          spaceComplexity: meta.spaceComplexity,
          solutionQuality,
          now,
        })
      : (Array.isArray(problem.approaches) ? problem.approaches : []);
    savedApproachesAfter = updatedApproaches;

    const nextStageValue = keepBaseline ? clampStage(problem.stage) : transition.newStage;
    const nextIntervalValue = keepBaseline ? Number(problem.currentIntervalDays || STAGES[nextStageValue].intervalDays) : transition.intervalDays;
    const nextReviewValue = keepBaseline ? (problem.nextReview || "") : transition.nextReview;
    const nextGreenStreak = keepBaseline ? Number(problem.greenStreak || 0) : transition.greenStreak;
    const nextLastGrade = keepBaseline ? (problem.lastGrade || grade) : grade;

    const reviewEntry = {
      date: today,
      occurredAt: now,
      createdAt: now,
      grade,
      id: crypto.randomUUID(),
      scheduledReview: problem.nextReview || "",
      previousStage: transition.previousStage,
      newStage: nextStageValue,
      wasOverdue: transition.daysOverdue > 0,
      daysOverdue: transition.daysOverdue,
      heldForEarly: transition.heldForEarly,
      heldForOverdue: transition.heldForOverdue,
      baselinePreserved: keepBaseline,
      intervalDays: nextIntervalValue,
      nextReview: nextReviewValue,
      attemptContext: undoContext.attemptContext || (coldStart ? "cold" : undoContext.attemptType || ""),
      benchmarkPending:
        coldStart &&
        !undoContext.attemptMetadata &&
        undoContext.attemptContext !== "practice-v2",
      ...(undoContext.note != null ? { note: undoContext.note } : {}),
      ...(Array.isArray(undoContext.tags) ? { tags: undoContext.tags } : {}),
      ...(undoContext.attemptMetadata || {}),
      ...(resolvedGoalOutcome ? { goalOutcome: resolvedGoalOutcome } : {}),
    };
    gradeTransition = keepBaseline
      ? { ...transition, newStage: nextStageValue, intervalDays: nextIntervalValue, nextReview: nextReviewValue }
      : transition;

    const latestApp = updatedApproaches.at(-1);
    const updatedSolution = latestApp && (!problem.solution?.approach || meta.approachTitle)
      ? {
          ...problem.solution,
          approach: latestApp.title || problem.solution?.approach || "",
          timeComplexity: latestApp.timeComplexity || problem.solution?.timeComplexity || "",
          spaceComplexity: latestApp.spaceComplexity || problem.solution?.spaceComplexity || "",
        }
      : problem.solution;

    const nextProblem = normalizeProblem({
      ...problem,
      status: keepBaseline && problem.status ? problem.status : "review",
      completionCount: previousCount + 1,
      stage: nextStageValue,
      currentIntervalDays: nextIntervalValue,
      greenStreak: nextGreenStreak,
      lastGrade: nextLastGrade,
      lastReviewedAt: today,
      firstAttemptAt: problem.firstAttemptAt || today,
      nextReview: nextReviewValue,
      approaches: updatedApproaches,
      solution: updatedSolution,
      reviewHistory: [...(problem.reviewHistory || []), reviewEntry],
      solvedAt: grade === "green" ? problem.solvedAt || now : problem.solvedAt || "",
      complexityKnown: undoContext.complexityKnown == null ? problem.complexityKnown : undoContext.complexityKnown,
      updatedAt: now,
    });

    return keepBaseline && problem.status === "solved"
      ? { ...nextProblem, status: "solved", masteredAt: problem.masteredAt || today }
      : applyMasteryStatus(nextProblem);
  });

  let goalCreated = false;
  let goalRecord = null;
  if (goalContext?.id) {
    practiceGoals = (practiceGoals || []).map((g) => {
      if (g.id !== goalContext.id) return g;
      if (resolvedGoalOutcome === "achieved") {
        goalRecord = { ...g, status: "achieved", resolvedAt: now, lastAttemptedAt: now, attemptCount: Number(g.attemptCount || 0) + 1, updatedAt: now };
        return goalRecord;
      }
      if (resolvedGoalOutcome === "skipped") {
        goalRecord = { ...g, status: "dismissed", resolvedAt: now, lastAttemptedAt: now, attemptCount: Number(g.attemptCount || 0) + 1, updatedAt: now };
        return goalRecord;
      }
      const bumpedDue = toIsoDate(addDays(parseIsoDate(today), 7));
      goalRecord = { ...g, status: "active", dueDate: bumpedDue, lastAttemptedAt: now, attemptCount: Number(g.attemptCount || 0) + 1, updatedAt: now };
      return goalRecord;
    });
  } else if (grade !== "red" && meta.saveGoalForRecall && undoContext.goalSuggestion) {
    const suggestion = undoContext.goalSuggestion;
    const sourceApproach = savedApproachesAfter?.find((item) => item.ladderTierKey === meta.ladderTierKey);
    const result = createOrActivatePracticeGoal({
      problemId: id,
      goalType: suggestion.goalType,
      targetTier: suggestion.targetTier,
      targetComplexity: suggestion.targetComplexity || "",
      techniqueHint: suggestion.techniqueHint || suggestion.label || "",
      sourceAttemptId: meta.attemptId || "",
      sourceApproachId: sourceApproach?.id || "",
      dueInDays: 7,
      now,
    });
    goalCreated = Boolean(result.goal);
    goalRecord = result.goal;
  }

  const gradedProblem = problems.find((problem) => problem.id === id);
  if (gradedProblem) {
    const latestHistoryEntry = gradedProblem.reviewHistory?.[gradedProblem.reviewHistory.length - 1];
    lastGradeUndo = {
      problemId: id,
      title: gradedProblem.title,
      createdProblemId: undoContext.createdProblemId || "",
      problemSnapshot: undoContext.problemSnapshot || null,
      goalChange: goalRecord ? {
        id: goalRecord.id,
        previous: goalsSnapshot.find((goal) => goal.id === goalRecord.id) || null,
        updatedAtAfter: goalRecord.updatedAt,
      } : null,
      historyEntryId: latestHistoryEntry?.id || "",
      problemUpdatedAtAfter: gradedProblem.updatedAt,
      wasInRecoveryBefore,
      restoreColdPractice: undoContext.attemptType === "cold",
    };
    maybeGraduateRecoveryProblem(gradedProblem);
    sessions = [
      {
        date: today,
        occurredAt: now,
        problemId: id,
        title: gradedProblem.title,
        topic: gradedProblem.topic,
        grade,
        attemptType: undoContext.attemptType || "",
        attemptContext: latestHistoryEntry?.attemptContext || undoContext.attemptContext || "",
        stage: gradedProblem.stage,
        status: gradedProblem.status,
        historyEntryId: latestHistoryEntry?.id || "",
        ...(resolvedGoalOutcome ? { goalOutcome: resolvedGoalOutcome } : {}),
        ...(undoContext.attemptMetadata || {}),
      },
      ...sessions,
    ];
  }

  if (coldPracticeProblemId === id) coldPracticeProblemId = "";
  if (activeAttempt?.problemId === id) activeAttempt = null;
  persistColdWorkflowSession();

  const receipt = cloneState(lastGradeUndo);
  const saveResult = await persist();
  if (!saveResult.ok) {
    restoreGradeMutation(receipt);
    lastGradeUndo = previousUndo;
    writeBrowserFallbackState();
    persistColdWorkflowSession();
    render();
    return { ok: false, saveResult, receipt };
  }

  render();
  if (!undoContext.suppressPostGradePrompt && els.gradeResult && gradeTransition) {
    els.gradeResult.textContent = buildGradeResultSummary(gradeTransition);
  } else if (undoContext.suppressPostGradePrompt && els.gradeResult) {
    els.gradeResult.textContent = "";
  }
  celebrateRep(undoContext.attemptType || "");
  const milestoneAfter = MILESTONE_CELEBRATIONS?.buildSnapshot(problems, BUILT_IN_CATALOG) || null;
  showMilestoneCelebration(MILESTONE_CELEBRATIONS?.findAchievements(milestoneBefore, milestoneAfter));
  if (!undoContext.suppressPostGradePrompt) showPostGradeNotePrompt(gradedProblem);
  return { ok: true, saveResult, receipt, goalCreated, goalRecord, resolvedGoalOutcome, preserveBaselineForGoal };
}

function celebrateRep(attemptType) {
  if (!els.todayPanel) return;
  els.todayPanel.classList.remove("is-rep-complete");
  window.requestAnimationFrame(() => {
    els.todayPanel.classList.add("is-rep-complete");
  });
  window.setTimeout(() => {
    els.todayPanel.classList.remove("is-rep-complete");
  }, 1600);
}

function showMilestoneCelebration(celebration) {
  if (!celebration || !els.milestoneCelebration) return;
  window.clearTimeout(milestoneDismissTimer);
  const panel = els.milestoneCelebration;
  panel.hidden = false;
  panel.dataset.tier = String(celebration.tier);
  panel.classList.remove("is-visible");
  if (els.milestoneEmblem) els.milestoneEmblem.textContent = celebration.icon;
  if (els.milestoneTitle) els.milestoneTitle.textContent = celebration.title;
  if (els.milestoneSummary) els.milestoneSummary.textContent = celebration.summary;
  if (els.milestoneTotal) els.milestoneTotal.textContent = celebration.gradedTitles;
  if (els.milestoneAchievements) {
    els.milestoneAchievements.innerHTML = celebration.items
      .map((item) => `<span>${escapeHtml(item.label)}</span>`)
      .join("");
  }
  const confetti = panel.querySelector(".milestone-confetti");
  if (confetti) {
    const particleCount = 8 + celebration.tier * 4;
    confetti.innerHTML = Array.from({ length: particleCount }, (_, index) => {
      const x = (index * 37) % 100;
      const drift = ((x - 50) * 0.45).toFixed(1);
      return `<i style="--i:${index};--x:${x};--drift:${drift}px;--delay:${(index % 7) * 45}ms;--d:${700 + (index % 5) * 140}ms"></i>`;
    }).join("");
  }
  window.requestAnimationFrame(() => panel.classList.add("is-visible"));
  milestoneDismissTimer = window.setTimeout(hideMilestoneCelebration, 6500 + celebration.tier * 700);
}

function hideMilestoneCelebration() {
  window.clearTimeout(milestoneDismissTimer);
  milestoneDismissTimer = 0;
  if (!els.milestoneCelebration) return;
  els.milestoneCelebration.classList.remove("is-visible");
  window.setTimeout(() => {
    if (!els.milestoneCelebration.classList.contains("is-visible")) els.milestoneCelebration.hidden = true;
  }, 260);
}

function restoreGradeMutation(receipt) {
  if (!receipt?.problemId || !receipt.historyEntryId) {
    return { ok: false, reason: "This older undo record cannot be applied safely." };
  }

  const currentProblem = problems.find((problem) => problem.id === receipt.problemId);
  const matchingHistory = currentProblem?.reviewHistory?.find((entry) => entry.id === receipt.historyEntryId);
  if (!currentProblem || !matchingHistory) {
    return { ok: false, reason: "That attempt is no longer the current saved record." };
  }
  if (receipt.problemUpdatedAtAfter && currentProblem.updatedAt !== receipt.problemUpdatedAtAfter) {
    return { ok: false, reason: "This problem changed after that attempt, so undo was stopped to protect newer work." };
  }

  let goalChange = receipt.goalChange;
  if (!Object.hasOwn(receipt, "goalChange") && Array.isArray(receipt.practiceGoalsSnapshot)) {
    const legacyGoal = practiceGoals.find((goal) => goal.problemId === receipt.problemId &&
      (goal.id === matchingHistory.goalId || (matchingHistory.attemptId && goal.sourceAttemptId === matchingHistory.attemptId)));
    if (legacyGoal) goalChange = {
      id: legacyGoal.id,
      previous: receipt.practiceGoalsSnapshot.find((goal) => goal.id === legacyGoal.id) || null,
      updatedAtAfter: receipt.problemUpdatedAtAfter,
    };
  }
  if (goalChange && practiceGoals.find((goal) => goal.id === goalChange.id)?.updatedAt !== goalChange.updatedAtAfter) {
    return { ok: false, reason: "The follow-up goal changed after this rep. Your newer work was kept." };
  }
  if (receipt.createdProblemId && practiceGoals.some((goal) => goal.problemId === receipt.problemId && goal.id !== goalChange?.id)) {
    return { ok: false, reason: "A newer goal uses this problem. Your newer work was kept." };
  }

  if (receipt.createdProblemId) {
    problems = problems.filter((problem) => problem.id !== receipt.createdProblemId);
    recoveryProblemIds = recoveryProblemIds.filter((problemId) => problemId !== receipt.createdProblemId);
  } else if (receipt.problemSnapshot) {
    problems = problems.map((problem) => (
      problem.id === receipt.problemId ? normalizeProblem(receipt.problemSnapshot) : problem
    ));
  } else {
    return { ok: false, reason: "The earlier problem state is unavailable, so undo was stopped." };
  }

  sessions = sessions.filter((session) => session.historyEntryId !== receipt.historyEntryId);
  if (goalChange) practiceGoals = goalChange.previous
    ? practiceGoals.map((goal) => goal.id === goalChange.id ? cloneState(goalChange.previous) : goal)
    : practiceGoals.filter((goal) => goal.id !== goalChange.id);
  if (receipt.wasInRecoveryBefore && !recoveryProblemIds.includes(receipt.problemId)) {
    recoveryProblemIds = [...recoveryProblemIds, receipt.problemId];
  }
  if (receipt.restoreColdPractice && receipt.problemSnapshot) {
    coldPracticeProblemId = receipt.problemId;
    activeAttempt = { type: "cold", problemId: receipt.problemId, title: receipt.problemSnapshot.title };
  }
  return { ok: true, reason: "" };
}

async function undoLastGrade({ receipt = lastGradeUndo, suppressMessage = false } = {}) {
  if (!receipt || undoInFlight) return { ok: false, reason: "Nothing is available to undo." };
  if (blockTrackerMutationWhileSaving()) {
    return { ok: false, reason: "Finish saving the previous change before undoing this attempt." };
  }
  undoInFlight = true;
  const stateBeforeUndo = {
    problems: cloneState(problems),
    practiceGoals: cloneState(practiceGoals),
    sessions: cloneState(sessions),
    recoveryProblemIds: cloneState(recoveryProblemIds),
    coldPracticeProblemId,
    activeAttempt: cloneState(activeAttempt),
  };
  const restored = restoreGradeMutation(receipt);
  if (!restored.ok) {
    undoInFlight = false;
    if (!suppressMessage && els.gradeResult) els.gradeResult.textContent = restored.reason;
    return restored;
  }

  const saveResult = await persist();
  if (!saveResult.ok) {
    problems = stateBeforeUndo.problems;
    practiceGoals = stateBeforeUndo.practiceGoals;
    sessions = stateBeforeUndo.sessions;
    recoveryProblemIds = stateBeforeUndo.recoveryProblemIds;
    coldPracticeProblemId = stateBeforeUndo.coldPracticeProblemId;
    activeAttempt = stateBeforeUndo.activeAttempt;
    writeBrowserFallbackState();
    persistColdWorkflowSession();
    render();
    undoInFlight = false;
    return { ok: false, reason: saveFailureText(saveResult, "Undo could not be saved, so the attempt was left unchanged.") };
  }

  if (lastGradeUndo?.historyEntryId === receipt.historyEntryId) lastGradeUndo = null;
  hideMilestoneCelebration();
  clearPostGradeNote();
  persistColdWorkflowSession();
  render();
  if (!suppressMessage && els.gradeResult) els.gradeResult.textContent = `Undid last grade for ${receipt.title}.`;
  undoInFlight = false;
  return { ok: true, reason: "" };
}

function showPostGradeNotePrompt(problem, preferredEntry = null) {
  if (!problem) return;
  const shouldShowComplexity = problem.lastGrade === "green" || problem.lastGrade === "yellow";
  const latestEntry = preferredEntry || [...(problem.reviewHistory || [])].reverse().find((entry) => isProperGrade(entry.grade));
  pendingNoteProblemId = problem.id;
  pendingNoteHistoryEntryId = latestEntry?.id || "";
  pendingAttemptContext = latestEntry?.attemptContext || "";
  const feedback = postGradeFeedbackFor(problem.lastGrade);
  els.postGradeBadge.textContent = feedback.badge;
  els.postGradeFeedback.textContent = feedback.copy;
  const isCold = latestEntry?.attemptContext === "cold";
  setPostGradeOptionalFieldsVisibility(true);
  els.postGradeDraftGradeInput.disabled = true;
  els.undoGradeBtn.textContent = "Undo grade";
  els.savePostGradeNoteBtn.hidden = false;
  els.postGradeTitle.textContent = isCold ? `Complete the cold check for ${problem.title}` : `Leave one note for ${problem.title}?`;
  if (els.postGradeHelper) {
    els.postGradeHelper.textContent = isCold
      ? "Record the benchmark first. Notes and learning signals below are optional."
      : "Optional, but useful: pattern, mistake, edge case, or complexity reminder.";
  }
  els.postGradeNotesInput.value = latestEntry?.note || "";
  setSelectedPostGradeTags(latestEntry?.tags || []);
  els.postGradeComplexityInput.checked = Boolean(problem.complexityKnown);
  els.postGradeComplexityField.hidden = !shouldShowComplexity;
  configurePostGradeBenchmark(latestEntry, problem.lastGrade);
  els.postGradeNote.hidden = false;
  if (isCold) {
    window.requestAnimationFrame(() => {
      els.postGradeNote.scrollIntoView({ behavior: "smooth", block: "start" });
      els.postGradeDurationInput.focus({ preventScroll: true });
    });
  }
}

function showColdGradeDraftPrompt(problem) {
  if (!problem || !coldGradeDraft || coldGradeDraft.problemId !== problem.id) return;
  pendingNoteProblemId = problem.id;
  pendingNoteHistoryEntryId = "";
  pendingAttemptContext = "cold";
  setPostGradeOptionalFieldsVisibility(true);
  els.postGradeBadge.textContent = "Provisional grade";
  els.postGradeFeedback.textContent = "Finish the record to set this baseline.";
  els.postGradeTitle.textContent = `Finish the cold check for ${problem.title}`;
  els.postGradeHelper.textContent = "Confirm the grade and stopwatch evidence. Nothing has been scheduled yet.";
  els.postGradeDraftGradeInput.disabled = false;
  els.postGradeDraftGradeInput.value = coldGradeDraft.grade;
  els.postGradeDurationInput.value = coldGradeDraft.durationMinutes;
  els.postGradeResultInput.value = coldGradeDraft.result;
  els.postGradeAssistanceInput.value = coldGradeDraft.assistance;
  els.postGradeBlockerInput.value = coldGradeDraft.blocker;
  els.postGradeColdScoreInput.value = String(coldGradeDraft.coldScore);
  els.postGradeNotesInput.value = coldGradeDraft.note;
  setSelectedPostGradeTags(coldGradeDraft.tags);
  els.postGradeComplexityInput.checked = coldGradeDraft.complexityKnown;
  els.postGradeComplexityField.hidden = coldGradeDraft.grade === "red";
  els.postGradeBenchmarkFields.hidden = false;
  els.postGradeBenchmarkError.textContent = "";
  els.skipPostGradeNoteBtn.hidden = true;
  els.undoGradeBtn.textContent = "Back to attempt";
  els.savePostGradeNoteBtn.hidden = false;
  els.savePostGradeNoteBtn.textContent = "Finish cold check";
  els.postGradeNote.hidden = false;
  window.requestAnimationFrame(() => {
    els.postGradeNote.scrollIntoView({ behavior: "smooth", block: "start" });
    els.postGradeDurationInput.focus({ preventScroll: true });
  });
}

function resumeColdGradeDraft() {
  const problem = problems.find((item) => item.id === coldGradeDraft?.problemId && isSeenUnverified(item));
  if (!problem) {
    coldGradeDraft = null;
    persistColdWorkflowSession();
    return;
  }
  coldPracticeProblemId = problem.id;
  activeAttempt = { type: "cold", problemId: problem.id, title: problem.title };
  persistColdWorkflowSession();
  showColdGradeDraftPrompt(problem);
}

function resumePendingColdBenchmark() {
  if (pendingNoteProblemId || getCurrentRoute() !== "dashboard") return;

  const pending = problems
    .flatMap((problem) =>
      (problem.reviewHistory || [])
        .filter((entry) => entry.attemptContext === "cold" && entry.benchmarkPending)
        .map((entry) => ({ problem, entry })),
    )
    .sort((a, b) => compareHistoryEntriesNewestFirst(a.entry, b.entry))[0];

  if (pending) showPostGradeNotePrompt(pending.problem, pending.entry);
}

function configurePostGradeBenchmark(entry, grade) {
  const isCold = entry?.attemptContext === "cold";
  if (!els.postGradeBenchmarkFields) return;
  els.postGradeBenchmarkFields.hidden = !isCold;
  els.skipPostGradeNoteBtn.hidden = isCold;
  els.savePostGradeNoteBtn.textContent = isCold ? "Save benchmark" : "Save note";
  if (!isCold) return;

  els.postGradeDraftGradeInput.value = grade;
  els.postGradeDraftGradeInput.disabled = true;
  els.postGradeDurationInput.value = entry?.durationMinutes || "";
  els.postGradeResultInput.value = entry?.result || (grade === "red" ? "incomplete" : "accepted");
  els.postGradeAssistanceInput.value = entry?.assistance || (grade === "green" ? "none" : grade === "yellow" ? "hint" : "solution");
  els.postGradeBlockerInput.value = entry?.blocker || "";
  els.postGradeColdScoreInput.value = entry?.coldScore ?? (grade === "green" ? "4" : grade === "yellow" ? "2" : "0");
  els.postGradeBenchmarkError.textContent = "";
}

function postGradeFeedbackFor(grade) {
  const feedback = {
    red: {
      badge: "Minimum day complete",
      copy: "Good signal. We will bring it back sooner.",
    },
    yellow: {
      badge: "Minimum day complete",
      copy: "Useful rep. The path is getting clearer.",
    },
    green: {
      badge: "Minimum day complete",
      copy: "Clean recall logged. Momentum protected.",
    },
  };
  return feedback[grade] || { badge: "Minimum day complete", copy: "Momentum protected." };
}

function buildGradeResultSummary(transition) {
  if (transition.coldStart) return `Cold baseline set. Next review ${formatDate(transition.nextReview)}.`;
  const held = transition.heldForEarly || transition.heldForOverdue;
  const lead = held ? "Stage held." : "Next review";
  return held ? `${lead} Next review ${formatDate(transition.nextReview)}.` : `${lead} ${formatDate(transition.nextReview)}.`;
}

function clearPostGradeNote() {
  pendingNoteProblemId = "";
  pendingNoteHistoryEntryId = "";
  pendingAttemptContext = "";
  els.postGradeNotesInput.value = "";
  if (els.postGradeHelper) {
    els.postGradeHelper.textContent = "Optional, but useful: pattern, mistake, edge case, or complexity reminder.";
  }
  setSelectedPostGradeTags([]);
  els.postGradeComplexityInput.checked = false;
  els.postGradeComplexityField.hidden = true;
  if (els.postGradeBenchmarkFields) els.postGradeBenchmarkFields.hidden = true;
  if (els.postGradeBenchmarkError) els.postGradeBenchmarkError.textContent = "";
  els.skipPostGradeNoteBtn.hidden = false;
  els.undoGradeBtn.textContent = "Undo grade";
  els.savePostGradeNoteBtn.hidden = false;
  els.savePostGradeNoteBtn.textContent = "Save note";
  setPostGradeOptionalFieldsVisibility(true);
  els.postGradeNote.hidden = true;
}

function setPostGradeOptionalFieldsVisibility(isVisible) {
  if (els.postGradeTags) els.postGradeTags.hidden = !isVisible;
  if (els.postGradeNotesInput) els.postGradeNotesInput.hidden = !isVisible;
}

function handlePostGradeUndo() {
  if (coldGradeDraft) {
    cancelColdGradeDraft({ keepSelection: true });
    return;
  }
  undoLastGrade();
}

function cancelColdGradeDraft({ keepSelection = true, renderAfter = true } = {}) {
  const problemId = coldGradeDraft?.problemId || coldPracticeProblemId;
  coldGradeDraft = null;
  coldPracticeProblemId = keepSelection ? problemId : "";
  activeAttempt = keepSelection && problemId ? { type: "cold", problemId } : null;
  clearPostGradeNote();
  persistColdWorkflowSession();
  if (renderAfter) {
    renderDailyPicks({ preserveReview: true });
    if (els.gradeResult) els.gradeResult.textContent = keepSelection
      ? "Cold-check grade discarded. The attempt is still open."
      : "Cold check canceled.";
  }
}

function handleColdDraftInput(event) {
  if (!coldGradeDraft) return;
  if (event?.target === els.postGradeDraftGradeInput) {
    const grade = els.postGradeDraftGradeInput.value;
    els.postGradeResultInput.value = grade === "red" ? "incomplete" : "accepted";
    els.postGradeAssistanceInput.value = grade === "green" ? "none" : grade === "yellow" ? "hint" : "solution";
    els.postGradeColdScoreInput.value = grade === "green" ? "4" : grade === "yellow" ? "2" : "0";
    els.postGradeComplexityField.hidden = grade === "red";
  }
  captureColdDraftForm();
}

function captureColdDraftForm() {
  if (!coldGradeDraft) return;
  coldGradeDraft = {
    ...coldGradeDraft,
    grade: els.postGradeDraftGradeInput.value,
    durationMinutes: els.postGradeDurationInput.value,
    result: els.postGradeResultInput.value,
    assistance: els.postGradeAssistanceInput.value,
    blocker: els.postGradeBlockerInput.value,
    coldScore: els.postGradeColdScoreInput.value,
    note: els.postGradeNotesInput.value,
    tags: getSelectedPostGradeTags(),
    complexityKnown: els.postGradeComplexityInput.checked,
  };
  persistColdWorkflowSession();
}

async function savePostGradeNote() {
  if (postGradeMutationInFlight || blockTrackerMutationWhileSaving()) return;
  if (coldGradeDraft) {
    finishColdGradeDraft();
    return;
  }
  const note = els.postGradeNotesInput.value.trim();
  const tags = getSelectedPostGradeTags();
  if (!pendingNoteProblemId) return;

  const attemptMetadata = getPostGradeAttemptMetadata();
  if (pendingAttemptContext === "cold" && !attemptMetadata) return;

  const stateBeforeMutation = captureTrackerMutationState();
  setPostGradeMutationBusy(true);
  const now = new Date().toISOString();
  const shouldUpdateComplexity = !els.postGradeComplexityField.hidden;
  problems = problems.map((problem) =>
    problem.id === pendingNoteProblemId
      ? normalizeProblem({
          ...problem,
          reviewHistory: updateHistoryEntryWithLearningSignals(problem.reviewHistory || [], {
            historyEntryId: pendingNoteHistoryEntryId,
            note,
            tags,
            attemptMetadata,
          }),
          complexityKnown: shouldUpdateComplexity ? els.postGradeComplexityInput.checked : problem.complexityKnown,
          updatedAt: now,
        })
      : problem,
  );
  if (attemptMetadata) {
    sessions = sessions.map((session) =>
      session.historyEntryId === pendingNoteHistoryEntryId
        ? { ...session, ...attemptMetadata }
        : session,
    );
  }

  const saveResult = await persist();
  setPostGradeMutationBusy(false);
  if (!saveResult.ok) {
    restoreTrackerMutationState(stateBeforeMutation);
    if (els.gradeResult) {
      els.gradeResult.textContent = saveResult.conflict
        ? "Your note was not saved because another tab changed the tracker. Reload and try again."
        : saveFailureText(saveResult, "Your note could not be saved. It is still here so you can try again.");
    }
    return;
  }
  clearPostGradeNote();
  render();
  const savedSignals = tags.length > 0 || Boolean(attemptMetadata);
  if (els.gradeResult) {
    els.gradeResult.textContent = note || savedSignals ? "Future-you signal saved." : "Future-you signal cleared.";
  }
}

async function finishColdGradeDraft() {
  if (!coldGradeDraft) return;
  captureColdDraftForm();
  const problem = problems.find((item) => item.id === coldGradeDraft.problemId && isSeenUnverified(item));
  if (!problem) {
    els.postGradeBenchmarkError.textContent = "This problem changed in another workflow. Reload before finishing the cold check.";
    return;
  }

  const attemptMetadata = getPostGradeAttemptMetadata();
  if (!attemptMetadata) return;
  const draft = cloneState(coldGradeDraft);
  const problemSnapshot = cloneState(problem);
  coldGradeDraft = null;
  activeAttempt = null;
  clearPostGradeNote();
  persistColdWorkflowSession();
  const gradeResult = await applyGrade(problem.id, draft.grade, {
    problemSnapshot,
    attemptType: "cold",
    attemptContext: "cold",
    attemptMetadata,
    note: draft.note.trim(),
    tags: draft.tags,
    complexityKnown: draft.grade === "red" ? problem.complexityKnown : draft.complexityKnown,
    suppressPostGradePrompt: true,
  });
  if (!gradeResult.ok) {
    coldGradeDraft = draft;
    coldPracticeProblemId = problem.id;
    activeAttempt = { type: "cold", problemId: problem.id, title: problem.title };
    persistColdWorkflowSession();
    showColdGradeDraftPrompt(problem);
    els.postGradeBenchmarkError.textContent = gradeResult.saveResult?.conflict
      ? "Another tab or device saved newer tracker data. Reload before finishing this cold check."
      : saveFailureText(gradeResult.saveResult, "The cold check could not be saved. Your answers are still here so you can try again.");
    return;
  }
  showColdCheckCompletion(problem.id);
}

function showColdCheckCompletion(problemId) {
  const problem = problems.find((item) => item.id === problemId);
  if (!problem) return;
  setPostGradeOptionalFieldsVisibility(false);
  els.postGradeBenchmarkFields.hidden = true;
  els.postGradeComplexityField.hidden = true;
  els.postGradeBadge.textContent = "Cold check complete";
  els.postGradeFeedback.textContent = `${stageName(problem.stage)} · next ${formatDate(problem.nextReview)}`;
  els.postGradeTitle.textContent = `Baseline saved for ${problem.title}`;
  els.postGradeHelper.textContent = "This problem is now in the normal review loop.";
  els.undoGradeBtn.textContent = "Undo cold check";
  els.skipPostGradeNoteBtn.hidden = true;
  els.savePostGradeNoteBtn.hidden = true;
  els.postGradeNote.hidden = false;
}

// "Something else" needs a few words in the note, so the note stops saying Optional while it is chosen.
function updatePracticeV2NoteRequirement() {
  const label = document.getElementById("practiceV2NoteRequirement");
  if (!label) return;
  const needsNote = !els.practiceV2Blocker?.hidden && selectedChoices(els.practiceV2Blocker).includes("other");
  label.textContent = needsNote ? "Required" : "Optional";
}

function getPostGradeAttemptMetadata() {
  if (pendingAttemptContext !== "cold") return null;
  const durationMinutes = Number(els.postGradeDurationInput.value);
  const result = els.postGradeResultInput.value;
  const assistance = els.postGradeAssistanceInput.value;
  const blocker = els.postGradeBlockerInput.value;
  const coldScore = Number(els.postGradeColdScoreInput.value);

  if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 180 || !result || !assistance || !blocker || !Number.isFinite(coldScore)) {
    els.postGradeBenchmarkError.textContent = "Complete the cold-check details so this benchmark is useful later.";
    return null;
  }

  if (blocker === "other" && !String(els.postGradeNotesInput?.value || "").trim()) {
    els.postGradeBenchmarkError.textContent = "Add a short note saying what the problem was when you choose Something else.";
    els.postGradeNotesInput?.focus();
    return null;
  }

  els.postGradeBenchmarkError.textContent = "";
  return {
    attemptContext: "cold",
    durationMinutes: Math.round(durationMinutes),
    result,
    assistance,
    blocker,
    coldScore: Math.round(clamp(coldScore, 0, 4)),
  };
}

function getSelectedPostGradeTags() {
  if (!els.postGradeTags) return [];
  return Array.from(els.postGradeTags.querySelectorAll("input[type='checkbox']:checked"))
    .map((input) => input.value)
    .filter((value) => LEARNING_SIGNAL_KEYS.includes(value));
}

function setSelectedPostGradeTags(tags = []) {
  if (!els.postGradeTags) return;
  const selected = new Set(Array.isArray(tags) ? tags.filter((tag) => LEARNING_SIGNAL_KEYS.includes(tag)) : []);
  els.postGradeTags.querySelectorAll("input[type='checkbox']").forEach((input) => {
    input.checked = selected.has(input.value);
  });
}

function updateHistoryEntryWithLearningSignals(history, { historyEntryId, note, tags, attemptMetadata = null }) {
  const cleanTags = Array.isArray(tags) ? tags.filter((tag) => LEARNING_SIGNAL_KEYS.includes(tag)) : [];
  const fallbackIndex = historyEntryId
    ? -1
    : history.map((entry, index) => (isProperGrade(entry.grade) ? index : -1)).filter((index) => index >= 0).at(-1);
  const nextHistory = history.map((entry, index) => {
    const isTarget = historyEntryId
      ? entry.id === historyEntryId
      : index === fallbackIndex;
    if (!isTarget) return entry;
    return {
      ...entry,
      note,
      tags: cleanTags,
      ...(attemptMetadata || {}),
      benchmarkPending: attemptMetadata ? false : Boolean(entry.benchmarkPending),
    };
  });
  return nextHistory;
}

function getGradeTransition({
  grade,
  currentStage,
  currentGreenStreak = 0,
  scheduledReview = "",
  attemptDate,
  coldStart = false,
  solutionQuality = "",
  approachTier = "",
  consecutiveRedRepair = false,
  solvedAlone = false,
} = {}) {
  const previousStage = clampStage(currentStage);
  const attempt = normalizeDate(attemptDate);
  if (coldStart) return getColdStartTransition(grade, attempt);
  const reviewDate = normalizeDate(scheduledReview);
  const isEarlyClean =
    grade === "green" && reviewDate && attempt && parseIsoDate(attempt) < parseIsoDate(reviewDate);

  if (isEarlyClean) {
    return {
      previousStage,
      newStage: previousStage,
      intervalDays: STAGES[previousStage].intervalDays,
      nextReview: reviewDate,
      daysOverdue: 0,
      heldForEarly: true,
      heldForOverdue: false,
      greenStreak: Number(currentGreenStreak || 0),
    };
  }

  const daysOverdue = reviewDate ? getDaysOverdueOnDate(reviewDate, attempt) : 0;
  const newStage = nextStageForGrade(grade, previousStage, daysOverdue, { solutionQuality, approachTier, solvedAlone });
  let intervalDays = STAGES[newStage].intervalDays;
  if (grade === "red" && consecutiveRedRepair) {
    intervalDays = Math.max(intervalDays, 2);
  }
  const nextReview = toIsoDate(addDays(parseIsoDate(attempt), intervalDays));
  const heldForOverdue =
    grade === "green" && newStage === previousStage && isExtremelyOverdue(previousStage, daysOverdue);

  return {
    previousStage,
    newStage,
    intervalDays,
    nextReview,
    daysOverdue,
    heldForEarly: false,
    heldForOverdue,
    greenStreak: grade === "green" ? Number(currentGreenStreak || 0) + 1 : solvedAlone ? Number(currentGreenStreak || 0) : 0,
  };
}

function getColdStartTransition(grade, attemptDate) {
  const stageByGrade = { red: 0, yellow: 1, green: 2 };
  const newStage = stageByGrade[grade] ?? 0;
  const intervalDays = STAGES[newStage].intervalDays;
  return {
    previousStage: 1,
    newStage,
    intervalDays,
    nextReview: toIsoDate(addDays(parseIsoDate(attemptDate), intervalDays)),
    daysOverdue: 0,
    heldForEarly: false,
    heldForOverdue: false,
    coldStart: true,
    greenStreak: grade === "green" ? 1 : 0,
  };
}

function heldReasonLabel(entry) {
  if (entry.heldForEarly) {
    const scheduled = entry.scheduledReview ? ` before ${formatDate(entry.scheduledReview)}` : "";
    return ` · held early${scheduled}`;
  }
  if (entry.heldForOverdue) return " · held overdue";
  return "";
}

function historyGradeLabel(grade) {
  const labels = {
    red: "Could not solve",
    yellow: "Solved with help or heavy friction",
    green: "Solved cleanly",
    imported: "Imported prior attempt",
  };
  return labels[grade] || "Prior attempt";
}

function historyEntryLabel(entry) {
  if (entry?.kind === "familiarity") return entry.revokedAt ? "Marked familiar — undone" : "Marked familiar";
  return gradedEntryLabel(entry);
}

// A yellow says which kind it was, except an older one, which could be either.
function gradedEntryLabel(entry) {
  if (STATE_V5.isSoloYellow(entry)) return "Solved alone, but slowly";
  if (entry?.grade !== "yellow" || !(entry.gradingVersion >= 2)) return historyGradeLabel(entry?.grade);
  return ["", "unknown"].includes(entry.assistance || "") ? "Solved with help or slowly" : "Solved with help";
}

function historyStageSummary(entry) {
  if (entry?.kind === "familiarity") {
    return entry.revokedAt
      ? "Familiarity deferral undone; no grade or schedule evidence was created."
      : entry.eligibleAgainAt
        ? `Eligible again from ${formatDate(entry.eligibleAgainAt)} · not a solve`
        : "Exact-title check deferred · not a solve";
  }
  if (!isProperGrade(entry.grade)) return "Historical context";
  if (isFeatureEnabled("practiceV2")) {
    // The result and its details are already in the row.
    if (isFeatureEnabled("recommendationV4")) return "";
    const evidence = entry.grade === "red"
      ? "Needs repair"
      : isIndependentHistoryEntry(entry)
        ? "Independent evidence"
        : "Assisted evidence";
    const source = entry.backfilled ? "Manual backfill · " : "";
    const nextReview = entry.nextReview ? ` · exact-title recall ${formatDate(entry.nextReview)}` : "";
    return `${source}${evidence}${nextReview}${heldReasonLabel(entry)}`;
  }
  const nextReview = entry.nextReview ? ` · next ${formatDate(entry.nextReview)}` : "";
  if (entry.attemptContext === "backfill-calibration") {
    return `Backfilled baseline -> ${stageName(entry.newStage)}${nextReview}`;
  }
  if (entry.coldStart || entry.attemptContext === "cold") {
    return `Cold baseline -> ${stageName(entry.newStage)}${nextReview}`;
  }
  return `${stageName(entry.previousStage)} -> ${stageName(entry.newStage)}${nextReview}${heldReasonLabel(entry)}`;
}

function isProperGrade(grade) {
  return GRADED_ATTEMPT_GRADES.includes(grade);
}

function nextStageForGrade(grade, currentStage, daysOverdue = 0, options = {}) {
  if (STATE_V5?.nextStageForGrade) {
    return STATE_V5.nextStageForGrade(grade, currentStage, daysOverdue, options);
  }
  const stage = clampStage(currentStage);
  if (grade === "red") return 0;
  if (grade === "yellow") return stage <= 1 ? stage : stage - 1;
  if (isExtremelyOverdue(stage, daysOverdue)) return stage;
  const upgraded = Math.min(stage + 1, STAGES.length - 1);
  if (options.solutionQuality === "brute-force" || options.approachTier === "brute-force") {
    return Math.min(upgraded, 1);
  }
  return upgraded;
}

function isExtremelyOverdue(stage, daysOverdue) {
  if (STATE_V5?.isExtremelyOverdue) return STATE_V5.isExtremelyOverdue(stage, daysOverdue);
  const safeStage = clampStage(stage);
  if (safeStage <= 1) return false;
  return Number(daysOverdue || 0) > Math.max(14, STAGES[safeStage].intervalDays * 3);
}

function getDaysOverdueOnDate(nextReview, attemptDate) {
  if (!nextReview || !attemptDate) return 0;
  const diff = Math.floor((parseIsoDate(attemptDate) - parseIsoDate(nextReview)) / 86400000);
  return Math.max(0, diff);
}

// `slug` opens a Library problem that has no saved record yet, or the record that goes with it.
function openDialog(id = "", slug = "") {
  const shown = id || slug ? libraryProblem(id, slug) : null;
  if (slug && !shown) return;
  // Mid-rep, a problem shows only what LeetCode reported, so your own notes don't give the answer away.
  const problem = shown && !(slug && isPracticeV2LibraryAttemptActive(shown)) ? problems.find((item) => item.id === shown.id) : undefined;
  problemDialogShown = shown;
  els.problemForm.reset();
  if (els.titleInput) {
    if (problem) els.titleInput.removeAttribute("list");
    else els.titleInput.setAttribute("list", "catalogProblemList");
  }
  const customBox = els.problemDialog?.querySelector(".dialog-custom-approach-box");
  if (customBox) customBox.open = false;
  els.problemId.value = problem?.id || "";
  setProblemDialogTitle(shown);
  els.deleteBtn.style.visibility = problem ? "visible" : "hidden";
  setProblemDialogStatus("");
  renderProblemDialogIntro();
  populateCatalogDatalist();
  renderReviewSummary(problem);

  els.titleInput.value = problem?.title || "";
  els.urlInput.value = problem?.url || "";
  els.statusInput.value = problem?.status || "todo";
  els.difficultyInput.value = problem?.difficulty || "Medium";
  renderProblemTopicOptions(problem?.topic || "General");
  els.reviewInput.value = problem?.nextReview || "";
  els.completionInput.value = problem?.completionCount ?? 0;
  els.complexityInput.checked = Boolean(problem?.complexityKnown);
  els.notesInput.value = problem?.notes || "";
  const latestApproach = Array.isArray(problem?.approaches) ? problem.approaches.at(-1) : null;
  if (els.solutionTierInput) els.solutionTierInput.value = latestApproach?.tier || "interview-optimal";
  els.solutionApproachInput.value = problem?.solution?.approach || latestApproach?.title || "";
  els.timeComplexityInput.value = problem?.solution?.timeComplexity || latestApproach?.timeComplexity || "";
  els.spaceComplexityInput.value = problem?.solution?.spaceComplexity || latestApproach?.spaceComplexity || "";
  els.solutionExplanationInput.value = problem?.solution?.explanation || latestApproach?.explanation || "";
  renderApproachesAndGoalsTab(problem);
  renderHistoryTab(problem);
  problemDialogInitialValues = captureProblemEditorValues();
  setProblemDialogTab(shown ? "history" : "problem");
  if (!els.problemDialog.open) els.problemDialog.showModal();
  if (shown) els.problemSolveBtn.focus();
}

function closeProblemDialog() {
  if (els.problemDialog.open) els.problemDialog.close();
  problemDialogInitialValues = null;
}

// What sits above the tabs: what the problem is, Solve, and where you stand with it.
function renderProblemDialogIntro() {
  const shown = problemDialogShown;
  const tracked = Boolean(shown && els.problemId.value);
  els.problemIntro.hidden = !shown;
  els.problemTabs.hidden = Boolean(shown) && !tracked;
  if (!shown) return;
  const active = isPracticeV2LibraryAttemptActive(shown);
  const url = safeUrl(shown.url);
  els.problemCatalogLock.innerHTML = `
    <span class="difficulty-${escapeAttr(shown.difficulty)}">${escapeHtml(shown.difficulty)}</span>
    ${active ? "" : `<span>${escapeHtml(shown.topic || "General")}</span>`}
    ${renderMembershipBadges(shown, { smallestListOnly: true })}
    ${url ? `<a href="${escapeAttr(url)}" target="_blank" rel="noreferrer">${escapeHtml(problemLinkLabel(url))} <span aria-hidden="true">&#8599;</span></a>` : ""}`;

  const elsewhere = isPracticeV2Busy() && !isPracticeV2MidAttempt(shown);
  els.problemSolveBtn.hidden = !canSolveFromLibrary(shown);
  els.problemSolveBtn.textContent = elsewhere ? "Go to your current rep" : isPracticeV2MidAttempt(shown) ? "Continue" : "Solve";
  els.problemSolveBtn.dataset.elsewhere = elsewhere ? "true" : "";
  els.problemSolveNote.hidden = !elsewhere;
  els.problemSolveNote.textContent = elsewhere
    ? `You’re still working on ${practiceV2Runtime.recommendation?.public?.title || "another problem"}. Finish or cancel it to start this one.` : "";

  const latest = latestProperGradeEntry(shown);
  const review = isFeatureEnabled("recommendationV4") ? v4ReviewSummary(shown) : getExactReviewSummary(shown);
  // The evidence rules read a slow solo solve as a clean one. The saved entry says which it was.
  const saved = latest?.id && (shown.reviewHistory || []).find((entry) => entry.id === latest.id);
  const facts = tracked && isFeatureEnabled("practiceV2")
    ? [
        ["Latest result", latest ? gradedEntryLabel(saved || latest) : getProblemEvidenceSummary(shown).label],
        ["Last tried", latest?.date ? formatDate(latest.date) : "Not yet"],
        ["Next review", !latest ? "After your first rep" : review.label === "Scheduled" ? review.detail.replace(" · same-title recall", "") : `${review.label} · ${review.detail}`],
      ] : [];
  els.problemFacts.hidden = !facts.length;
  els.problemFacts.innerHTML = facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join("");
}

// Save belongs to the details. In History it only shows while there is something unsaved.
function syncProblemDialogFooter() {
  const onHistory = !els.historyTabPanel.hidden;
  els.problemDialogActions.hidden = Boolean(problemDialogShown) && (!els.problemId.value || (onHistory && !hasUnsavedProblemEditorChanges()));
}

function setProblemDialogTitle(problem) {
  els.dialogTitle.hidden = Boolean(problem);
  els.problemDialog.setAttribute("aria-labelledby", problem ? "dialogProblemName" : "dialogTitle");
  els.dialogProblemName.hidden = !problem;
  els.dialogProblemName.textContent = problem?.title || "";
}

function captureProblemEditorValues() {
  return {
    title: els.titleInput.value.trim(),
    url: els.urlInput.value.trim(),
    status: els.statusInput.value,
    difficulty: els.difficultyInput.value,
    topic: els.topicInput.value.trim(),
    nextReview: els.reviewInput.value,
    completionCount: Number(els.completionInput.value || 0),
    complexityKnown: els.complexityInput.checked,
    notes: els.notesInput.value.trim(),
    solution: {
      tier: els.solutionTierInput?.value || "interview-optimal",
      approach: els.solutionApproachInput.value.trim(),
      timeComplexity: els.timeComplexityInput.value.trim(),
      spaceComplexity: els.spaceComplexityInput.value.trim(),
      explanation: els.solutionExplanationInput.value.trim(),
    },
  };
}

function renderApproachesAndGoalsTab(problem) {
  if (!els.problemApproachesList || !els.problemGoalsList || !els.problemLadderList) return;
  if (!problem) {
    els.problemApproachesList.innerHTML = `<p class="modal-copy">Save this problem first to track multi-tier approaches or recall goals.</p>`;
    els.problemGoalsList.innerHTML = "";
    els.problemLadderList.innerHTML = "";
    return;
  }

  const ladder = problemApproachLadder(problem);
  const approaches = Array.isArray(problem.approaches) ? problem.approaches : [];
  els.problemApproachesList.innerHTML = approaches.length > 0
    ? `
      <div class="ledger-group-head"><strong>Logged Approaches (${approaches.length})</strong></div>
      <div class="ledger-items">
        ${approaches.map((app) => {
          const comp = [app.timeComplexity && `Time ${app.timeComplexity}`, app.spaceComplexity && `Space ${app.spaceComplexity}`].filter(Boolean).join(" · ");
          return `
            <div class="ledger-card">
              <div class="ledger-card-top">
                <span class="tier-pill tier-${escapeAttr(app.tier)}">${escapeHtml(approachTierLabel(app.tier))}</span>
                <strong>${escapeHtml(app.title)}</strong>
                ${approaches.length > 1 ? `<button class="text-btn small-btn" type="button" data-dialog-delete-approach="${escapeAttr(app.id)}">Remove</button>` : ""}
              </div>
              ${comp ? `<small>${escapeHtml(comp)}</small>` : ""}
              ${app.explanation ? `<p>${escapeHtml(app.explanation)}</p>` : ""}
            </div>
          `;
        }).join("")}
      </div>
    `
    : `<p class="modal-copy">${
        ladder.length > 0
          ? "No approaches logged yet. Save one during reflection or target a tier from the ladder below."
          : "No approaches logged yet. Save one during practice reflection or add a custom note below."
      }</p>`;

  const goals = (practiceGoals || []).filter((g) => g.problemId === problem.id);
  els.problemGoalsList.innerHTML = goals.length > 0
    ? `
      <div class="ledger-group-head"><strong>Recall Goals (${goals.length})</strong></div>
      <div class="ledger-items">
        ${goals.map((g) => {
          const isActive = g.status === "active";
          return `
            <div class="ledger-card ledger-goal-card">
              <div class="ledger-card-top">
                <span class="goal-status-pill status-${escapeAttr(g.status)}">${escapeHtml(g.status === "active" ? `Active · due ${formatDate(g.dueDate)}` : g.status)}</span>
                <strong>${escapeHtml(g.targetComplexity || approachTierLabel(g.targetTier))}</strong>
              </div>
              ${g.techniqueHint ? `<small>Technique: ${escapeHtml(g.techniqueHint)}</small>` : ""}
              <div class="ledger-card-actions">
                ${isActive
                  ? `<button class="ghost-btn small-btn" type="button" data-dialog-resolve-goal="${escapeAttr(g.id)}" data-goal-status="achieved">Mark achieved</button>
                     <button class="text-btn small-btn" type="button" data-dialog-resolve-goal="${escapeAttr(g.id)}" data-goal-status="dismissed">Dismiss</button>`
                  : `<button class="ghost-btn small-btn" type="button" data-dialog-requeue-goal="${escapeAttr(g.id)}">Target in 7 days</button>`}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `
    : "";

  els.problemLadderList.innerHTML = ladder.length > 0
    ? `
      <div class="ledger-group-head"><strong>Approach Complexity Ladder</strong><small>Target unlogged faster or follow-up approaches</small></div>
      <div class="ledger-items">
        ${ladder.map((entry) => {
          const logged = approaches.some((a) => a.ladderTierKey === entry.tierKey || (a.tier === entry.tier && a.title.toLowerCase() === entry.label.toLowerCase()));
          const activeGoal = goals.find((g) => g.status === "active" && g.targetTier === entry.tier);
          const comp = [entry.timeComplexity && `Time ${entry.timeComplexity}`, entry.spaceComplexity && `Space ${entry.spaceComplexity}`].filter(Boolean).join(" · ");
          const showGoalButton = !logged && entry.tier !== "brute-force" && !activeGoal;
          return `
            <div class="ledger-card ledger-ladder-row">
              <div class="ledger-card-top">
                <span class="tier-pill tier-${escapeAttr(entry.tier)}">${escapeHtml(approachTierLabel(entry.tier))}</span>
                <strong>${escapeHtml(entry.label)}</strong>
                ${logged ? `<span class="ledger-logged-badge">Logged</span>` : ""}
              </div>
              ${comp ? `<small>${escapeHtml(comp)}</small>` : ""}
              ${entry.techniqueHint && entry.techniqueHint !== entry.label ? `<small>${escapeHtml(entry.techniqueHint)}</small>` : ""}
              ${(showGoalButton || activeGoal)
                ? `<div class="ledger-card-actions">
                    ${showGoalButton
                      ? `<button class="ghost-btn small-btn" type="button" data-dialog-set-goal-key="${escapeAttr(entry.tierKey)}">Target in 7 days</button>`
                      : `<small class="goal-target-inline">Scheduled for ${escapeHtml(formatDate(activeGoal.dueDate))}</small>`}
                  </div>`
                : ""}
            </div>
          `;
        }).join("")}
      </div>
    `
    : "";
}

function problemApproachLadder(problem) {
  const slug = canonicalSlug(problem.titleSlug || slugFromUrl(problem.url || "") || slugifyTitle(problem.title || ""));
  return APPROACH_LADDERS?.getApproachLadder?.(slug) || [];
}

async function handleDialogApproachOrGoalAction(event) {
  const id = els.problemId?.value;
  if (!id) return;
  const problem = problems.find((item) => item.id === id);
  if (!problem) return;

  const setGoalBtn = event.target.closest("[data-dialog-set-goal-key]");
  const resolveBtn = event.target.closest("[data-dialog-resolve-goal]");
  const requeueBtn = event.target.closest("[data-dialog-requeue-goal]");
  const deleteAppBtn = event.target.closest("[data-dialog-delete-approach]");
  if (!setGoalBtn && !resolveBtn && !requeueBtn && !deleteAppBtn) return;
  if (problemMutationInFlight || blockTrackerMutationWhileSaving()) return;

  const stateBeforeMutation = captureTrackerMutationState();
  const now = new Date().toISOString();

  if (setGoalBtn) {
    const entry = problemApproachLadder(problem).find((e) => e.tierKey === setGoalBtn.dataset.dialogSetGoalKey);
    if (!entry) return;
    const goalType = entry.tier === "stretch" ? "stretch" : entry.tier === "interview-alternative" ? "alternative" : "optimize";
    const comp = [entry.timeComplexity && `${entry.timeComplexity} time`, entry.spaceComplexity && `${entry.spaceComplexity} space`].filter(Boolean).join(", ");
    createOrActivatePracticeGoal({
      problemId: id,
      goalType,
      targetTier: entry.tier,
      targetComplexity: comp,
      techniqueHint: entry.techniqueHint || entry.label,
      dueInDays: 7,
      now,
    });
  } else if (resolveBtn) {
    const goalId = resolveBtn.dataset.dialogResolveGoal;
    const nextStatus = resolveBtn.dataset.goalStatus === "achieved" ? "achieved" : "dismissed";
    practiceGoals = (practiceGoals || []).map((g) => (
      g.id === goalId ? { ...g, status: nextStatus, resolvedAt: now, updatedAt: now } : g
    ));
  } else if (requeueBtn) {
    const goalId = requeueBtn.dataset.dialogRequeueGoal;
    const dueDate = toIsoDate(addDays(dateOnly(new Date()), 7));
    practiceGoals = (practiceGoals || []).map((g) => (
      g.id === goalId ? { ...g, status: "active", dueDate, resolvedAt: "", updatedAt: now } : g
    ));
  } else if (deleteAppBtn) {
    const appId = deleteAppBtn.dataset.dialogDeleteApproach;
    if (!window.confirm("Remove this logged approach?")) return;
    problems = problems.map((p) => (
      p.id === id
        ? normalizeProblem({ ...p, approaches: (p.approaches || []).filter((a) => a.id !== appId), updatedAt: now })
        : p
    ));
  }

  setProblemMutationBusy(true, "Updating...");
  const saveResult = await persist();
  setProblemMutationBusy(false);
  if (!saveResult.ok) {
    restoreTrackerMutationState(stateBeforeMutation);
    alert(saveResult.conflict
      ? "Another tab or device saved newer data. Reload before changing approaches or goals."
      : saveFailureText(saveResult, "Could not save this change right now."));
  } else {
    const notice = setGoalBtn
      ? "Scheduled 7-day recall goal."
      : resolveBtn
        ? "Updated recall goal."
        : requeueBtn
          ? "Scheduled 7-day recall goal."
          : "Removed logged approach.";
    setProblemDialogStatus(notice);
    setLibraryActionStatus(notice);
  }
  const latest = problems.find((item) => item.id === id);
  renderApproachesAndGoalsTab(latest);
  render();
}

function hasUnsavedProblemEditorChanges() {
  return Boolean(
    problemDialogInitialValues &&
    JSON.stringify(captureProblemEditorValues()) !== JSON.stringify(problemDialogInitialValues),
  );
}

function setProblemDialogTab(tabName) {
  const activeTab = ["problem", "solution", "history"].includes(tabName) ? tabName : "problem";

  dialogTabButtons.forEach((button) => {
    const isActive = button.dataset.dialogTab === activeTab;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-selected", String(isActive));
    button.tabIndex = isActive ? 0 : -1;
  });

  dialogTabPanels.forEach((panel) => {
    panel.hidden = panel.dataset.dialogPanel !== activeTab;
  });
  syncProblemDialogFooter();
}

function renderHistoryTab(problem) {
  const importedHistory = document.querySelector("#problemLeetcodeHistory");
  if (importedHistory) {
    const shown = problem || problemDialogShown;
    const entry = shown && getLeetcodeHistory().find((item) => canonicalSlug(item.slug) === problemIdentitySlug(shown));
    importedHistory.hidden = !entry;
    importedHistory.innerHTML = entry ? renderLeetcodeActivity(entry) : "";
  }
  const untracked = !problem && problemDialogShown;
  els.openBackfillBtn.hidden = Boolean(untracked && (isPracticeV2MidAttempt(untracked) || !BUILT_IN_CATALOG.match?.(untracked)));
  els.backfillHelp.hidden = els.openBackfillBtn.hidden;
  if (untracked) {
    els.historyList.innerHTML = `<p class="history-empty">${isPracticeV2LibraryAttemptActive(untracked)
      ? "Your own history and notes stay hidden until you finish this rep." : "You haven’t tried this one here yet."}</p>`;
    els.openBackfillBtn.disabled = problemMutationInFlight;
    els.openBackfillBtn.textContent = "Log past attempt";
    els.backfillHelp.textContent = "Solved it somewhere else? Log it and it counts toward your reviews.";
    return;
  }
  if (!problem) {
    els.historyList.innerHTML = `
      <div class="history-empty">
        <strong>New problem draft</strong>
        <span>Save first or use “Save problem & log attempt” to add a dated past attempt immediately.</span>
      </div>
    `;
    els.openBackfillBtn.disabled = problemMutationInFlight;
    els.openBackfillBtn.textContent = "Save problem & log attempt";
    els.backfillHelp.textContent = "Fill in at least the Title in the Problem tab, then log your past attempt right away.";
    return;
  }

  const history = [...(problem.reviewHistory || [])].sort(compareHistoryEntriesNewestFirst);
  els.openBackfillBtn.disabled = problemMutationInFlight;
  els.openBackfillBtn.textContent = "Log past attempt";
  els.backfillHelp.textContent =
    "Solved it somewhere else? Log it and it counts toward your reviews.";

  if (history.length === 0) {
    els.historyList.innerHTML = `
      <div class="history-empty">
        <span>You haven’t tried this one here yet.</span>
      </div>
    `;
    return;
  }

  els.historyList.innerHTML = history
    .map((entry) => `
      <div class="history-row">
        <div>
          <strong>${escapeHtml(formatDate(entry.date))}</strong>
          <span>${escapeHtml(historyEntryLabel(entry))}</span>
          ${entry.note ? `<p>${escapeHtml(entry.note)}</p>` : ""}
          ${renderLearningSignalTags(entry.tags)}
          ${renderAttemptMetadata(entry, problem)}
        </div>
        <div class="history-row-meta">
          ${historyStageSummary(entry) ? `<small>${escapeHtml(historyStageSummary(entry))}</small>` : ""}
          ${
            isProperGrade(entry.grade)
              ? `<button class="ghost-btn history-delete-btn" type="button" data-delete-history-key="${escapeAttr(historyEntryKey(entry))}">Delete attempt</button>`
              : ""
          }
        </div>
      </div>
    `)
    .join("");
}

function setLibraryActionStatus(message = "") {
  if (!els.libraryActionStatus) return;
  const text = String(message || "").trim();
  els.libraryActionStatus.textContent = text;
  els.libraryActionStatus.hidden = !text;
}

function setProblemDialogStatus(message = "") {
  if (!els.problemDialogStatus) return;
  const text = String(message || "").trim();
  els.problemDialogStatus.textContent = text;
  els.problemDialogStatus.hidden = !text;
}

function populateCatalogDatalist() {
  if (catalogOptionsRendered || !els.catalogProblemList) return;
  const seen = new Set();
  const options = [];
  for (const item of BUILT_IN_CATALOG?.catalog || []) {
    const title = String(item?.title || "").trim();
    if (!title || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    options.push(`<option value="${escapeAttr(title)}"></option>`);
  }
  els.catalogProblemList.innerHTML = options.join("");
  catalogOptionsRendered = true;
}

function maybeAutofillNewProblemFromCatalog() {
  if (els.problemId?.value) return;
  const rawTitle = String(els.titleInput?.value || "").trim();
  if (!rawTitle) return;
  const match = BUILT_IN_CATALOG?.match?.({ title: rawTitle });
  if (!match || normalizeTitle(match.title) !== normalizeTitle(rawTitle)) return;
  if (els.urlInput && !els.urlInput.value.trim() && match.url) {
    els.urlInput.value = match.url;
  }
  if (els.difficultyInput && els.difficultyInput.value === "Medium" && match.difficulty) {
    els.difficultyInput.value = match.difficulty;
  }
  if (els.topicInput && els.topicInput.value === "General" && match.topic) {
    renderProblemTopicOptions(match.topic);
  }
}

function defaultBackfillDateForProblem(problem) {
  const today = toIsoDate(new Date());
  const existingDates = new Set(
    (problem?.reviewHistory || [])
      .filter((entry) => isProperGrade(entry.grade))
      .map((entry) => normalizeDate(entry.date || entry.occurredAt || entry.completedAt))
      .filter(Boolean),
  );
  if (!existingDates.has(today)) return today;
  const base = parseIsoDate(today);
  for (let offset = 1; offset <= 60; offset += 1) {
    const candidate = toIsoDate(addDays(base, -offset));
    if (!existingDates.has(candidate)) return candidate;
  }
  return today;
}

function defaultBackfillDraft(problem = null) {
  return {
    date: defaultBackfillDateForProblem(problem),
    grade: "",
    elapsedMinutes: "",
    timeTracked: false,
    assistance: ["unknown"],
    blocker: ["unknown"],
    friction: "unknown",
    slip: "unknown",
    solutionQuality: "unknown",
    approachTier: "",
    ladderTierKey: "",
    approachTitle: "",
    timeComplexity: "",
    spaceComplexity: "",
    complexityStatus: "not-checked",
    note: "",
  };
}

function captureBackfillDraft() {
  const elapsed = String(els.backfillElapsed?.value || "").trim();
  return {
    date: normalizeDate(els.backfillDate?.value),
    grade: els.backfillGrade?.value || "",
    elapsedMinutes: elapsed,
    timeTracked: elapsed !== "",
    assistance: selectedChoices(els.backfillAssistance),
    blocker: selectedChoices(els.backfillBlocker),
    friction: selectedChoices(els.backfillFriction)[0] || "unknown",
    slip: els.backfillSlip?.value || "unknown",
    solutionQuality: els.backfillSolutionQuality?.value || "unknown",
    approachTier: backfillDraft?.approachTier || "",
    ladderTierKey: backfillDraft?.ladderTierKey || "",
    approachTitle: els.backfillApproachTitle?.value || "",
    timeComplexity: els.backfillApproachTime?.value || "",
    spaceComplexity: els.backfillApproachSpace?.value || "",
    complexityStatus: els.backfillComplexity?.value || "not-checked",
    note: els.backfillNote?.value.trim() || "",
  };
}

function syncBackfillDraft() {
  if (backfillDraft && els.backfillForm) backfillDraft = captureBackfillDraft();
}

function backfillLadderEntriesFor(problem) {
  const slug = slugFromUrl(problem?.url || "") || slugifyTitle(problem?.title || "");
  return APPROACH_LADDERS?.getApproachLadder(slug) || APPROACH_LADDERS?.getFallbackLadder() || [];
}

function renderBackfillLadderPicker(problem) {
  const picker = els.backfillLadderPicker;
  if (!picker) return;
  const draft = backfillDraft || {};
  renderApproachLadderButtons(picker, {
    problemKey: problem?.id || "",
    entries: backfillLadderEntriesFor(problem),
    draft,
    customKey: PRACTICE_V2_WORKFLOW?.CUSTOM_APPROACH_KEY || "custom",
    disabled: problemMutationInFlight,
    customDetails: els.backfillCustomApproachDetails,
  });
}

function handleBackfillLadderPick(event) {
  const btn = event.target.closest("[data-ladder-key]");
  if (!btn || !backfillDraft || !PRACTICE_V2_WORKFLOW) return;
  const problem = currentBackfillProblem();
  if (!problem) return;
  const tierKey = btn.dataset.ladderKey;
  const customKey = PRACTICE_V2_WORKFLOW.CUSTOM_APPROACH_KEY;
  const custom = tierKey === customKey;
  const entry = backfillLadderEntriesFor(problem).find((item) => item.tierKey === tierKey);
  if (!entry && !custom) return;

  const togglingOff = tierKey === backfillDraft.ladderTierKey;
  if (togglingOff) {
    Object.assign(backfillDraft, {
      approachTier: "",
      ladderTierKey: "",
      approachTitle: "",
      timeComplexity: "",
      spaceComplexity: "",
    });
  } else {
    Object.assign(backfillDraft, {
      approachTier: entry?.tier || "",
      ladderTierKey: tierKey,
      approachTitle: entry?.label || "",
      timeComplexity: entry?.timeComplexity || "",
      spaceComplexity: entry?.spaceComplexity || "",
      solutionQuality: custom ? "unknown" : PRACTICE_V2_WORKFLOW.qualityFromApproachTier(entry.tier),
    });
  }
  if (els.backfillSolutionQuality) els.backfillSolutionQuality.value = backfillDraft.solutionQuality;
  if (els.backfillApproachTitle) els.backfillApproachTitle.value = backfillDraft.approachTitle;
  if (els.backfillApproachTime) els.backfillApproachTime.value = backfillDraft.timeComplexity;
  if (els.backfillApproachSpace) els.backfillApproachSpace.value = backfillDraft.spaceComplexity;
  updateBackfillReflectionFields();
  if (custom && !togglingOff) els.backfillApproachTitle?.focus();
}

function updateBackfillDateHint() {
  if (!els.backfillDateHint) return;
  const problem = currentBackfillProblem();
  const date = normalizeDate(els.backfillDate?.value);
  const today = toIsoDate(new Date());
  let message = "";
  if (date && parseIsoDate(date) > parseIsoDate(today)) {
    message = "Future dates cannot be logged as past attempts.";
  } else if (problem && date) {
    const existing = (problem.reviewHistory || []).find((entry) => (
      isProperGrade(entry.grade) && normalizeDate(entry.date || entry.occurredAt || entry.completedAt) === date
    ));
    if (existing) {
      message = `An attempt already exists on ${formatDate(date)} (${gradedEntryLabel(existing).toLowerCase()}). Pick another date or delete it in History first.`;
    }
  }
  els.backfillDateHint.textContent = message;
  els.backfillDateHint.hidden = !message;
}

function renderBackfillDialog(problem) {
  backfillDraft = { ...defaultBackfillDraft(problem), ...(backfillDraft || {}) };
  els.backfillProblemContext.textContent = `${problem.title} · add one dated, honest result. Unknown details are okay.`;
  if (els.backfillDate) {
    els.backfillDate.max = toIsoDate(new Date());
    els.backfillDate.value = backfillDraft.date;
  }
  els.backfillGrade.value = backfillDraft.grade;
  els.backfillElapsed.value = backfillDraft.elapsedMinutes;
  setSelectedChoices(els.backfillAssistance, backfillDraft.assistance);
  setSelectedChoices(els.backfillBlocker, backfillDraft.blocker);
  setSelectedChoices(els.backfillFriction, [backfillDraft.friction]);
  els.backfillSlip.value = backfillDraft.slip;
  els.backfillSolutionQuality.value = backfillDraft.solutionQuality;
  if (els.backfillApproachTitle) els.backfillApproachTitle.value = backfillDraft.approachTitle || "";
  if (els.backfillApproachTime) els.backfillApproachTime.value = backfillDraft.timeComplexity || "";
  if (els.backfillApproachSpace) els.backfillApproachSpace.value = backfillDraft.spaceComplexity || "";
  els.backfillComplexity.value = backfillDraft.complexityStatus;
  els.backfillNote.value = backfillDraft.note;
  setBackfillError("");
  updateBackfillDateHint();
  updateBackfillReflectionFields();
}

function updateBackfillNoteLabel() {
  if (!els.backfillNoteLabel) return;
  const needsNote = ["red", "yellow"].includes(els.backfillGrade?.value) && selectedChoices(els.backfillBlocker).includes("other");
  els.backfillNoteLabel.textContent = needsNote ? "Note (required for Something else)" : "Optional note";
}

function updateBackfillSlowAnswer() {
  const problem = currentBackfillProblem();
  offerSlowAnswer(els.backfillBlocker, {
    grade: els.backfillGrade?.value, minutes: Number(els.backfillElapsed?.value), target: targetMinutes(problem?.difficulty),
  });
}

function updateBackfillReflectionFields() {
  const grade = els.backfillGrade?.value || "";
  const hasGrade = isProperGrade(grade);
  const hasWorkingSolution = grade === "yellow" || grade === "green";
  if (els.backfillReflection) els.backfillReflection.hidden = !hasGrade;
  if (els.backfillElapsed) els.backfillElapsed.disabled = false;
  if (els.backfillAssistance) els.backfillAssistance.hidden = !["red", "yellow"].includes(grade);
  if (els.backfillBlocker) els.backfillBlocker.hidden = !["red", "yellow"].includes(grade);
  if (grade === "red" && selectedChoices(els.backfillBlocker).includes("time")) {
    setSelectedChoices(els.backfillBlocker, ["unknown"]);
    syncBackfillDraft();
  }
  updateBackfillSlowAnswer();
  updateBackfillNoteLabel();
  if (els.backfillFriction) els.backfillFriction.hidden = grade !== "green";
  if (els.backfillSlipField) els.backfillSlipField.hidden = grade !== "green";
  if (els.backfillApproachGroup) els.backfillApproachGroup.hidden = !hasWorkingSolution;
  if (els.backfillSolutionQualityField) els.backfillSolutionQualityField.hidden = !hasWorkingSolution;
  if (hasWorkingSolution) {
    const problem = currentBackfillProblem();
    if (problem) renderBackfillLadderPicker(problem);
  }
}

function setBackfillError(message) {
  if (els.backfillError) els.backfillError.textContent = message || "";
}

function renderAttemptMetadata(entry, problem = null) {
  if (isFeatureEnabled("practiceV2") && isProperGrade(entry.grade)) {
    const context = entry.backfilled
      ? "Manual backfill"
      : practiceTaskTypeLabel(entry.taskType) || (entry.attemptContext === "cold" ? "Assessment" : "");
    const support = entry.grade === "green" ? frictionLabels(entry) : choiceLabels("assistance", entry);
    const tierLabel = entry.approachTier ? approachTierLabel(entry.approachTier) : "";
    const approachLabel = entry.approachTitle && entry.approachTitle !== tierLabel ? entry.approachTitle : "";
    const goalChip = entry.goalOutcome === "achieved"
      ? "Goal achieved"
      : entry.goalOutcome === "in-progress"
        ? "Goal queued +7d"
        : entry.goalOutcome === "skipped"
          ? "Goal dismissed"
          : "";
    const complexityText = [entry.timeComplexity && `Time ${entry.timeComplexity}`, entry.spaceComplexity && `Space ${entry.spaceComplexity}`].filter(Boolean).join(" · ");
    const details = [
      context,
      entry.attemptType === "new" ? "First attempt" : entry.attemptType === "review" ? "Repeat attempt" : "",
      entry.durationMinutes || entry.elapsedMinutes ? `${entry.durationMinutes || entry.elapsedMinutes} min` : "",
      timingEvidenceLabel(entry),
      tierLabel,
      approachLabel,
      complexityText,
      goalChip,
      ...historyFollowUpDetails(entry, problem),
      ...historyPickFeedbackDetails(entry.pickFeedback),
      ...support,
      ...(entry.grade === "green" ? [] : choiceLabels("blocker", entry)),
      entry.grade === "red" || tierLabel ? "" : solutionQualityLabel(entry.solutionQuality),
    ].filter(Boolean);
    return details.length
      ? `<div class="history-attempt-meta">${details.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>`
      : "";
  }
  if (entry.attemptContext !== "cold") return "";
  const details = [
    entry.durationMinutes ? `${entry.durationMinutes} min` : "",
    attemptResultLabel(entry.result),
    ...choiceLabels("assistance", entry),
    ...choiceLabels("blocker", entry),
    Number.isFinite(Number(entry.coldScore)) ? `Cold score ${entry.coldScore}/4` : "",
  ].filter(Boolean);
  if (details.length === 0) return `<div class="history-attempt-meta"><span>Cold check</span></div>`;
  return `<div class="history-attempt-meta"><span>Cold check</span>${details.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>`;
}

function historyFollowUpDetails(entry, problem) {
  if (!entry.saveGoalForRecall || !entry.attemptId || !problem?.id) return [];
  const goal = (practiceGoals || []).find((item) =>
    item.problemId === problem.id && item.sourceAttemptId === entry.attemptId
  );
  if (!goal) return ["Follow-up goal saved"];
  const target = goal.targetComplexity || (goal.targetTier ? approachTierLabel(goal.targetTier) : "");
  const status = goal.status === "active"
    ? goal.dueDate ? `active, due ${formatDate(goal.dueDate)}` : "active"
    : goal.status === "achieved" ? "achieved" : goal.status === "dismissed" ? "dismissed" : "";
  return [["Follow-up goal", target, status].filter(Boolean).join(" · ")];
}

function historyPickFeedbackDetails(feedback) {
  if (!["good", "bad"].includes(feedback?.rating)) return [];
  const labels = {
    "right-challenge": "Right challenge",
    "useful-practice": "Useful for my prep",
    "useful-review": "Useful review",
    "useful-new-practice": "Useful new practice",
    "good-variety": "Good variety",
    "prior-weakness": "Worked on a weak spot",
    "fit-my-time": "Fit the time I had",
    "repeated-topic": "Wanted a different topic",
    "too-similar": "Too similar to recent practice",
    "too-hard": "Too hard",
    "too-easy": "Too easy",
    "too-time-consuming": "Too time-consuming",
    "wanted-new": "Wanted a new problem",
    "wanted-review": "Wanted a review",
    other: "Other",
  };
  const reasons = [...new Set((Array.isArray(feedback.reasons) ? feedback.reasons : [])
    .map((reason) => labels[reason]).filter(Boolean))];
  const details = [[feedback.rating === "good" ? "Good pick" : "Bad pick", reasons.join(", ")].filter(Boolean).join(" · ")];
  if (Array.isArray(feedback.reasons) && feedback.reasons.includes("other") && String(feedback.otherExplanation || "").trim()) {
    details.push(`Other: ${String(feedback.otherExplanation).trim()}`);
  }
  return details;
}

function timingEvidenceLabel(entry) {
  if (entry?.timingStatus === "passive-auto") return "Auto-timed";
  if (entry?.timingStatus === "passive-manual") return "Self-logged";
  if (entry?.backfilled && (entry.timeTracked === false || entry.durationMinutes === null || entry.elapsedMinutes === null)) {
    return "Time not tracked";
  }
  if (entry?.timingStatus === "within-target") return "Within target";
  if (entry?.timingStatus !== "over-target") return "";
  const overage = Number(entry.minutesOverTarget);
  return Number.isFinite(overage) && overage > 0
    ? `${overage} min over target`
    : "Over target";
}

function attemptResultLabel(value) {
  return ({ accepted: "Accepted", working: "Working solution", incomplete: "Incomplete" })[value] || "";
}

function assistanceLabel(value) {
  return ({
    unknown: "Help not recorded",
    none: "No assistance",
    hint: "Used a hint",
    solution: "Viewed solution",
    editorial: "Read editorial",
    ai: "Asked AI",
    person: "Asked a person",
  })[value] || "";
}

function choiceLabels(field, entry) {
  const recorded = PRACTICE_V2_WORKFLOW?.recordedChoices(field, entry) || [entry?.[field]];
  return recorded.map(field === "assistance" ? assistanceLabel : blockerLabel).filter(Boolean);
}

function selectedChoices(group) {
  return [...(group?.querySelectorAll("input:checked") || [])].map((input) => input.value);
}

function setSelectedChoices(group, values) {
  if (!group) return;
  const labels = [];
  for (const input of group.querySelectorAll("input")) {
    input.checked = values.includes(input.value);
    if (input.checked) labels.push(input.parentElement.textContent.trim());
  }
  group.querySelector(".multi-select-button span").textContent = labels.join(labels.some((label) => label.includes(",")) ? "; " : ", ") || group.dataset.placeholder;
}

function handleMultiSelectInput(event) {
  const group = event.currentTarget;
  let chosen = PRACTICE_V2_WORKFLOW.resolveExclusiveChoice(selectedChoices(group), event.target.value);
  // Clearing every answer goes back to "I don't remember" in forms that offer it.
  if (!chosen.length && group.querySelector('input[value="unknown"]')) chosen = ["unknown"];
  setSelectedChoices(group, chosen);
}

function placeMultiSelectOptions(group) {
  const button = group.querySelector(".multi-select-button").getBoundingClientRect();
  const options = group.querySelector(".multi-select-options");
  const gap = 5;
  const edge = 8;
  const below = window.innerHeight - button.bottom - gap - edge;
  const above = button.top - gap - edge;
  options.style.width = `${button.width}px`;
  options.style.left = `${button.left}px`;
  options.style.maxHeight = "";
  const openAbove = options.offsetHeight > below && above > below;
  options.style.maxHeight = `${Math.max(120, Math.min(440, openAbove ? above : below))}px`;
  options.style.top = `${openAbove ? button.top - gap - options.offsetHeight : button.bottom + gap}px`;
}

function setUpMultiSelect(group) {
  const button = group.querySelector(".multi-select-button");
  const options = group.querySelector(".multi-select-options");
  const inputs = [...options.querySelectorAll("input")];
  const close = () => options.hidePopover();
  const place = () => placeMultiSelectOptions(group);
  const closeOnOutsideScroll = (event) => {
    if (!options.contains(event.target)) close();
  };
  group.addEventListener("input", (event) => {
    handleMultiSelectInput(event);
    // With a single answer, choosing it is all there is to do here.
    if (event.target.type === "radio") return close();
    // Longer answers can wrap and make the button taller.
    place();
  });
  options.addEventListener("toggle", (event) => {
    const open = event.newState === "open";
    if (open) {
      place();
      (inputs.find((input) => input.checked) || inputs[0]).focus({ preventScroll: true });
    }
    const change = open ? "addEventListener" : "removeEventListener";
    window[change]("scroll", closeOnOutsideScroll, true);
    window[change]("resize", close);
  });
  button.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    options.showPopover();
  });
  options.addEventListener("keydown", (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      const current = event.target.closest(".choice-row")?.querySelector("input") || event.target;
      const offered = inputs.filter((input) => !input.closest("[hidden]"));
      offered[(offered.indexOf(current) + step + offered.length) % offered.length].focus();
    } else if (event.key === "Tab" && !event.shiftKey && event.target.matches(".choice-row input")) {
      // Tab goes to the answer's example first.
      event.preventDefault();
      event.target.closest(".choice-row").querySelector(".term-tip").focus();
    } else if (event.key === "Enter" && !event.target.matches(".term-tip")) {
      // Enter in a checkbox would submit the form.
      event.preventDefault();
      close();
      button.focus();
    } else if (event.key === "Tab") {
      close();
      button.focus();
    }
  });
}

function blockerLabel(value) {
  return ({
    unknown: "Blocker not recorded",
    "no-start": "Finding an approach was hard",
    "wrong-approach": "Approach was wrong or too slow",
    "missing-trick": "Needed a trick",
    "plan-steps": "Working out the exact steps was hard",
    other: "Other blocker",
    "getting-started": "Getting-started blocker",
    recognition: "Pattern recognition blocker",
    strategy: "Strategy blocker",
    optimization: "Optimal solution not found",
    implementation: "Getting the code right was hard",
    "syntax-api": "Syntax/API blocker",
    "edge-cases": "Edge-case blocker",
    time: "Took too long or ran out of time",
    "time-management": "Time-management blocker",
    explanation: "Explanation blocker",
    none: "No blocker",
  })[value] || "";
}

function frictionLabel(value) {
  return ({
    unknown: "Friction not recorded",
    none: "No meaningful friction",
    optimization: "Optimization / efficiency friction",
    implementation: "Implementation friction",
    "syntax-api": "Syntax / API friction",
    "edge-cases": "Edge-case friction",
    explanation: "Explanation friction",
    "time-management": "Time-management friction",
    "hard-approach": "Finding the approach was hard",
    "hard-steps": "Working out the exact steps was hard",
    "hard-code": "Getting the code right was hard",
  })[value] || "";
}

function frictionLabels(entry) {
  return [frictionLabel(entry.friction), frictionLabel(entry.smallSlip)].filter(Boolean);
}

function solutionQualityLabel(value) {
  return ({
    expected: "Expected time/space approach",
    suboptimal: "Working but less efficient",
    unknown: "Efficiency not verified",
    "not-applicable": "No working solution",
  })[value] || "";
}

function practiceTaskTypeLabel(value) {
  return ({
    assessment: "Assessment",
    learn: "Coverage rep",
    repair: "Repair rep",
    retention: "Exact-title recall",
    "memory-check": "Memory check",
    transfer: "Transfer rep",
    mixed: "Mixed rep",
    mock: "Mock rep",
  })[value] || "";
}

async function openBackfillDialog(targetProblemId = "", returnTarget = "history", suggestedDate = "", importedResult = "") {
  if (problemMutationInFlight || blockTrackerMutationWhileSaving()) return;
  const fromCatalog = returnTarget === "catalog" || returnTarget === "import";
  const plan = fromCatalog ? BUILT_IN_CATALOG.match?.({ titleSlug: targetProblemId }) : null;
  if (fromCatalog && (!plan || isPracticeV2MidAttempt(plan))) return;
  let id = typeof targetProblemId === "string" && targetProblemId ? targetProblemId : els.problemId.value;
  const fromLibraryRow = fromCatalog || (typeof targetProblemId === "string" && Boolean(targetProblemId) && returnTarget === "library");

  if (!id && !fromLibraryRow) {
    setProblemDialogTab("problem");
    if (!els.problemForm.reportValidity()) return;
    const saved = await saveProblem({ preventDefault() {} }, { keepOpen: true });
    if (!saved) return;
    id = els.problemId.value;
  } else if (!fromLibraryRow && hasUnsavedProblemEditorChanges()) {
    const saveChanges = window.confirm("Save the problem edits before logging a past attempt?");
    if (saveChanges) {
      if (!els.problemForm.reportValidity()) {
        setProblemDialogTab("problem");
        els.problemForm.reportValidity();
        return;
      }
      const saved = await saveProblem({ preventDefault() {} }, { keepOpen: true });
      if (!saved) return;
    } else if (window.confirm("Discard the unsaved problem edits and continue?")) {
      els.problemDialog.close();
      problemDialogInitialValues = null;
    } else {
      return;
    }
  }

  const currentProblem = plan
    ? findProblemByPlan(plan) || { ...planToProblem(plan, "neetcode250"), catalogOnly: true }
    : problems.find((item) => item.id === id);
  if (!currentProblem) return;
  backfillReturnTarget = returnTarget === "import" ? "import" : fromLibraryRow ? "library" : "history";
  backfillTarget = currentProblem;
  backfillDraft = defaultBackfillDraft(currentProblem);
  if (suggestedDate) backfillDraft.date = suggestedDate;
  renderBackfillDialog(currentProblem);
  if (els.problemDialog?.open) els.problemDialog.close();
  if (importedResult) {
    els.backfillProblemContext.textContent = `${currentProblem.title} · ${importedResult} on LeetCode. How did it go for you? Details are optional.`;
  }
  els.backfillDialog.showModal();
  if (returnTarget === "import") els.backfillGrade.focus();
}

function currentBackfillProblem() {
  if (!backfillTarget) return null;
  if (backfillTarget.catalogOnly) return findProblemBySlug(backfillTarget.titleSlug) || backfillTarget;
  return problems.find((item) => item.id === backfillTarget.id);
}

function closeBackfillDialogAndReturn() {
  if (els.backfillDialog?.open) els.backfillDialog.close();
  const problem = currentBackfillProblem();
  const target = backfillReturnTarget;
  backfillTarget = null;
  backfillDraft = null;
  backfillReturnTarget = "history";
  if (!problem) return;
  if (target === "import") {
    returnToImportReflections();
  } else if (target === "history") {
    openDialog(problem.id);
    setProblemDialogTab("history");
  } else {
    const selector = problem.catalogOnly
      ? `[data-catalog-backfill="${CSS.escape(problem.titleSlug)}"]`
      : `[data-backfill="${CSS.escape(problem.id)}"]`;
    els.problemRows?.querySelector(selector)?.focus();
  }
}

async function saveBackfillAttempt(event) {
  event?.preventDefault();
  if (problemMutationInFlight || blockTrackerMutationWhileSaving()) return false;
  const targetProblem = currentBackfillProblem();
  if (!targetProblem) return false;
  if (backfillReturnTarget === "import") {
    setProblemMutationBusy(true);
    let active;
    try {
      active = await otherTabPracticing();
    } finally {
      setProblemMutationBusy(false);
    }
    if (!els.backfillDialog.open || targetProblem !== currentBackfillProblem() || blockTrackerMutationWhileSaving()) return false;
    if (active) {
      setBackfillError("Finish the rep in your other tab first, then refresh your saved history before logging this one.");
      return false;
    }
  }

  syncBackfillDraft();
  const draft = { ...defaultBackfillDraft(targetProblem), ...(backfillDraft || {}) };
  const date = normalizeDate(draft.date);
  const grade = draft.grade;
  if (!date) {
    els.backfillDate?.focus();
    return setBackfillError("Choose a valid attempt date.") || false;
  }
  if (parseIsoDate(date) > dateOnly(new Date())) {
    els.backfillDate?.focus();
    return setBackfillError("Past attempts cannot be in the future.") || false;
  }
  if (!isProperGrade(grade)) {
    els.backfillGrade?.focus();
    return setBackfillError("Choose a real grade before saving.") || false;
  }

  const sameDayGrade = (targetProblem.reviewHistory || []).find((entry) => (
    isProperGrade(entry.grade) && normalizeDate(entry.date || entry.occurredAt || entry.completedAt) === date
  ));
  if (sameDayGrade) {
    els.backfillDate?.focus();
    return setBackfillError("A graded attempt already exists on that date. Pick another date or delete it first.") || false;
  }

  if (draft.elapsedMinutes !== "") {
    const mins = Number(draft.elapsedMinutes);
    if (!Number.isFinite(mins) || mins < 0.1 || mins > 180) {
      els.backfillElapsed?.focus();
      return setBackfillError("Enter 0.1-180 minutes, or leave blank if untimed.") || false;
    }
  }
  const reflectionDraft = {
    shared: {
      elapsedMinutes: draft.timeTracked ? draft.elapsedMinutes : "",
      timeTracked: draft.timeTracked,
      note: draft.note,
      complexityStatus: draft.complexityStatus,
      complexityKnown: draft.complexityStatus === "explained",
      solutionQuality: draft.solutionQuality,
      approachTier: draft.approachTier,
      ladderTierKey: draft.ladderTierKey,
      approachTitle: draft.approachTitle,
      timeComplexity: draft.timeComplexity,
      spaceComplexity: draft.spaceComplexity,
    },
    approach: {
      approachTier: draft.approachTier,
      ladderTierKey: draft.ladderTierKey,
      approachTitle: draft.approachTitle,
      timeComplexity: draft.timeComplexity,
      spaceComplexity: draft.spaceComplexity,
    },
    independent: PRACTICE_V2_WORKFLOW.frictionFields(draft.friction, draft.slip),
    nonIndependent: {
      ...PRACTICE_V2_WORKFLOW.multiChoiceFields("assistance", draft.assistance),
      ...PRACTICE_V2_WORKFLOW.multiChoiceFields("blocker", draft.blocker),
    },
  };
  const validation = PRACTICE_V2_WORKFLOW.validateReflection({
    grade,
    draft: reflectionDraft,
    lockedTimeBoxMinutes: null,
    historical: true,
    requireTiming: false,
    interviewTargetMinutes: targetMinutes(targetProblem.difficulty),
  });
  if (!validation.ok) {
    if (validation.errors?.note) els.backfillNote?.focus();
    return setBackfillError(Object.values(validation.errors || {}).join(" ") || "Check the past attempt details.") || false;
  }

  const stateBeforeMutation = captureTrackerMutationState();
  const problem = targetProblem.catalogOnly
    ? addProblemFromPlan(BUILT_IN_CATALOG.match({ titleSlug: targetProblem.titleSlug }), { status: "todo" })
    : targetProblem;
  const now = new Date().toISOString();
  const scheduledReview = shouldUseCurrentScheduleForBackfill(problem, date) ? problem.nextReview || "" : "";
  const entry = {
    ...validation.metadata,
    gradingVersion: STATE_V5.GRADING_VERSION,
    date,
    recordedAt: now,
    createdAt: now,
    grade,
    backfilled: true,
    backfillSource: "manual",
    id: crypto.randomUUID(),
    scheduledReview,
    attemptType: inferBackfillAttemptType(problem, { date, scheduledReview }),
    attemptContext: "backfill",
  };
  const updatedApproaches = grade !== "red"
    ? upsertProblemApproachEntry(problem, {
        ladderTierKey: entry.ladderTierKey,
        tier: entry.approachTier,
        title: entry.approachTitle,
        timeComplexity: entry.timeComplexity,
        spaceComplexity: entry.spaceComplexity,
        solutionQuality: entry.solutionQuality,
        now,
      })
    : (Array.isArray(problem.approaches) ? problem.approaches : []);
  const latestApp = updatedApproaches.at(-1);
  const updatedSolution = latestApp && (!problem.solution?.approach || entry.approachTitle)
    ? {
        ...problem.solution,
        approach: latestApp.title || problem.solution?.approach || "",
        timeComplexity: latestApp.timeComplexity || problem.solution?.timeComplexity || "",
        spaceComplexity: latestApp.spaceComplexity || problem.solution?.spaceComplexity || "",
      }
    : problem.solution;

  setProblemMutationBusy(true, "Adding...");
  let nextProblem = rebuildProblemFromHistory({
    ...problem,
    approaches: updatedApproaches,
    solution: updatedSolution,
    reviewHistory: [...(problem.reviewHistory || []), entry],
    updatedAt: now,
  });
  const latestProperEntry = [...(nextProblem.reviewHistory || [])].reverse().find((item) => isProperGrade(item.grade));
  if (latestProperEntry?.id === entry.id) {
    nextProblem = applyMasteryStatus({
      ...nextProblem,
      complexityKnown: entry.complexityStatus === "not-checked"
        ? Boolean(nextProblem.complexityKnown || entry.complexityKnown)
        : Boolean(entry.complexityKnown),
    });
  }

  problems = problems.map((item) => (item.id === problem.id ? nextProblem : item));
  const graduationMessage = maybeGraduateRecoveryProblem(nextProblem);
  sessions = refreshBackfillSessionsForProblem(nextProblem);
  lastGradeUndo = null;
  clearPostGradeNote();

  const saveResult = await persist();
  if (!saveResult.ok) {
    const errorMessage = saveResult.conflict
      ? "Another tab or device saved newer data. Reload before adding this backfill."
      : saveFailureText(saveResult, "The backfill could not be saved. Your entry is still in the form so you can try again.");
    restoreTrackerMutationState(stateBeforeMutation);
    setProblemMutationBusy(false);
    renderBackfillDialog(targetProblem);
    setBackfillError(errorMessage);
    alert(errorMessage);
    return false;
  }

  setProblemMutationBusy(false);
  const returnTo = backfillReturnTarget;
  els.backfillDialog.close();
  backfillTarget = null;
  backfillDraft = null;
  backfillReturnTarget = "history";
  render();
  const statusText = [
    returnTo === "import"
      ? `Logged ${nextProblem.title} on ${formatDate(date)}: ${els.backfillGrade.selectedOptions[0].text}.`
      : `Backfilled ${gradedEntryLabel(entry).toLowerCase()} for ${nextProblem.title} on ${formatDate(date)}.`,
    graduationMessage,
  ].filter(Boolean).join(" ");
  if (els.gradeResult) els.gradeResult.textContent = statusText;
  setLibraryActionStatus(statusText);
  if (returnTo === "import") {
    returnToImportReflections(`${statusText} ${importedReviewText(nextProblem)}`);
  } else if (returnTo === "history") {
    openDialog(nextProblem.id);
    setProblemDialogTab("history");
    setProblemDialogStatus(statusText);
  } else {
    els.problemRows?.querySelector(`[data-backfill="${CSS.escape(nextProblem.id)}"]`)?.focus();
  }
  return true;
}

function importedReviewText(problem) {
  const dates = currentV4DueDates();
  const entry = dates === V4_SCHEDULE_UNAVAILABLE ? null : dates?.[problem.id];
  if (entry?.retired) return "No review needed.";
  if (!entry?.dueDate || entry.deferredUntil) return "";
  return isReviewDue(entry.dueDate) ? "Review is due now." : `Next review: ${formatDate(entry.dueDate)}.`;
}

async function deleteHistoryEntry(entryKey) {
  if (problemMutationInFlight || blockTrackerMutationWhileSaving()) return;
  const id = els.problemId.value;
  const problem = problems.find((item) => item.id === id);
  if (!problem || !entryKey) return;

  const entry = (problem.reviewHistory || []).find((item) => historyEntryKey(item) === entryKey);
  if (!entry || !isProperGrade(entry.grade)) return;

  if (!window.confirm(`Delete the attempt from ${formatDate(entry.date)} (${gradedEntryLabel(entry).toLowerCase()})?`)) {
    return;
  }

  const stateBeforeMutation = captureTrackerMutationState();
  setProblemMutationBusy(true, "Saving...");

  const nextProblem = rebuildProblemFromHistory({
    ...problem,
    reviewHistory: (problem.reviewHistory || []).filter((item) => historyEntryKey(item) !== entryKey),
    updatedAt: new Date().toISOString(),
  });

  problems = problems.map((item) => (item.id === id ? nextProblem : item));
  recoveryProblemIds = normalizeRecoveryProblemIds(recoveryProblemIds);
  const historyDate = STATE_V5?.normalizeIsoDate || normalizeDate;
  const deletedDate = historyDate(entry.date || entry.occurredAt || entry.createdAt);
  const matchesDeletedDay = (item) => Boolean(deletedDate) && item.grade === entry.grade &&
    historyDate(item.date || item.occurredAt || item.createdAt) === deletedDate;
  const hasSameDayGrade = nextProblem.reviewHistory.some(matchesDeletedDay);
  sessions = sessions.filter((session) => {
    if (session.problemId !== id) return true;
    if (session.historyEntryId) return session.historyEntryId !== entry.id;
    return hasSameDayGrade || !matchesDeletedDay(session);
  });
  sessions = refreshBackfillSessionsForProblem(nextProblem);
  if ((entry.attemptContext === "cold" || entry.coldStart) && isSeenUnverified(nextProblem)) {
    coldPracticeProblemId = nextProblem.id;
    activeAttempt = { type: "cold", problemId: nextProblem.id, title: nextProblem.title };
    persistColdWorkflowSession();
  }
  lastGradeUndo = null;
  clearPostGradeNote();

  const saveResult = await persist();
  if (!saveResult.ok) {
    const errorMessage = saveResult.conflict
      ? "Another tab or device saved newer data. Reload before deleting this history entry."
      : saveFailureText(saveResult, "The history entry could not be deleted because the save failed.");
    restoreTrackerMutationState(stateBeforeMutation);
    setProblemMutationBusy(false);
    renderReviewSummary(problem);
    renderHistoryTab(problem);
    setProblemDialogStatus(errorMessage);
    alert(errorMessage);
    return;
  }

  setProblemMutationBusy(false);
  render();
  renderReviewSummary(nextProblem);
  els.statusInput.value = nextProblem.status;
  els.reviewInput.value = nextProblem.nextReview;
  els.completionInput.value = nextProblem.completionCount;
  renderHistoryTab(nextProblem);
  const deletedMessage = `Deleted history entry for ${nextProblem.title}.`;
  if (els.gradeResult) els.gradeResult.textContent = deletedMessage;
  setProblemDialogStatus(deletedMessage);
  setLibraryActionStatus(deletedMessage);
}

function historyEntryKey(entry) {
  if (entry.id) return entry.id;
  return [
    entry.date || "",
    entry.grade || "",
    entry.previousStage ?? "",
    entry.newStage ?? "",
    entry.nextReview || "",
    entry.note || "",
  ].join("|");
}

function compareHistoryEntriesChronologically(a, b) {
  const aDate = normalizeDate(a?.date || a?.occurredAt || a?.completedAt || a?.createdAt);
  const bDate = normalizeDate(b?.date || b?.occurredAt || b?.completedAt || b?.createdAt);
  const dateDifference = dateValue(aDate) - dateValue(bDate);
  if (dateDifference) return dateDifference;

  // Date-only imported rows are historical context, so place them before real
  // grades on the same day instead of letting array order change replay state.
  const kindDifference = historyEntrySortGroup(a) - historyEntrySortGroup(b);
  if (kindDifference) return kindDifference;

  const timestampDifference = historyEntryOrderTimestamp(a, aDate) - historyEntryOrderTimestamp(b, bDate);
  if (timestampDifference) return timestampDifference;

  return historyEntryKey(a).localeCompare(historyEntryKey(b));
}

function compareHistoryEntriesNewestFirst(a, b) {
  return compareHistoryEntriesChronologically(b, a);
}

function historyEntrySortGroup(entry) {
  return isProperGrade(entry?.grade) || entry?.kind === "familiarity" ? 1 : 0;
}

function historyEntryOrderTimestamp(entry, normalizedDate = "") {
  const timestamp = PRACTICE_V2_ENGINE.attemptOccurrenceTimestamp(entry);
  return Number.isFinite(timestamp) ? timestamp : dateValue(normalizedDate);
}

function renderLearningSignalTags(tags = []) {
  const cleanTags = Array.isArray(tags) ? tags.filter((tag) => LEARNING_SIGNAL_KEYS.includes(tag)) : [];
  if (cleanTags.length === 0) return "";
  return `
    <div class="history-tags" aria-label="Learning signals">
      ${cleanTags.map((tag) => `<span>${escapeHtml(learningSignalLabel(tag))}</span>`).join("")}
    </div>
  `;
}

function learningSignalLabel(tag) {
  return LEARNING_SIGNAL_LABELS[tag] || tag;
}

function rebuildProblemFromHistory(problem) {
  const sortedHistory = [...(problem.reviewHistory || [])].sort(compareHistoryEntriesChronologically);
  const attempts = sortedHistory.filter((entry) => isProperGrade(entry.grade) || entry.grade === "imported");
  const latestContextEntry = attempts.findLast((entry) => entry.grade === "imported");
  let stage = 0;
  let greenStreak = 0;
  let scheduledReview = "";
  let lastProperEntry = null;
  let hasSeenImportedContext = false;
  let hasReplayedProperGrade = false;

  const replayedHistory = sortedHistory.map((entry) => {
    if (!isProperGrade(entry.grade)) {
      if (entry.grade === "imported") hasSeenImportedContext = true;
      return entry;
    }

    if (entry.baselinePreserved && hasReplayedProperGrade) {
      lastProperEntry = {
        ...entry,
        previousStage: stage,
        newStage: stage,
        intervalDays: STAGES[stage].intervalDays,
        nextReview: scheduledReview,
      };
      return lastProperEntry;
    }

    const coldStart = !hasReplayedProperGrade && hasSeenImportedContext;
    const effectiveScheduledReview = coldStart
      ? ""
      : hasReplayedProperGrade
        ? scheduledReview
        : entry.scheduledReview || scheduledReview;
    const consecutiveRedRepair = Boolean(
      entry.grade === "red" &&
      lastProperEntry?.grade === "red" &&
      normalizeDate(lastProperEntry.date || lastProperEntry.occurredAt) &&
      (parseIsoDate(entry.date) - parseIsoDate(normalizeDate(lastProperEntry.date || lastProperEntry.occurredAt))) <= 3 * 86400000
    );
    const transition = getGradeTransition({
      grade: entry.grade,
      currentStage: stage,
      currentGreenStreak: greenStreak,
      scheduledReview: effectiveScheduledReview,
      attemptDate: entry.date,
      coldStart,
      solutionQuality: entry.solutionQuality,
      approachTier: entry.approachTier,
      consecutiveRedRepair,
      solvedAlone: STATE_V5.isSoloYellow(entry),
    });

    stage = transition.newStage;
    greenStreak = transition.greenStreak;
    scheduledReview = transition.nextReview;
    hasReplayedProperGrade = true;
    const attemptContext = coldStart
      ? entry.backfilled
        ? "backfill-calibration"
        : "cold"
      : entry.attemptContext || "";
    lastProperEntry = {
      ...entry,
      attemptContext,
      scheduledReview: effectiveScheduledReview,
      previousStage: transition.previousStage,
      newStage: transition.newStage,
      wasOverdue: transition.daysOverdue > 0,
      daysOverdue: transition.daysOverdue,
      heldForEarly: transition.heldForEarly,
      heldForOverdue: transition.heldForOverdue,
      coldStart: transition.coldStart,
      intervalDays: transition.intervalDays,
      nextReview: transition.nextReview,
    };
    return lastProperEntry;
  });

  const normalized = normalizeProblem({
    ...problem,
    status: lastProperEntry || latestContextEntry ? "review" : "todo",
    firstAttemptAt: attempts[0]?.date || "",
    reviewHistory: replayedHistory,
    completionCount: attempts.length,
    stage,
    greenStreak,
    lastReviewedAt: lastProperEntry?.date || latestContextEntry?.date || "",
    lastGrade: lastProperEntry?.grade || latestContextEntry?.grade || "",
    nextReview: lastProperEntry?.nextReview || "",
    currentIntervalDays: STAGES[stage].intervalDays,
    solvedAt: replayedHistory.find((entry) => entry.grade === "green")?.date || (latestContextEntry ? problem.solvedAt : ""),
    updatedAt: new Date().toISOString(),
  });

  const withoutUntrustedSchedule = isSeenUnverified(normalized)
    ? { ...normalized, nextReview: "" }
    : normalized;
  return applyMasteryStatus(withoutUntrustedSchedule);
}

function shouldUseCurrentScheduleForBackfill(problem, date) {
  if (!problem.nextReview) return false;

  const latestProperDate = (problem.reviewHistory || [])
    .filter((entry) => isProperGrade(entry.grade))
    .map((entry) => normalizeDate(entry.date))
    .filter(Boolean)
    .sort((a, b) => dateValue(b) - dateValue(a))[0];

  return !latestProperDate || dateValue(date) >= dateValue(latestProperDate);
}

function inferBackfillAttemptType(problem, entryOrDate) {
  const date = typeof entryOrDate === "string" ? entryOrDate : normalizeDate(entryOrDate?.date);
  if (typeof entryOrDate === "object" && entryOrDate?.scheduledReview) return "review";

  const history = Array.isArray(problem.reviewHistory) ? problem.reviewHistory : [];
  const hasEarlierHistory = history.some((entry) => {
    const entryDate = normalizeDate(entry.date);
    return entryDate && dateValue(entryDate) < dateValue(date);
  });
  if (hasEarlierHistory) return "review";

  const firstAttemptAt = normalizeDate(problem.firstAttemptAt);
  if (firstAttemptAt && dateValue(firstAttemptAt) < dateValue(date)) return "review";

  return "new";
}

function upsertSession(session) {
  const nextSessions = sessions.filter((item) => {
    if (session.historyEntryId && item.historyEntryId) return item.historyEntryId !== session.historyEntryId;
    return !(item.backfilled && item.problemId === session.problemId && item.date === session.date && item.grade === session.grade);
  });

  return [session, ...nextSessions]
    .sort((a, b) => dateValue(b.date) - dateValue(a.date));
}

function renderReviewSummary(problem) {
  renderProblemDialogTerminology(problem);
  if (isFeatureEnabled("practiceV2")) {
    renderPracticeV2ProblemEvidence(problem);
    return;
  }

  if (problem && isSeenUnverified(problem)) {
    const unverifiedCopy = isFeatureEnabled("practiceV2")
      ? "The adaptive plan will schedule an assessment when it is the strongest next rep. Imported history does not schedule reviews."
      : "Use Practice now in the Library to set an honest cold baseline. Imported history does not schedule reviews.";
    els.reviewSummaryStats.innerHTML = `
      <div class="summary-empty summary-unverified">
        <strong>Seen before; current recall unverified</strong>
        <span>${unverifiedCopy}</span>
      </div>
    `;
    els.masteryBlockers.innerHTML = "";
    return;
  }
  if (!problem || !isAttempted(problem)) {
    els.reviewSummaryStats.innerHTML = `
      <div class="summary-empty">
        <strong>Not in the review loop yet</strong>
        <span>Grade this problem to start attempts, stages, and review timing.</span>
      </div>
    `;
    els.masteryBlockers.innerHTML = "";
    return;
  }

  const stage = clampStage(problem.stage);
  const intervalDays = STAGES[stage].intervalDays;
  const stats = [
    ["Status", statusLabel(problem.status)],
    ["Stage", stageName(stage)],
    ["Next review", reviewTimingLabel(problem.nextReview)],
    ["Attempts", Number(problem.completionCount || 0)],
    ["Green streak", Number(problem.greenStreak || 0)],
    ["Next interval", `${intervalDays} ${intervalDays === 1 ? "day" : "days"}`],
  ];

  els.reviewSummaryStats.innerHTML = stats
    .map(([label, value]) => `
      <div class="summary-stat">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(value)}</strong>
      </div>
    `)
    .join("");
  renderMasteryBlockers(problem);
}

function renderProblemDialogTerminology(problem) {
  const isV2 = isFeatureEnabled("practiceV2");
  const isCatalogProblem = Boolean(problem && BUILT_IN_CATALOG.match?.(problem));
  document.querySelector("#problemTabPanel").classList.toggle("is-catalog-problem", isCatalogProblem);
  const problemPanel = document.querySelector("#problemTabPanel");
  const notesField = document.querySelector("#problemNotesField");
  if (problemPanel && notesField) problemPanel.insertBefore(notesField, isCatalogProblem ? problemPanel.firstElementChild : null);
  els.titleInput.readOnly = isCatalogProblem;
  els.urlInput.readOnly = isCatalogProblem;
  els.difficultyInput.disabled = isCatalogProblem;
  els.topicInput.disabled = isCatalogProblem;
  if (els.reviewSummary) {
    els.reviewSummary.setAttribute("aria-label", isV2 ? "Progress" : "Review summary");
    els.reviewSummary.classList.toggle("evidence-summary", isV2);
  }
  if (els.reviewSummaryLabel) els.reviewSummaryLabel.textContent = isV2 ? "Progress" : "Review Summary";
  for (const [field, control] of [
    [els.statusField, els.statusInput],
    [els.completionField, els.completionInput],
    [els.reviewField, els.reviewInput],
    [els.problemComplexityField, els.complexityInput],
  ]) {
    field.hidden = isV2;
    control.disabled = isV2;
  }
  if (els.reviewInputLabel) els.reviewInputLabel.textContent = isV2 ? "Exact-title review date" : "Next review";
}

function renderPracticeV2ProblemEvidence(problem) {
  if (!problem) {
    els.reviewSummaryStats.innerHTML = `
      <div class="summary-empty">
        <strong>No evidence yet</strong>
        <span>Save the problem, then complete an honest rep when the adaptive plan selects it.</span>
      </div>
    `;
    renderEvidenceGuidance({ problem: null, evidence: null, latest: null, skill: null });
    return;
  }

  const evidence = getProblemEvidenceSummary(problem);
  const latest = latestProperGradeEntry(problem);
  const usesV4 = isFeatureEnabled("recommendationV4");
  const exactReview = usesV4 ? v4ReviewSummary(problem) : getExactReviewSummary(problem);
  const skillId = PRACTICE_V2_ENGINE?.skillIdFor(problem.topic);
  const skill = buildMemoryEvidenceModel().skills.find((item) => item.id === skillId) || null;
  const elapsed = latest?.durationMinutes || latest?.elapsedMinutes;
  const support = latest
    ? latest.grade === "green"
      ? frictionLabels(latest).join(" · ") || assistanceLabel(latest.assistance) || "No meaningful friction"
      : [...choiceLabels("assistance", latest), ...choiceLabels("blocker", latest)].join(" · ") || "Not recorded"
    : "Not recorded";
  const latestOutcome = latest
    ? latest.grade === "red"
      ? "Could not solve"
      : isIndependentHistoryEntry(latest)
        ? "Solved independently"
        : "Solved with help or friction"
    : isAttempted(problem)
      ? "Historical context only"
      : "No honest result";
  const stats = [
    ["Status", `${evidence.label}${evidence.stale && !usesV4 ? " · last checked over 30 days ago" : ""}`],
    ["Last tried", latest?.date ? formatDate(latest.date) : "Not yet"],
    ["Latest result", latestOutcome],
    ["Approach efficiency", latest && latest.grade !== "red" ? solutionQualityLabel(latest.solutionQuality) || "Not recorded" : "Not applicable"],
    ["Help / friction", support],
    ["Stopwatch", elapsed ? `${elapsed} min` : "Not recorded"],
    ["Next review of this problem", `${exactReview.label} · ${exactReview.detail.replace(" · same-title recall", "")}`],
  ];

  const renderStat = ([label, value]) => `
    <div class="summary-stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
  els.reviewSummaryStats.innerHTML = `
    <div class="evidence-more-stats">${stats.slice(3, -1).map(renderStat).join("")}</div>`;
  renderEvidenceGuidance({ problem, evidence, latest, skill });
}

function renderEvidenceGuidance({ problem, evidence, latest, skill }) {
  const next = [];
  if (!problem || (!latest && !isAttempted(problem))) {
    next.push("Try this problem and record the result");
  } else if (!latest) {
    next.push("Try this problem to check recall");
  } else {
    if (evidence?.stale && !isFeatureEnabled("recommendationV4")) next.push("Practice this problem again");
    if (latest.grade === "red") next.push("Repair the main blocker");
    if (latest.grade !== "red" && !isIndependentHistoryEntry(latest)) next.push("Solve it cleanly on your own");
    if (STATE_V5.isSoloYellow(latest)) next.push("Solve it within the target time");
    if (latest.solutionQuality === "suboptimal") next.push("Improve time or auxiliary space");
    if (latest.solutionQuality === "unknown") next.push("Check your approach efficiency");
    if (skill?.independent && !skill.transferSupported) next.push(`Solve a ${skill.label} problem that Practice picks to test transfer`);
  }

  if (next.length === 0 && skill?.transferSupported) {
    els.masteryBlockers.innerHTML = `<p class="mastery-ready">Transfer-supported evidence is current for this skill.</p>`;
    return;
  }

  els.masteryBlockers.innerHTML = `
    <span>Next step</span>
    <div>${next.map((item) => `<span class="blocker-pill">${escapeHtml(item)}</span>`).join("")}</div>
  `;
}

function renderMasteryBlockers(problem) {
  if (isMastered(problem)) {
    els.masteryBlockers.innerHTML = `<p class="mastery-ready">Mastered. Keep long-interval maintenance honest.</p>`;
    return;
  }

  const blockers = getMasteryBlockers(problem);
  els.masteryBlockers.innerHTML = `
    <span>Mastery blockers</span>
    <div>
      ${
        blockers.length
          ? blockers.map((blocker) => `<span class="blocker-pill">${escapeHtml(blocker)}</span>`).join("")
          : `<span class="mastery-ready">Eligible for mastery after save.</span>`
      }
    </div>
  `;
}

function getMasteryBlockers(problem) {
  const blockers = [];
  const attempts = Number(problem.completionCount || 0);
  const threshold = MASTERY_ATTEMPT_THRESHOLDS[problem.difficulty] || MASTERY_ATTEMPT_THRESHOLDS.Medium;
  const recent = (problem.reviewHistory || []).slice(-3);
  const hasRecentRed = recent.some((entry) => entry.grade === "red");
  const firstAttemptAt = problem.firstAttemptAt || problem.reviewHistory?.[0]?.date || "";
  const daysSinceFirstAttempt = firstAttemptAt
    ? Math.floor((dateOnly(new Date()) - parseIsoDate(firstAttemptAt)) / 86400000)
    : 0;

  if (attempts < threshold) blockers.push(`${threshold - attempts} more ${threshold - attempts === 1 ? "attempt" : "attempts"}`);
  if (Number(problem.greenStreak || 0) < 2) blockers.push("2 clean-solve streak");
  if (clampStage(problem.stage) < 4) blockers.push("Durable stage");
  if (daysSinceFirstAttempt < 14) blockers.push(`${14 - daysSinceFirstAttempt} more days since first attempt`);
  if (hasRecentRed) blockers.push("no recent missed solves");
  if (!problem.complexityKnown) blockers.push("complexity checkbox");
  return blockers;
}

async function saveProblem(event, { keepOpen = false } = {}) {
  event?.preventDefault();
  if (problemMutationInFlight || blockTrackerMutationWhileSaving()) return false;
  const id = els.problemId.value || crypto.randomUUID();
  const existing = problems.find((problem) => problem.id === id);
  const isCatalogProblem = Boolean(existing && BUILT_IN_CATALOG.match?.(existing));
  const isV2 = isFeatureEnabled("practiceV2");
  const rawTitle = isCatalogProblem ? existing.title : els.titleInput.value.trim();
  const rawUrl = isCatalogProblem ? existing.url || "" : els.urlInput.value.trim();
  const safeInputUrl = safeUrl(rawUrl);
  if (!rawTitle) {
    setProblemDialogTab("problem");
    setProblemDialogStatus("Enter a problem title before saving.");
    els.titleInput.focus();
    return false;
  }
  if (rawUrl && !safeInputUrl) {
    setProblemDialogTab("problem");
    setProblemDialogStatus("Enter a valid http:// or https:// problem URL, or leave URL blank.");
    els.urlInput.focus();
    return false;
  }
  const title = rawTitle;
  const url = safeInputUrl;
  const titleSlug = existing?.titleSlug || slugFromUrl(url) || slugifyTitle(title);
  if (!existing) {
    const duplicate = findProblemBySlug(titleSlug) || findProblemByTitle(title);
    if (duplicate) {
      setProblemMutationBusy(false);
      setProblemDialogTab("problem");
      setProblemDialogStatus(`${duplicate.title} is already in your Library. Open that row to edit or log attempts.`);
      return false;
    }
  }
  const stateBeforeMutation = captureTrackerMutationState();
  setProblemMutationBusy(true);
  const status = isV2 ? existing?.status || "todo" : els.statusInput.value;
  const now = new Date().toISOString();

  const solutionTier = els.solutionTierInput?.value || "interview-optimal";
  const solutionApproach = els.solutionApproachInput.value.trim();
  const timeComplexity = els.timeComplexityInput.value.trim();
  const spaceComplexity = els.spaceComplexityInput.value.trim();
  const solutionExplanation = els.solutionExplanationInput.value.trim();
  const initialSol = problemDialogInitialValues?.solution || null;
  const solutionChanged = !existing || !initialSol || (
    initialSol.tier !== solutionTier ||
    initialSol.approach !== solutionApproach ||
    initialSol.timeComplexity !== timeComplexity ||
    initialSol.spaceComplexity !== spaceComplexity ||
    initialSol.explanation !== solutionExplanation
  );
  const updatedApproaches = (solutionChanged && (solutionApproach || timeComplexity || spaceComplexity || solutionExplanation))
    ? upsertProblemApproachEntry(existing || { id }, {
        tier: solutionTier,
        title: solutionApproach || approachTierLabel(solutionTier),
        timeComplexity,
        spaceComplexity,
        explanation: solutionExplanation,
        now,
      })
    : (existing?.approaches || []);

  const next = normalizeProblem({
    ...existing,
    id,
    title,
    titleSlug,
    url,
    status,
    difficulty: isCatalogProblem ? existing.difficulty : els.difficultyInput.value,
    topic: isCatalogProblem ? existing.topic : els.topicInput.value.trim(),
    nextReview: isV2 ? existing?.nextReview || "" : els.reviewInput.value,
    completionCount: isV2 ? existing?.completionCount ?? 0 : Number(els.completionInput.value || 0),
    complexityKnown: isV2 ? Boolean(existing?.complexityKnown) : els.complexityInput.checked,
    notes: els.notesInput.value.trim(),
    approaches: updatedApproaches,
    solution: {
      approach: solutionApproach,
      timeComplexity,
      spaceComplexity,
      explanation: solutionExplanation,
    },
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    source: existing?.source || "manual",
    solvedAt: existing?.solvedAt || "",
  });
  if (isV2 && existing) {
    next.status = existing.status;
    next.masteredAt = existing.masteredAt;
    next.solvedAt = existing.solvedAt;
  }
  next.listMemberships = mergeMemberships(next.listMemberships, getBuiltInMemberships(next.titleSlug, next.title));

  problems = existing
    ? problems.map((problem) => (problem.id === id ? next : problem))
    : [next, ...problems];
  recoveryProblemIds = normalizeRecoveryProblemIds(recoveryProblemIds);
  sessions = refreshBackfillSessionsForProblem(next);

  const saveResult = await persist();
  if (!saveResult.ok) {
    const errorMessage = saveResult.conflict
      ? "Another tab or device saved newer data. Reload before saving this problem."
      : saveFailureText(saveResult, "This problem could not be saved. The editor is still open so you can try again.");
    restoreTrackerMutationState(stateBeforeMutation);
    setProblemMutationBusy(false);
    setProblemDialogStatus(errorMessage);
    alert(errorMessage);
    return false;
  }

  setProblemMutationBusy(false);
  setProblemDialogStatus("");
  render();
  setLibraryActionStatus(`${existing ? "Updated" : "Added"} ${next.title}.`);
  if (keepOpen) {
    els.problemId.value = next.id;
    problemDialogShown = next;
    setProblemDialogTitle(next);
    renderProblemDialogIntro();
    els.deleteBtn.style.visibility = "visible";
    renderReviewSummary(next);
    renderApproachesAndGoalsTab(next);
    renderHistoryTab(next);
    problemDialogInitialValues = captureProblemEditorValues();
    syncProblemDialogFooter();
  } else {
    els.problemDialog.close();
    problemDialogInitialValues = null;
  }
  return true;
}

async function deleteCurrentProblem() {
  if (problemMutationInFlight || blockTrackerMutationWhileSaving()) return;
  const id = els.problemId.value;
  const problem = problems.find((item) => item.id === id);
  if (!problem) return;
  if (!window.confirm(`Delete ${problem.title}? This removes its saved history too.`)) return;
  const stateBeforeMutation = captureTrackerMutationState();
  setProblemMutationBusy(true, "Deleting...");
  problems = problems.filter((problem) => problem.id !== id);
  practiceGoals = (practiceGoals || []).filter((goal) => goal.problemId !== id);
  recoveryProblemIds = recoveryProblemIds.filter((problemId) => problemId !== id);
  sessions = sessions.filter((session) => session.problemId !== id);
  if (coldPracticeProblemId === id || coldGradeDraft?.problemId === id || activeAttempt?.problemId === id) {
    clearColdWorkflowSession();
    clearPostGradeNote();
  }
  if (practiceV2Runtime?.recommendation?.public?.problemId === id) {
    practiceV2Runtime = PRACTICE_V2_WORKFLOW?.createRuntime({
      capacityMinutes: practiceV2Runtime.capacityMinutes,
      expectedRevision: currentRevision,
    }) || null;
    practiceV2Queue = null;
    persistPracticeV2Runtime();
  }
  const saveResult = await persist();
  if (!saveResult.ok) {
    const errorMessage = saveResult.conflict
      ? "Another tab or device saved newer data. Reload before deleting this problem."
      : saveFailureText(saveResult, "This problem could not be deleted because the save failed.");
    restoreTrackerMutationState(stateBeforeMutation);
    setProblemMutationBusy(false);
    setProblemDialogStatus(errorMessage);
    alert(errorMessage);
    return;
  }

  setProblemMutationBusy(false);
  render();
  setLibraryActionStatus(`Deleted ${problem.title}.`);
  els.problemDialog.close();
}

function addProblemFromPlan(planProblem, options = {}) {
  const now = new Date().toISOString();
  const memberships = mergeMemberships(
    planProblem.listMemberships || [],
    getBuiltInMemberships(planProblem.slug || planProblem.titleSlug, planProblem.title),
  );
  const problem = normalizeProblem({
    ...planProblem,
    id: crypto.randomUUID(),
    status: options.status === "todo" ? "todo" : "solving",
    nextReview: "",
    completionCount: 0,
    stage: 0,
    greenStreak: 0,
    complexityKnown: false,
    reviewHistory: [],
    listMemberships: memberships,
    createdAt: now,
    updatedAt: now,
    source: planProblem.source || "study-list",
  });
  problems = [problem, ...problems];
  return problem;
}

function planToProblem(planProblem, membership = "blind75") {
  const titleSlug = planProblem.slug || planProblem.titleSlug || slugifyTitle(planProblem.title);
  return normalizeProblem({
    id: `planned-${membership}-${canonicalSlug(titleSlug)}`,
    title: planProblem.title,
    titleSlug,
    url: planProblem.url || leetcodeUrl(titleSlug),
    status: "todo",
    difficulty: planProblem.difficulty,
    topic: planProblem.topic,
    notes: "",
    nextReview: "",
    completionCount: 0,
    stage: 0,
    greenStreak: 0,
    complexityKnown: false,
    reviewHistory: [],
    listMemberships: mergeMemberships(
      planProblem.listMemberships || [membership],
      getBuiltInMemberships(planProblem.slug || planProblem.titleSlug, planProblem.title),
    ),
    source: membership,
  });
}

function downloadFile(blob, filename) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

function exportJson() {
  const payload = buildTrackerStatePayload({
    exportedAt: new Date().toISOString(),
    revision: currentRevision,
  });
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  downloadFile(blob, "dsa-anti-forgetting-tracker.json");
}

function canDownloadLocalTracker() {
  return appEnv.authRequired && appEnv.localTrackerDownloadEnabled && isHostedAllowed && Boolean(currentUser) && !sessionChanged;
}

async function downloadLocalTracker() {
  if (!authoritativeStateLoaded || !canDownloadLocalTracker() || els.localTrackerDownloadBtn.disabled) return;
  els.localTrackerDownloadBtn.disabled = true;
  els.localTrackerDownloadStatus.hidden = false;
  els.localTrackerDownloadStatus.textContent = "Preparing download…";
  try {
    const response = await trackerFetch(API_LOCAL_TRACKER_DOWNLOAD_URL, { cache: "no-store" });
    if (!response.ok) throw new Error("Download unavailable");
    const archive = await response.blob();
    if (sessionChanged) return;
    downloadFile(archive, "DSA-Tracker-Local.zip");
    els.localTrackerDownloadStatus.textContent = "Download started.";
  } catch {
    if (!sessionChanged) els.localTrackerDownloadStatus.textContent = "Could not download the local tracker. Please try again.";
  } finally {
    els.localTrackerDownloadBtn.disabled = false;
  }
}

function canDeleteHostedAccount() {
  return appEnv.authRequired && appEnv.accountDeletionEnabled && Boolean(currentUser && hostedSessionBinding) && !sessionChanged;
}

function monitorDeletedAccount() {
  if (!("BroadcastChannel" in window)) return;
  try {
    hostedAccountChannel = new BroadcastChannel(`leetcode-tracker.hosted-account.${coldWorkflowOwner()}`);
    hostedAccountChannel.addEventListener("message", ({ data }) => {
      if (data === "deleted") leaveDeletedAccount();
    });
  } catch {
    // The server still ends the account’s sessions if tab messaging is unavailable.
  }
}

function openAccountDeletion() {
  if (!canDeleteHostedAccount() || els.deleteAccountDialog.open) return;
  if (remoteSavePendingCount > 0) {
    blockTrackerMutationWhileSaving();
    return;
  }
  els.deleteAccountForm.reset();
  els.deleteAccountExport.hidden = !authoritativeStateLoaded;
  setAccountDeletionError("");
  updateAccountDeletionControls();
  els.deleteAccountDialog.showModal();
  document.querySelector("#deleteAccountTitle").focus();
}

function setAccountDeletionError(message) {
  els.deleteAccountError.textContent = message;
  els.deleteAccountError.hidden = !message;
}

function updateAccountDeletionControls() {
  els.deleteAccountConfirmation.disabled = accountDeletionPending;
  els.cancelDeleteAccountBtn.disabled = accountDeletionPending;
  els.deleteAccountExportBtn.disabled = accountDeletionPending;
  els.deleteAccountPendingStatus.hidden = !accountDeletionPending;
  els.confirmDeleteAccountBtn.disabled = accountDeletionPending || els.deleteAccountConfirmation.value !== "DELETE";
}

async function deleteHostedAccount(event) {
  event.preventDefault();
  if (!canDeleteHostedAccount() || !els.deleteAccountDialog.open || accountDeletionPending ||
      els.deleteAccountConfirmation.value !== "DELETE") return;
  accountDeletionPending = true;
  setAccountDeletionError("");
  updateAccountDeletionControls();
  els.deleteAccountPendingStatus.focus();
  try {
    const response = await trackerFetch(API_ACCOUNT_DELETE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: "DELETE" }),
    });
    if (response.status === 429) {
      setAccountDeletionError("Too many requests. Wait a moment before trying again.");
      return;
    }
    if (!response.ok || (await response.json())?.ok !== true) throw new Error("Unconfirmed deletion");
    leaveDeletedAccount({ notifyTabs: true });
  } catch {
    if (!sessionChanged) setAccountDeletionError("We couldn’t verify deletion. Please try again.");
  } finally {
    if (!sessionChanged) {
      accountDeletionPending = false;
      updateAccountDeletionControls();
      els.deleteAccountConfirmation.focus();
    }
  }
}

function leaveDeletedAccount({ notifyTabs = false } = {}) {
  if (hostedAccountDeleted) return;
  const owner = coldWorkflowOwner();
  // Keep pending UI handlers and session checks from re-saving a deleted draft.
  hostedAccountDeleted = true;
  sessionChanged = true;
  document.querySelector("#bootFallback").hidden = true;
  authoritativeStateLoaded = false;
  hostedSessionBinding = "";
  document.documentElement.classList.add("account-deleted");
  try {
    sessionStorage.removeItem(coldWorkflowStorageKey());
    sessionStorage.removeItem(practiceV2StorageKey());
    sessionStorage.removeItem(solveEditorStorageKey());
    sessionStorage.removeItem(LEETCODE_IMPORT_SIGN_IN_KEY);
    sessionStorage.setItem(ACCOUNT_DELETED_NOTICE_KEY, "true");
    const oldDraft = JSON.parse(sessionStorage.getItem(COLD_WORKFLOW_SESSION_KEY) || "null");
    if (oldDraft?.owner === owner) sessionStorage.removeItem(COLD_WORKFLOW_SESSION_KEY);
  } catch {
    // A blocked browser storage area does not reverse the server’s deletion.
  }
  try {
    localStorage.removeItem(practiceV2StorageKey());
    localStorage.removeItem(`${SEEN_IMPORT_TOUR_KEY}.${owner}`);
    localStorage.removeItem(`${DISMISSED_SETUP_KEY}.${owner}`);
    const releaseNotesPrefix = `${SEEN_RELEASE_NOTES_KEY}.${owner}.`;
    Object.keys(localStorage).filter((key) => key.startsWith(releaseNotesPrefix))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Shared browser preferences and other profiles stay intact.
  }
  try {
    if (notifyTabs) hostedAccountChannel?.postMessage("deleted");
  } finally {
    window.location.replace("/");
  }
}

function importJson(event) {
  if (settingsDataMutationInFlight) return;
  const [file] = event.target.files;
  if (!file) return;

  const reader = new FileReader();
  reader.addEventListener("load", async () => {
    try {
      await earlierSavesDone();
      if (settingsDataMutationInFlight || blockTrackerMutationWhileSaving()) return;
      const parsed = JSON.parse(String(reader.result));
      const imported = Array.isArray(parsed)
        ? { version: 3, problems: parsed, sessions: [] }
        : parsed;
      const importedProblems = imported.problems;
      if (!Array.isArray(importedProblems)) throw new Error("Expected problems array");
      if (isPersonalTracker() && !window.confirm("Restore this tracker backup? It will replace the data in the active local folder.")) return;
      if (
        appEnv.authRequired &&
        !window.confirm("Replace your practice data with this backup? We'll save a copy of your current data first.")
      ) {
        return;
      }
      const stateBeforeMutation = captureTrackerMutationState();
      setSettingsDataMutationBusy(true);
      const expectedRevision = currentRevision;
      const migrated = migrateTrackerState({ ...imported, exportedAt: undefined });
      applyRemoteState({
        ...migrated,
        savedAt: lastServerSavedAt,
        revision: expectedRevision,
      });
      const saveResult = await persist();
      setSettingsDataMutationBusy(false);
      if (!saveResult.ok) {
        restoreTrackerMutationState(stateBeforeMutation);
        if (isPersonalTracker() && sessionChanged) return;
        alert(saveResult.conflict
          ? "Another tab or device changed your tracker. Reload before importing this backup."
          : saveFailureText(saveResult, "The backup was read, but its changes could not be saved."));
        return;
      }
      clearColdWorkflowSession();
      clearPostGradeNote();
      if (PRACTICE_V2_WORKFLOW) {
        practiceV2Runtime = PRACTICE_V2_WORKFLOW.createRuntime({
          capacityMinutes: practiceV2Runtime?.capacityMinutes || trainingProfile?.defaultSessionMinutes || 45,
          expectedRevision: currentRevision,
        });
        persistPracticeV2Runtime();
      }
      render();
      alert(isPersonalTracker() ? "Tracker backup restored to the active local folder." : `Imported tracker backup with ${problems.length} problems.`);
    } catch (error) {
      setSettingsDataMutationBusy(false);
      console.error(error);
      alert("That JSON file does not look like a tracker export.");
    } finally {
      els.jsonImportInput.value = "";
    }
  });
  reader.readAsText(file);
}

function getLeetcodeHistory() {
  return trackerStateExtras.leetcodeImportHistory || [];
}

function problemsWithLeetcodeLibraryHistory() {
  const bySlug = new Map(getLeetcodeHistory().map((entry) => [canonicalSlug(entry.slug), entry]));
  const tracked = problems.map((problem) => {
    const key = problemIdentitySlug(problem);
    const entry = bySlug.get(key);
    bySlug.delete(key);
    return entry ? { ...problem, leetcodeImported: entry } : problem;
  });
  for (const [slug, entry] of bySlug) {
    const catalog = BUILT_IN_CATALOG.match?.({ titleSlug: slug });
    tracked.push({
      id: `leetcode-import:${slug}`, titleSlug: slug, title: catalog?.title || entry.title,
      url: entry.url, topic: catalog?.topic || "General", difficulty: catalog?.difficulty || entry.difficulty || "Unverified",
      status: "todo", stage: 0, leetcodeLibraryOnly: true, leetcodeImported: entry,
    });
  }
  return tracked;
}

function mergeHostedImportHistory(current, incoming) {
  return (window.HostedImportHistory || window.LeetcodeSessionHistory).mergeEntries(current, incoming);
}

function handleLeetcodeExtensionMessage(event) {
  if (event.source !== window || event.origin !== window.location.origin) return;
  const payload = event.data || {};
  if (payload.source !== "leetcode-progress-extension" || payload.type !== "LEETCODE_PROGRESS_CAPTURED") return;
  if (!authoritativeStateLoaded || !canUseLeetcodeImport() || getCurrentRoute() !== "data") return;
  if (settingsDataMutationInFlight && !savingLeetcodeImport) return;

  const imported = window.LeetcodeSessionHistory;
  if (!imported) return;
  let history;
  try {
    history = Array.isArray(payload.history)
      ? mergeHostedImportHistory([], payload.history)
      : mergeHostedImportHistory([], imported.fromLegacyRows(payload.rows, payload.capturedAt));
  } catch {
    els.leetcodeImportStatus.hidden = false;
    els.leetcodeImportStatus.textContent = "We couldn’t read this scan safely. Your saved history is unchanged.";
    return;
  }
  if (history.length === 0) return;
  pendingLeetcodeImport = {
    history,
    id: String(payload.captureId || "").slice(0, 120),
    pages: Number.isSafeInteger(payload.pages) && payload.pages > 0 ? payload.pages : 0,
    stoppedBecause: typeof payload.stoppedBecause === "string" ? payload.stoppedBecause.slice(0, 240) : "",
    completionReported: typeof payload.stoppedBecause === "string",
  };
  lastImportSummary = "";
  updateLeetcodeImportStatus();
  openLeetcodeImportReview();
  if (payload.transferId) {
    window.postMessage({ source: "dsa-tracker", type: "LEETCODE_PROGRESS_ACCEPTED", transferId: payload.transferId }, window.location.origin);
  }
}

function updateLeetcodeImportStatus() {
  if (!els.leetcodeImportStatus) return;
  const pending = pendingLeetcodeImport?.history.length;
  const saved = getLeetcodeHistory().length;
  if (els.recentImportHistoryBtn) {
    els.recentImportHistoryBtn.hidden = !useImportExposure() || !saved || Boolean(pending) || sessionChanged;
  }
  const removed = leetcodeHistoryRemoved && !pending && !saved;
  // Right after a save the next step is the pick, not the history.
  const justSaved = Boolean(lastImportSummary) && Boolean(saved) && !pending;
  const needsComputer = leetcodeImportDeviceKind() !== "chrome";
  els.leetcodeImportReviewBtn.disabled = !authoritativeStateLoaded || sessionChanged;
  els.leetcodeImportReviewBtn.hidden = !pending && !saved;
  els.leetcodeImportReviewBtn.textContent = pending ? "Review new scan" : "View saved history";
  els.leetcodeImportReviewBtn.className = pending ? "primary-btn" : "ghost-btn";
  els.leetcodeImportPracticeLink.hidden = !justSaved;
  const start = document.querySelector("#leetcodeImportStartLink");
  start.hidden = Boolean(pending) || justSaved || needsComputer;
  start.className = saved ? "ghost-btn" : "primary-btn";
  const resuming = isLeetcodeImportEntry() && !pending;
  start.firstChild.textContent = resuming ? "Open LeetCode Progress " : saved ? "Scan again " : "Bring my LeetCode history ";
  document.querySelector("#leetcodeImportTourBtn").hidden = Boolean(pending) || justSaved;
  els.leetcodeImportResumeHint.hidden = !resuming;
  document.querySelector("#accountImportRemovalNote").hidden = !saved || Boolean(pending);
  els.leetcodeImportCardCopy.hidden = Boolean(pending) || resuming || justSaved || (Boolean(saved) && !needsComputer);
  if (saved) els.leetcodeImportCardCopy.textContent = "To scan again, open Solve in Chrome on a computer.";
  else showImportPitch(els.leetcodeImportCardCopy, "Start at the right level and see fewer problems you’ve already solved.", needsComputer);
  els.leetcodeImportStatus.hidden = !pending && !saved && !removed;
  els.leetcodeImportStatus.textContent = pending
    ? `${pending} ${pending === 1 ? "problem" : "problems"} ready to review.`
    : saved ? (lastImportSummary && lastImportSummary + importNextSteps()) || `${saved} ${saved === 1 ? "problem" : "problems"} imported.`
      : removed ? "Imported history removed." : "";
}

// The install link sits in the sentence, so the import button never leaves someone on LeetCode without it.
function showImportPitch(element, reason, needsComputer) {
  if (needsComputer) {
    element.textContent = `${reason} To import, open Solve in Chrome on a computer.`;
    return;
  }
  const source = importInstallSource();
  const link = document.createElement(source === "qa" ? "span" : "a");
  link.textContent = "free Chrome extension";
  if (source !== "qa") {
    const install = document.querySelector(source === "store" ? "#importTourInstallLink" : "#importTourZipLink");
    link.href = install.href;
    if (source === "store") Object.assign(link, { target: "_blank", rel: "noreferrer" });
    else link.download = "";
  }
  element.replaceChildren(`${reason} You’ll need our `, link,
    isFeatureEnabled("extensionSubmitCopy") ? ", which also submits your code to LeetCode." : ".");
}

function importTourStorageKey() {
  return `${SEEN_IMPORT_TOUR_KEY}.${coldWorkflowOwner()}`;
}

function importInstallSource() {
  return appEnv.isQa ? "qa" : isFeatureEnabled("leetcodeImportWebStore") ? "store" : "beta";
}

function importTourSteps() {
  const source = importInstallSource();
  const steps = [
    { scene: "install", title: "Add the Chrome extension", copy: {
      store: "It’s free. Choose Add to Chrome, then Add extension when Chrome asks.",
      qa: "This is what people see in the Chrome Web Store. QA needs the QA build instead: run npm run package:extension:qa, then load extension/qa-build in chrome://extensions.",
      beta: "Unzip the download. In chrome://extensions, turn on Developer mode, choose Load unpacked and pick the folder.",
    }[source] },
    { scene: "scan", title: "Scan your LeetCode history", copy: "On LeetCode Progress, open the extension from Chrome’s Extensions menu (it may still be called DSA Tracker). Choose Scan my history and keep the tab open until it finishes." },
    { scene: "save", title: "Check it, then save", copy: "Choose Review in Solve, check the numbers, then Save import. If Solve asks you to sign in, do that first, then choose Review in Solve again." },
  ];
  if (useImportExposure()) {
    steps.push({ scene: "pick", title: "Get picks that fit you", copy: "Your history helps set your starting level and cut down on repeats. Only reps you log here count toward grades and reviews." });
  }
  if (isFeatureEnabled("extensionSubmitCopy")) {
    steps.push({ scene: "submit", title: "Solve and submit from here", copy: "The same extension runs and submits your code to your LeetCode account. Chrome asks for your permission the first time." });
  }
  return steps;
}

// Setup answers live with the training profile. Accounts that never answered have none.
function setupAnswers() {
  return window.NewUserSetup?.normalize(trainingProfile?.setup) || null;
}

function setupStorageKey() {
  return `${DISMISSED_SETUP_KEY}.${coldWorkflowOwner()}`;
}

function hasGradedPractice() {
  return sessions.some((entry) => isProperGrade(entry.grade)) || problems.some(hasProperGradeHistory);
}

// New accounts are asked once, right after signing in. Anyone who has graded a problem is never interrupted.
function maybeShowNewUserSetup() {
  if (setupDismissed || !window.NewUserSetup || !appEnv.authRequired || !isHostedAllowed || !authoritativeStateLoaded || sessionChanged ||
      practicePlan.onboardingComplete || importMeta || setupAnswers()?.completedAt || hasGradedPractice() || getLeetcodeHistory().length ||
      getCurrentRoute() !== "dashboard" || els.dashboardView.hidden || pendingLeetcodeImport ||
      isLeetcodeImportEntry() || hasLeetcodeImportSignIn() || pendingNoteProblemId || activeAttempt || coldGradeDraft ||
      !isFeatureEnabled("practiceV2") || practiceV2Runtime?.phase !== "ready" ||
      loadJson(setupStorageKey(), false)) return;
  openNewUserSetup();
}

function openNewUserSetup() {
  if (!window.NewUserSetup || !authoritativeStateLoaded || sessionChanged || blockGoalChangeDuringRep()) return;
  const returning = Boolean(setupAnswers()?.completedAt) || hasGradedPractice();
  const imported = getLeetcodeHistory().length > 0;
  const canImport = canUseLeetcodeImport() && !imported;
  const topics = new Map();
  for (const plan of STUDY_LISTS.neetcode250.problems) {
    if (plan.difficulty === "Medium" && !topics.has(plan.topic)) topics.set(plan.topic, { id: PRACTICE_V2_ENGINE.skillIdFor(plan.topic), label: plan.topic });
  }
  const opened = window.NewUserSetup.open({
    autoList: practiceScopeValue() === "auto",
    today: toIsoDate(new Date()),
    topics: [...topics.values()],
    ask: returning ? ["goal", "weekly"] : [...(imported ? [] : ["experience"]), "goal", "weekly", "topics"],
    answers: setupAnswers(),
    returning,
    canScan: canImport && leetcodeImportDeviceKind() === "chrome",
    importElsewhere: canImport,
    save: (answers) => saveSetup(answers, returning),
    onclose(answers, { finished, failed }) {
      // Being signed out closes every dialog, which isn't an answer.
      if (returning || sessionChanged) return;
      // After a failed save, ask again next time rather than lose the answers for good.
      if (!answers && !failed) {
        try {
          localStorage.setItem(setupStorageKey(), "true");
        } catch {
          // Without browser storage the questions can appear again on the next visit.
        }
      }
      if (answers?.experience === "new") rememberImportTour();
      else if (finished && canImport && leetcodeImportDeviceKind() === "chrome") openImportTour();
      // Someone who closed the questions shouldn't get another dialog straight away.
      else importTourDismissed = true;
    },
  });
  // Set now, because a save finishing as the dialog closes would open it again.
  if (opened) setupDismissed = true;
}

// A rep is tied to the data it started from, so saving a goal in the middle would discard it.
function blockGoalChangeDuringRep() {
  if (!practiceV2Runtime || ["ready", "completed"].includes(practiceV2Runtime.phase)) return false;
  document.querySelector("#setupGoalStatus").textContent = "Finish the rep you started, then change your goal.";
  return true;
}

async function saveSetup(answers, returning) {
  // Signing in starts a save of its own, so give that a moment to finish.
  for (let waited = 0; remoteSavePendingCount > 0 && waited < 8000; waited += 100) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (blockTrackerMutationWhileSaving()) return { ok: false, message: "Your last change is still saving. Try again in a moment." };
  const before = captureTrackerMutationState();
  trainingProfile = { ...trainingProfile, setup: { ...answers, completedAt: new Date().toISOString() } };
  if (!returning) {
    const { studyList } = window.NewUserSetup.plan(answers, toIsoDate(new Date()));
    if (studyList && practiceScopeValue() === "auto") practicePlan = { ...practicePlan, studyListScope: studyList };
    if (practiceV2Runtime?.phase === "ready") {
      practiceV2Runtime.recommendation = null;
      practiceV2Runtime.recommendationDate = "";
      practiceV2Runtime.skippedProblemIds = [];
      practiceV2Runtime.rotationHistory = [];
      practiceV2Runtime.actionNotice = "";
    }
  }
  const result = await persist();
  if (!result.ok) {
    restoreTrackerMutationState(before);
    return { ok: false, message: result.conflict
      ? "Another tab or device changed your account. Reload the page and try again."
      : saveFailureText(result, "Your answers couldn’t be saved. Check your connection and try again.") };
  }
  render();
  renderSetupGoal();
  return { ok: true };
}

async function clearSetupGoal() {
  const status = document.querySelector("#setupGoalStatus");
  const saved = setupAnswers();
  if (!saved || blockGoalChangeDuringRep()) return;
  const result = await saveSetup({ ...saved, goal: "", targetDate: "", weeklyTarget: 0 }, true);
  status.textContent = result.ok ? "Goal removed." : result.message;
  if (result.ok) document.querySelector("#setupGoalBtn").focus();
}

function renderSetupGoal() {
  const card = document.querySelector("#setupGoalCard");
  if (!card || !window.NewUserSetup) return;
  card.hidden = !appEnv.authRequired;
  const text = window.NewUserSetup.summary(setupAnswers(), toIsoDate(new Date()));
  document.querySelector("#setupGoalSummary").textContent = text || "Set an interview date or a weekly target, and Practice keeps count.";
  document.querySelector("#setupGoalBtn").textContent = text ? "Change goal" : "Set a goal";
  document.querySelector("#setupGoalClearBtn").hidden = !text;
  document.querySelector("#setupGoalStatus").textContent = "";
}

// People who picked a weekly target see problems done this week instead of practice days.
function renderWeeklyTarget(activity) {
  // The local tracker has no goal to change, even if a restored backup carries one.
  const setup = appEnv.authRequired ? setupAnswers() : null;
  const countdown = document.querySelector("#setupCountdown");
  if (!countdown) return;
  countdown.textContent = window.NewUserSetup?.countdown(setup, toIsoDate(new Date())) || "";
  countdown.hidden = !countdown.textContent;
  // A weekly target replaces the daily goal, and a streak means little before the first rep.
  els.habitCopy.closest(".habit-copy").hidden = Boolean(setup?.weeklyTarget);
  els.habitRhythm.closest(".habit-metrics").hidden = isFirstPracticeVisit();
  if (!setup?.weeklyTarget) return;
  const weekStart = toIsoDate(startOfWeekMonday(dateOnly(new Date())));
  const done = activity.filter((entry) => isProperGrade(entry.grade) && normalizeDate(entry.date) >= weekStart).length;
  els.habitWeek.textContent = done > setup.weeklyTarget
    ? `${done} problems this week, goal met`
    : `${done} of ${setup.weeklyTarget} ${setup.weeklyTarget === 1 ? "problem" : "problems"} this week`;
}

// New accounts see the walkthrough once, where they can act on it. It never opens over an import, a rep or another dialog.
function maybeShowImportTour() {
  // The setup questions stay in the page for a moment after closing. How they were closed decides about the walkthrough.
  if (importTourDismissed || document.querySelector("#newUserSetup") || !canUseLeetcodeImport() || leetcodeImportDeviceKind() !== "chrome" || !isHostedAllowed || !isFirstPracticeVisit() ||
      getCurrentRoute() !== "dashboard" || els.dashboardView.hidden || pendingLeetcodeImport ||
      isLeetcodeImportEntry() || hasLeetcodeImportSignIn() || pendingNoteProblemId || activeAttempt || coldGradeDraft ||
      (isFeatureEnabled("practiceV2") && practiceV2Runtime?.phase !== "ready") ||
      loadJson(importTourStorageKey(), false)) return;
  openImportTour();
}

function openImportTour() {
  if (!authoritativeStateLoaded || sessionChanged || !canUseLeetcodeImport() || document.querySelector("dialog[open]")) return;
  const supported = leetcodeImportDeviceKind() === "chrome";
  document.querySelector("#importTourDeviceNote").hidden = supported;
  const source = importInstallSource();
  document.querySelector("#importTourInstallLink").hidden = !supported || source !== "store";
  document.querySelector("#importTourZipLink").hidden = !supported || source !== "beta";
  const progress = document.querySelector("#importTourProgressLink");
  progress.hidden = !supported;
  // QA has no store listing to send people to, so scanning is its next step.
  progress.className = source === "qa" ? "primary-btn" : "ghost-btn";
  document.querySelector("#importTourSkipBtn").textContent = getCurrentRoute() === "dashboard" ? "Start practicing" : "Close";
  document.querySelector("#importTourSteps").replaceChildren(...importTourSteps().map((step, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.tourStep = index;
    button.setAttribute("aria-label", `Step ${index + 1}: ${step.title}`);
    button.append(document.createElement("i"));
    return button;
  }));
  const answered = ["some", "lots"].includes(setupAnswers()?.experience);
  document.querySelector("#importTourTitle").textContent = answered ? "Bring your LeetCode history" : "Already practicing on LeetCode?";
  document.querySelector("#importTourIntro").textContent = answered && useImportExposure()
    ? "Start at the right level and see fewer repeats. Here’s how it works." : "Bring your history with you. Here’s how it works.";
  els.importTourDialog.showModal();
  showImportTourStep(0, !matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function showImportTourStep(index, playing) {
  const step = importTourSteps()[index];
  importTourStep = index;
  for (const scene of els.importTourDialog.querySelectorAll("[data-tour-scene]")) {
    scene.hidden = scene.dataset.tourScene !== step.scene;
  }
  for (const button of els.importTourDialog.querySelectorAll("[data-tour-step]")) {
    const position = Number(button.dataset.tourStep);
    button.classList.toggle("is-done", position < index);
    if (position === index) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  }
  // Only announce steps the person chose, not each automatic change.
  document.querySelector("#importTourCaption").setAttribute("aria-live", playing ? "off" : "polite");
  document.querySelector("#importTourStepTitle").textContent = `${index + 1}. ${step.title}`;
  document.querySelector("#importTourStepCopy").textContent = step.copy;
  els.importTourDialog.classList.remove("is-paused");
  setImportTourPlaying(playing);
}

function setImportTourPlaying(playing) {
  els.importTourDialog.classList.toggle("is-playing", playing);
  const last = importTourStep === importTourSteps().length - 1;
  document.querySelector("#importTourPlayBtn").textContent = playing ? "Pause" : last ? "Replay" : "Play";
  document.querySelector("#importTourNextBtn").style.visibility = last ? "hidden" : "";
}

function advanceImportTour() {
  if (importTourStep + 1 < importTourSteps().length) showImportTourStep(importTourStep + 1, true);
  else setImportTourPlaying(false);
}

function toggleImportTour() {
  const { classList } = els.importTourDialog;
  if (classList.contains("is-paused")) {
    classList.remove("is-paused");
    document.querySelector("#importTourPlayBtn").textContent = "Pause";
  } else if (classList.contains("is-playing")) {
    classList.add("is-paused");
    document.querySelector("#importTourPlayBtn").textContent = "Play";
  } else {
    showImportTourStep(importTourStep + 1 < importTourSteps().length ? importTourStep : 0, true);
  }
}

// Save first: the dialog's close event can arrive after a quick reload has started.
function closeImportTour() {
  rememberImportTour();
  els.importTourDialog.close();
}

function rememberImportTour() {
  importTourDismissed = true;
  if (hostedAccountDeleted) return;
  try {
    localStorage.setItem(importTourStorageKey(), "true");
  } catch {
    // Without browser storage the walkthrough can appear again on the next visit.
  }
}

// LeetCode's list always repeats every submission it returned before. A scan that shares none of
// the saved ones almost certainly comes from someone else's LeetCode account.
function scanLooksLikeAnotherAccount(history, saved) {
  const idsOf = (entries) => new Set(entries.flatMap((entry) => entry.submissions.map((row) => row.id).filter(Boolean)));
  const savedIds = idsOf(saved);
  const scanIds = idsOf(history);
  if (savedIds.size && scanIds.size) return ![...scanIds].some((id) => savedIds.has(id));
  const savedSlugs = new Set(saved.map((entry) => entry.slug));
  return savedSlugs.size > 0 && history.length > 0 && !history.some((entry) => savedSlugs.has(entry.slug));
}

function describeLeetcodeRescan(history, saved) {
  if (!saved.length) return "";
  const previous = new Map(saved.map((entry) => [entry.slug, entry]));
  const newProblems = history.filter((entry) => !previous.has(entry.slug)).length;
  const problemText = newProblems
    ? `${newProblems} ${newProblems === 1 ? "problem is" : "problems are"} new to your history.` : "";
  let added = 0;
  let matched = 0;
  let filled = 0;
  let uncertain = false;
  for (const entry of history) {
    const old = previous.get(entry.slug);
    const byId = new Map((old?.submissions || []).map((row) => [row.id, row]));
    if ((old && (old.coverage === "summary" || old.submissions.some((row) => !row.id))) ||
        entry.coverage === "summary" || !entry.submissions.length) uncertain = true;
    for (const row of entry.submissions) {
      if (!row.id) {
        uncertain = true;
        continue;
      }
      const prior = byId.get(row.id);
      if (!prior) added++;
      else {
        matched++;
        if (prior.accepted === null && row.accepted !== null) filled++;
      }
    }
  }
  if (uncertain) {
    return ["Some records are missing details, so we can’t count exactly what’s new.",
      problemText].filter(Boolean).join(" ");
  }
  return [
    added ? `${added} new ${added === 1 ? "submission" : "submissions"}.` : "No new submissions in this scan.",
    `${matched} already saved.`,
    problemText,
    filled ? `${filled} missing ${filled === 1 ? "result" : "results"} filled in.` : "",
  ].filter(Boolean).join(" ");
}

// Recompute only an untouched Ready suggestion. Never rotate a started rep,
// a pinned choice or a queue the user has already worked through.
function importPickChange(history) {
  const runtime = practiceV2Runtime;
  if (!useImportExposure() || runtime?.phase !== "ready" || isPracticeV2RuntimeStale()) return {};
  if (runtime.recommendationDate && runtime.recommendationDate !== toIsoDate(new Date())) return {};
  const preserved = runtime.recommendation?.public ? { preserved: true } : {};
  if (runtime.skippedProblemIds.length || runtime.rotationHistory.length || runtime.familiarOverrideProblemId) return preserved;
  const pick = (importHistory) => getPracticeV2Recommendation({ importHistory, allowExclusionReset: false });
  const before = pick(getLeetcodeHistory())?.public;
  const current = runtime.recommendation?.public;
  if (!before || (current && current.problemId !== before.problemId)) return preserved;
  const next = pick(history);
  if (!next?.public || !current) return preserved;
  return before.problemId !== next.public.problemId ? { before, next } : { unchanged: true };
}

function importedPickContext(pick) {
  if (!useImportExposure() || !getLeetcodeHistory().length) return "";
  const slug = canonicalSlug(slugFromUrl(pick.url) || pick.problemId.replace(/^planned-/, ""));
  const { profiles, acceptedDates } = importExposure(getLeetcodeHistory());
  const profile = profiles[slug];
  if (profile?.status !== "external") return "";
  return acceptedDates[slug]
    ? `Previously solved on LeetCode in ${formatMonth(acceptedDates[slug])}. Try it again without help to check your recall.`
    : `Your last LeetCode attempt was ${formatDate(profile.lastDate, { includeYear: true })}. You haven’t graded it here yet.`;
}

function importProfiles(history) {
  return importExposure(history).profiles;
}

function importExposure(history) {
  return PRACTICE_V2_ENGINE.v4ImportExposure({
    state: { problems, leetcodeImportHistory: history },
    today: toIsoDate(new Date()), now: new Date().toISOString(),
  });
}

// Never suggest logging activity that may be a rep the user already graded.
function canLogImported(profile) {
  return profile.status === "external" || profile.status === "newer";
}

function canReflectOnImport() {
  return useImportExposure() && practiceV2Runtime?.phase === "ready" && !isPracticeV2RuntimeStale();
}

function returnToImportReflections(logged = "") {
  openLeetcodeImportReview();
  const list = els.leetcodeImportPreview.querySelector(".import-reflections");
  if (list) {
    list.open = true;
    list.querySelector("summary").focus({ preventScroll: true });
  }
  if (logged) {
    const notice = document.createElement("p");
    notice.className = "import-logged";
    notice.setAttribute("role", "status");
    els.leetcodeImportPreview.prepend(notice);
    notice.textContent = list ? logged : `${logged} No more recent problems to log.`;
  }
  (els.leetcodeImportPreview.querySelector(".import-logged") || list)?.scrollIntoView({ block: "start" });
}

// Describe only ordering and outcomes supported by the captured rows. These labels
// help reflection; they never select a grade or change recommendation evidence.
function describeImportedTries(entry, graded, lastDate, now = new Date()) {
  const submissions = entry?.submissions || [];
  const times = submissions.map((row) => row.at && Date.parse(row.at));
  const timed = entry?.coverage === "complete" && !(entry.activity || []).length && !(entry.sessions || []).length && submissions.length === entry.reportedSubmissions &&
    submissions.length > 0 && times.every((at) => Number.isFinite(at) && at <= now.getTime()) &&
    new Set(times).size === times.length && submissions[times.indexOf(Math.max(...times))].date === lastDate;
  const rows = submissions.filter((row) => row.date > graded && (timed || row.date <= lastDate) &&
    row.date <= toIsoDate(now) && (!row.at || Date.parse(row.at) <= now.getTime()));
  if (!rows.length) return "";
  const timestamps = rows.map((row) => row.at && Date.parse(row.at));
  const ordered = timed && rows.every((row, index) =>
    timestamps[index] && Number.isFinite(timestamps[index]) && typeof row.accepted === "boolean") &&
    new Set(timestamps).size === rows.length;
  const tries = (count) => `${count} failed ${count === 1 ? "try" : "tries"}`;
  if (ordered) {
    rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const lastAcceptance = rows.findLastIndex((row) => row.accepted);
    const trailing = rows.length - lastAcceptance - 1;
    if (lastAcceptance < 0) return tries(rows.length);
    if (trailing) return `${tries(trailing)} since your last acceptance`;
    const previousAcceptance = rows.slice(0, lastAcceptance).findLastIndex((row) => row.accepted);
    const failed = lastAcceptance - previousAcceptance - 1;
    return failed ? `Accepted after ${tries(failed)}` : "Accepted";
  }
  // Date-only rows, unknown verdicts, partial history and tied timestamps do not
  // establish a sequence. Limit counts to the suggested day and say what was seen.
  const dayRows = rows.filter((row) => row.date === lastDate);
  if (!dayRows.length) return "";
  const accepted = dayRows.filter((row) => row.accepted === true).length;
  const failed = dayRows.filter((row) => row.accepted === false).length;
  const unknown = dayRows.length - accepted - failed;
  const counts = [accepted && `${accepted} accepted`, failed && tries(failed),
    unknown && `${unknown} ${unknown === 1 ? "result" : "results"} unavailable`].filter(Boolean);
  return `${counts.join(" · ")} captured${dayRows.length > 1 ? " · order unavailable" : ""}`;
}

function importTriesLabel(slug, profile) {
  const entry = getLeetcodeHistory().find((item) => canonicalSlug(item.slug) === slug);
  const graded = (findProblemBySlug(slug)?.reviewHistory || []).filter((item) => isProperGrade(item.grade))
    .map((item) => normalizeDate(item.date || item.occurredAt)).sort().at(-1) || "";
  return describeImportedTries(entry, graded, profile.lastDate);
}

// Every eligible title with ungraded activity in the last 14 days, today included.
function recentImportSuggestions(profiles) {
  const cutoff = toIsoDate(addDays(new Date(), -13));
  return Object.entries(profiles)
    .filter(([, profile]) => canLogImported(profile) && profile.lastDate >= cutoff)
    .sort(([, a], [, b]) => b.lastDate.localeCompare(a.lastDate))
    .map(([slug, profile]) => ({ slug, profile, plan: BUILT_IN_CATALOG.match?.({ titleSlug: slug }) }))
    .filter(({ plan }) => plan && (!plan.premium || hasLeetcodePremium()));
}

function recentImportReflections(profiles) {
  if (!canReflectOnImport()) return "";
  const suggestions = recentImportSuggestions(profiles);
  if (!suggestions.length) return "";
  return `<details class="import-reflections"${suggestions.length <= 3 ? " open" : ""}>
    <summary>Log past practice · ${suggestions.length} ${suggestions.length === 1 ? "problem" : "problems"}</summary>
    <p>Last 14 days. Only log a rep if you remember how it went. Leaving it ungraded is fine.</p>
    ${suggestions.map(({ slug, profile, plan }) => {
      const tries = importTriesLabel(slug, profile);
      return `
      <button type="button" data-import-reflect="${escapeAttr(slug)}">
        <span>${escapeHtml(plan.title)} · ${formatDate(profile.lastDate)}${tries ? `<small>${escapeHtml(tries)}</small>` : ""}</span><b>Log rep</b>
      </button>`;
    }).join("")}
  </details>`;
}

// One line on what saving does to the next pick.
function importPickPreview(scan) {
  if (!useImportExposure()) return "";
  let merged;
  try {
    merged = mergeHostedImportHistory(getLeetcodeHistory(), scan.history);
  } catch {
    return "";
  }
  const { next, unchanged, preserved } = importPickChange(merged);
  return `<p class="import-impact">${next
    ? `Next pick after you save: <strong>${escapeHtml(next.public.title)}</strong> · ${escapeHtml(next.public.difficulty)}`
    : unchanged || preserved ? "Your next pick stays the same." : "Your next pick will use this history."}</p>`;
}

function importNotes(scan, history) {
  const count = (test) => history.filter(test).length;
  const plural = (number, word) => `${number} ${number === 1 ? word : `${word}s`}`;
  const summaryOnly = count((entry) => entry.coverage === "summary");
  const partial = count((entry) => entry.coverage === "partial");
  const noResult = history.reduce((total, entry) => total + entry.submissions.filter((row) => row.accepted === null).length, 0);
  return [
    scan && describeLeetcodeRescan(history, getLeetcodeHistory()),
    summaryOnly && `LeetCode only gave a summary for ${plural(summaryOnly, "problem")}.`,
    partial && `Some submission details were missing for ${plural(partial, "problem")}.`,
    noResult && `LeetCode didn’t show a result for ${plural(noResult, "submission")}.`,
    scan?.stoppedBecause,
  ].filter(Boolean).map((note) => `<p class="leetcode-import-note">${escapeHtml(note)}</p>`).join("");
}

// What the last save changed, shown on the Settings card once the preview closes.
function describeSavedImport(previous, history, scan, scanComplete = false) {
  if (!previous.length) {
    return `Import saved. ${history.length} ${history.length === 1 ? "problem" : "problems"} added.`;
  }
  const description = describeLeetcodeRescan(scan, previous);
  if (description.startsWith("Some records are missing details") || description.includes("missing result")) return `Import saved. ${description}`;
  const previousBySlug = new Map(previous.map((entry) => [entry.slug, entry]));
  const added = scan.reduce((total, entry) => {
    const ids = new Set((previousBySlug.get(entry.slug)?.submissions || []).map((row) => row.id).filter(Boolean));
    return total + entry.submissions.filter((row) => row.id && !ids.has(row.id)).length;
  }, 0);
  const newProblems = scan.filter((entry) => !previousBySlug.has(entry.slug)).length;
  if (!added && !newProblems) return scanComplete && scan.every((entry) => entry.coverage === "complete")
    ? "Import saved. Nothing new since your last scan."
    : "Import saved. No new submissions in this scan.";
  return `Import saved. ${[
    added && `${added} new ${added === 1 ? "submission" : "submissions"}`,
    newProblems && `${newProblems} new ${newProblems === 1 ? "problem" : "problems"}`,
  ].filter(Boolean).join(", ")}.`;
}

function importNextSteps() {
  const pick = practiceV2Runtime?.phase === "ready" && !isPracticeV2RuntimeStale()
    ? practiceV2Runtime.recommendation?.public?.title : "";
  return pick ? ` Next up: ${pick}.` : "";
}

function openLeetcodeImportReview() {
  if (!authoritativeStateLoaded || !canUseLeetcodeImport() || !els.leetcodeImportDialog) return;
  const scan = pendingLeetcodeImport;
  const history = scan?.history || [...getLeetcodeHistory()]
    .sort((a, b) => b.lastSubmitted.localeCompare(a.lastSubmitted));
  if (!history.length) return;
  const submissions = history.reduce((total, entry) => total + entry.submissions.length, 0);
  const acceptedSubmissions = history.reduce((total, entry) => total + entry.submissions.filter((row) => row.accepted).length, 0);
  const summaryOnly = history.filter((entry) => entry.coverage === "summary").length;
  const account = document.querySelector("#accountLabel")?.textContent?.trim();
  els.leetcodeImportTitle.textContent = scan ? "Review your LeetCode import" : "Saved LeetCode history";
  els.leetcodeImportDestination.hidden = !scan;
  els.leetcodeImportDestination.textContent = scan ? `This goes into your Solve account${account ? ` (${account})` : ""}.` : "";
  setLeetcodeImportError("");
  els.leetcodeImportSummary.innerHTML = [
    [history.length, scan ? "Problems" : "Saved problems"], [submissions, "Submission records"],
    [submissions ? acceptedSubmissions : "—", "Accepted submissions"], [summaryOnly, "Summary only"],
  ].map(([number, label]) => `<div><strong>${number}</strong><span>${label}</span></div>`).join("");
  els.applyLeetcodeImportBtn.hidden = !scan;
  els.removeLeetcodeHistoryBtn.hidden = Boolean(scan);
  showRemoveHistoryConfirm(false);
  const mismatch = Boolean(scan) && scanLooksLikeAnotherAccount(history, getLeetcodeHistory());
  els.leetcodeImportMismatch.hidden = !mismatch;
  els.leetcodeImportMismatchConfirm.checked = false;
  els.applyLeetcodeImportBtn.disabled = !scan || mismatch || settingsDataMutationInFlight;
  els.cancelLeetcodeImportBtn.textContent = scan ? "Cancel" : "Done";
  els.leetcodeImportPreview.innerHTML = (scan ? importPickPreview(scan) : "") + importNotes(scan, history) +
    (scan || !useImportExposure() ? "" : recentImportReflections(importProfiles(history))) +
    `<h3 class="leetcode-import-list-title">Problems</h3>
    <ul class="leetcode-import-list" role="list">${history.map((entry) => `
      <li class="leetcode-import-row"><strong>${escapeHtml(entry.title)}</strong><span>${escapeHtml(leetcodeActivityLabel(entry).replace(" captured", ""))}</span></li>`).join("")}
    </ul>`;
  if (!els.leetcodeImportDialog.open) els.leetcodeImportDialog.showModal();
  els.leetcodeImportBody.scrollTop = 0;
}

function showRemoveHistoryConfirm(show) {
  if (show) {
    const count = getLeetcodeHistory().length;
    els.leetcodeImportRemoveText.textContent = `This removes the history for ${count} ${count === 1 ? "problem" : "problems"} imported from LeetCode. Reps you logged here, grades, reviews and goals stay. You can scan again later.`;
  }
  els.leetcodeImportRemoveConfirm.hidden = !show;
  els.leetcodeImportActions.hidden = show;
}

function setLeetcodeImportError(message) {
  els.leetcodeImportError.textContent = message;
  els.leetcodeImportError.hidden = !message;
}

// The extension usually opens a new tab. Check other responsive tabs for
// unfinished reps before saving. Revision checks still guard every write.
function listenForImportChecks() {
  if (!window.BroadcastChannel) return;
  importTabChannel = new BroadcastChannel("tracker-import-" + coldWorkflowOwner());
  importTabChannel.onmessage = ({ data }) => {
    if (data === "checking" && !sessionChanged &&
        ["attempting", "grading", "reflecting", "saving"].includes(practiceV2Runtime?.phase)) {
      importTabChannel.postMessage("active");
    }
  };
}

function otherTabPracticing() {
  if (!importTabChannel) return false;
  return new Promise((resolve) => {
    const finish = (active) => {
      clearTimeout(timer);
      importTabChannel.removeEventListener("message", onMessage);
      resolve(active);
    };
    const onMessage = ({ data }) => { if (data === "active") finish(true); };
    const timer = setTimeout(() => finish(false), 200);
    importTabChannel.addEventListener("message", onMessage);
    importTabChannel.postMessage("checking");
  });
}

// Commit history and the predicted pick together. A failed save must never
// leak a proposed pick into sessionStorage or a later unrelated save.
function commitLeetcodeHistory(history) {
  const { next } = importPickChange(history);
  const runtime = next ? { ...practiceV2Runtime, recommendation: next, recommendationDate: toIsoDate(new Date()) } : null;
  const queue = runtime ? sharedPracticeV2QueueFromRuntime(runtime) : practiceV2Queue;
  const snapshot = buildTrackerStatePayload({ leetcodeImportHistory: history, practiceV2Queue: queue });
  return enqueueRemoteSave(() => performRemoteStateSave(snapshot, (wasCurrent) => {
    trackerStateExtras = { ...trackerStateExtras, leetcodeImportHistory: history };
    practiceV2Queue = queue;
    if (wasCurrent && practiceV2Runtime) {
      if (runtime) practiceV2Runtime = runtime;
      practiceV2Runtime.expectedRevision = currentRevision;
      persistPracticeV2Runtime();
    }
  }));
}

async function removeLeetcodeHistory() {
  if (!canUseLeetcodeImport() || !getLeetcodeHistory().length || settingsDataMutationInFlight || blockTrackerMutationWhileSaving()) return;
  setLeetcodeImportError("");
  // The same flag keeps the dialog open and lets a scan that arrives now wait for review.
  savingLeetcodeImport = true;
  setSettingsDataMutationBusy(true);
  let result = { ok: false };
  let otherTab = false;
  try {
    otherTab = await otherTabPracticing();
    if (!otherTab && !blockTrackerMutationWhileSaving()) result = await commitLeetcodeHistory([]);
  } catch {
    result = { ok: false };
  } finally {
    savingLeetcodeImport = false;
    setSettingsDataMutationBusy(false);
  }
  if (!result.ok) {
    if (pendingLeetcodeImport) openLeetcodeImportReview();
    let message = "Could not remove the imported history. Please try again.";
    if (result.conflict) message = "Another tab saved changes. Reload Settings and try again.";
    if (result.unconfirmed) message = "We couldn’t confirm that the history was removed. Check your connection, then try again.";
    if (otherTab) message = "You have a rep open in another Solve tab. Finish it there, then reload this page. Don’t need that rep? Close that tab, then try again.";
    setLeetcodeImportError(message);
    els.leetcodeImportBody.scrollTop = 0;
    if (!els.leetcodeImportRemoveConfirm.hidden) els.confirmRemoveLeetcodeHistoryBtn.focus();
    return;
  }
  leetcodeHistoryRemoved = true;
  lastImportSummary = "";
  render();
  // A scan that arrived meanwhile stays open, now as a first import.
  if (pendingLeetcodeImport) return openLeetcodeImportReview();
  els.leetcodeImportDialog.close();
  if (getCurrentRoute() === "data") document.querySelector("#leetcodeImportTourBtn").focus({ preventScroll: true });
}

async function applyLeetcodeProgressImport() {
  if (!canUseLeetcodeImport() || !pendingLeetcodeImport || settingsDataMutationInFlight) return;
  const scan = pendingLeetcodeImport;
  const previous = trackerStateExtras;
  let history;
  try {
    history = mergeHostedImportHistory(getLeetcodeHistory(), scan.history);
  } catch {
    setLeetcodeImportError("We couldn’t combine these histories safely. Your saved history and scan are unchanged.");
    return;
  }
  if (scanLooksLikeAnotherAccount(scan.history, getLeetcodeHistory()) && !els.leetcodeImportMismatchConfirm.checked) {
    setLeetcodeImportError("Confirm that this scan is your own LeetCode history before you save.");
    els.leetcodeImportBody.scrollTop = 0;
    return;
  }
  setLeetcodeImportError("");
  const summary = describeSavedImport(getLeetcodeHistory(), history, scan.history,
    scan.completionReported && !scan.stoppedBecause);
  savingLeetcodeImport = true;
  setSettingsDataMutationBusy(true);
  els.applyLeetcodeImportBtn.disabled = true;
  let result;
  try {
    if (await otherTabPracticing()) {
      setLeetcodeImportError("You have a rep open in another Solve tab. Finish it there, then reopen this scan from the extension. Don’t need that rep? Close that tab, then choose Save import again.");
      els.leetcodeImportBody.scrollTop = 0;
      return;
    }
    await earlierSavesDone();
    if (blockTrackerMutationWhileSaving() || pendingLeetcodeImport !== scan) return;
    result = await commitLeetcodeHistory(history);
  } catch {
    result = { ok: false };
  } finally {
    savingLeetcodeImport = false;
    setSettingsDataMutationBusy(false);
  }
  if (!result.ok) {
    trackerStateExtras = previous;
    els.applyLeetcodeImportBtn.disabled = false;
    let message = "Could not save the import. The scan is still available.";
    if (result.conflict) message = "Another tab saved changes. Reload Settings and reopen the scan.";
    if (result.unconfirmed) message = "We couldn’t confirm that the import was saved. Check your connection, then save again. Nothing is added twice.";
    if (result.tooLarge) message = "This import exceeds the tracker’s save limit. The scan is still available.";
    setLeetcodeImportError(message);
    els.leetcodeImportBody.scrollTop = 0;
    return;
  }
  if (pendingLeetcodeImport === scan) {
    pendingLeetcodeImport = null;
    els.leetcodeImportDialog.close();
    const url = new URL(window.location.href);
    if (isLeetcodeImportEntry(url)) {
      url.searchParams.delete("from");
      window.history.replaceState(window.history.state, "", url);
    }
  }
  render();
  leetcodeHistoryRemoved = false;
  lastImportSummary = summary;
  updateLeetcodeImportStatus();
  if (!els.leetcodeImportDialog.open && getCurrentRoute() === "data") els.leetcodeImportPracticeLink.focus({ preventScroll: true });
  if (pendingLeetcodeImport && els.leetcodeImportDialog.open) openLeetcodeImportReview();
  if (scan.id) window.postMessage({ source: "dsa-tracker", type: "LEETCODE_PROGRESS_APPLIED", captureId: scan.id }, window.location.origin);
}

function leetcodeActivityLabel(entry) {
  if (entry.submissions.length) return `${entry.submissions.length} ${entry.submissions.length === 1 ? "submission" : "submissions"} captured`;
  if (entry.activity?.length) return `${entry.activity.length} ${entry.activity.length === 1 ? "day" : "days"} of dated activity`;
  return entry.reportedSubmissions
    ? `Progress summary · ${entry.reportedSubmissions} ${entry.reportedSubmissions === 1 ? "submission" : "submissions"} reported`
    : "Progress summary";
}

function renderLeetcodeHistoryBadge(entry) {
  return entry ? `<button class="mini-pill leetcode-history-link" type="button" data-open-slug="${escapeAttr(canonicalSlug(entry.slug))}">Imported from LeetCode</button>` : "";
}

function renderImportedLeetcodeLibraryRow(problem) {
  const entry = problem.leetcodeImported;
  const titles = `<div class="library-problem-main">
    ${renderUntrackedTitle(problem)}
    <p class="library-problem-meta">
      <span class="difficulty-${escapeAttr(problem.difficulty)}">${escapeHtml(problem.difficulty)}</span>
      <span aria-hidden="true">&middot;</span>
      <span>${escapeHtml(problem.topic)}</span>
      ${renderMembershipBadges(problem, { smallestListOnly: true }) || '<span class="mini-pill">Other</span>'}
    </p>
  </div>`;
  const evidence = `<div class="library-evidence"><span class="evidence-badge evidence-unverified">Imported from LeetCode</span>
    <small>${escapeHtml(leetcodeActivityLabel(entry))}</small></div>`;
  const open = renderLibraryOpenLink(entry.url, problem.title);
  const backfill = BUILT_IN_CATALOG.match?.(problem) ? renderLibraryBackfillButton(problem) : "";
  if (!isFeatureEnabled("practiceV2")) {
    return `<td>${titles}</td><td>${evidence}</td><td>—</td><td>${escapeHtml(problem.difficulty)}</td>
      <td>${escapeHtml(problem.topic)}</td><td>0</td><td>—</td><td><div class="row-actions">${backfill}${open}</div></td>`;
  }
  return `<td class="library-problem-cell">${titles}</td><td class="library-evidence-cell">${evidence}</td>
    <td class="library-review-cell"><div class="library-exact-review"><strong>—</strong><small>No tracker reviews yet</small></div></td>
    <td class="library-action-cell"><div class="library-v2-actions">${renderLibrarySolveButton(problem)}${backfill}${open}</div></td>`;
}

function renderLeetcodeActivity(entry) {
  const activity = window.LeetcodeSessionHistory.getActivity(entry);
  const resultLabel = ({ result, accepted }) => result || (accepted === null ? "Result unavailable" : accepted ? "Accepted" : "Not accepted");
  const submissionsByDate = new Map();
  for (const row of entry.submissions) {
    if (!submissionsByDate.has(row.date)) submissionsByDate.set(row.date, []);
    submissionsByDate.get(row.date).push(row);
  }
  const detail = activity.map((day) => {
    const rows = submissionsByDate.get(day.date) || [];
    const accepted = rows.filter((row) => row.accepted).length;
    const unavailable = rows.filter((row) => row.accepted === null).length;
    const completeDay = rows.length === day.submissions && (accepted > 0) === day.accepted;
    let outcomes = day.accepted ? "Accepted that day" : "No acceptance observed";
    if (completeDay) outcomes = rows.length === 1 ? resultLabel(rows[0]) :
      `${accepted} accepted${unavailable ? ` · ${unavailable} unavailable` : ""}`;
    if (rows.length > 1 && (rows.some((row) => !row.at) ||
      new Set(rows.map((row) => row.at)).size !== rows.length)) outcomes += " · order unavailable";
    const fullDate = formatDate(day.date, { includeYear: true });
    const daySummary = `<span><strong>${escapeHtml(fullDate)}</strong>
      <span>${day.submissions} ${day.submissions === 1 ? "submission" : "submissions"}</span></span>
      <span class="history-row-meta"><small>${escapeHtml(outcomes)}</small></span>`;
    if (!rows.length) return `<div class="history-row">${daySummary}</div>`;
    return `<details class="leetcode-dated-activity"><summary class="history-row">${daySummary}</summary>
      <ul role="list">${rows.map((row) => `<li><time datetime="${escapeAttr(row.date)}">${escapeHtml(fullDate)}</time>
        <strong>${escapeHtml(resultLabel(row))}</strong></li>`).join("")}</ul></details>`;
  }).join("");
  const submissionCount = activity.reduce((total, day) => total + day.submissions, 0);
  let coverage = "";
  if (entry.reportedSubmissions && submissionCount > entry.reportedSubmissions) {
    coverage = `Saved activity includes ${submissionCount} submissions. This differs from the latest Progress summary.`;
  } else if (entry.coverage === "summary") {
    coverage = "We found this problem’s Progress summary. Individual submission details were unavailable.";
  } else if (entry.coverage === "partial") {
    coverage = `The latest scan couldn’t verify every submission detail. Saved dated activity covers ${submissionCount}${entry.reportedSubmissions > submissionCount ? ` of ${entry.reportedSubmissions} reported` : ""} ${submissionCount === 1 && entry.reportedSubmissions <= 1 ? "submission" : "submissions"}.`;
  }
  const acceptance = entry.everAccepted === true ? "Accepted at least once on LeetCode"
    : entry.everAccepted === false ? "No accepted submission found" : "";
  return `<section class="leetcode-history-panel">
    <div class="leetcode-history-heading"><h3>Imported from LeetCode</h3>
      <a class="library-external-link" href="${escapeAttr(entry.url)}" target="_blank" rel="noreferrer">Open on LeetCode ↗</a></div>
    ${entry.reportedSubmissions ? `<p class="modal-copy">${entry.reportedSubmissions} total ${entry.reportedSubmissions === 1 ? "submission" : "submissions"} reported${entry.lastSubmitted ? ` · Last submitted ${escapeHtml(formatDate(entry.lastSubmitted, { includeYear: true }))}` : ""}</p>` : ""}
    ${acceptance ? `<p class="modal-copy">${acceptance}</p>` : ""}
    ${coverage ? `<p class="modal-copy">${escapeHtml(coverage)}</p>` : ""}
    ${detail}</section>`;
}

function clampLeetcodeImportStage(stage) {
  return Math.round(clamp(Number(stage || 0), 0, 2));
}

function earliestHistoryDate(history = []) {
  return history
    .map((entry) => normalizeDate(entry.date))
    .filter(Boolean)
    .sort((a, b) => dateValue(a) - dateValue(b))[0] || "";
}

function normalizeProblem(problem) {
  const title = String(problem.title || "Untitled").trim();
  const url = safeUrl(problem.url || "");
  const titleSlug = canonicalSlug(slugFromUrl(url) || problem.titleSlug || problem.slug || slugifyTitle(title));
  const nextReview = normalizeDate(problem.nextReview || problem.reviewDate || "");
  const rawCompletionCount = Number(problem.completionCount);
  const completionCount = Number.isFinite(rawCompletionCount) ? Math.max(0, Math.trunc(rawCompletionCount)) : 0;
  const listMemberships = mergeMemberships(problem.listMemberships || [], []);
  const inferredStage = Number.isFinite(Number(problem.stage))
    ? Number(problem.stage)
    : intervalToStage(Number(problem.currentIntervalDays || 0)) || inferStageFromCount(completionCount);
  const stage = clampStage(inferredStage);
  const greenStreak = Number.isFinite(Number(problem.greenStreak))
    ? Math.max(0, Number(problem.greenStreak))
    : computeGreenStreak(problem.reviewHistory || []);
  const baseStatus = STATUSES.includes(problem.status) ? problem.status : normalizeStatus(problem.status, completionCount);
  const rawApproaches = Array.isArray(problem.approaches)
    ? problem.approaches
    : (problem.solution?.approach || problem.solution?.timeComplexity || problem.solution?.explanation)
      ? [{
          tier: "interview-optimal",
          title: problem.solution.approach || "Saved solution",
          timeComplexity: problem.solution.timeComplexity || "",
          spaceComplexity: problem.solution.spaceComplexity || "",
          explanation: problem.solution.explanation || "",
        }]
      : [];
  const approaches = rawApproaches
    .map((app) => (STATE_V5?.normalizeProblemApproach ? STATE_V5.normalizeProblemApproach(app, problem.id || "") : app))
    .filter(Boolean);
  const normalized = {
    ...problem,
    id: problem.id || crypto.randomUUID(),
    title,
    titleSlug,
    url,
    status: baseStatus,
    difficulty: normalizeDifficulty(BUILT_IN_CATALOG.match?.({ titleSlug, title })?.difficulty || problem.difficulty),
    topic: canonicalTopic(problem.topic),
    notes: String(problem.notes || ""),
    approaches,
    solution: normalizeSolution(problem.solution),
    firstAttemptAt: normalizeDate(problem.firstAttemptAt || problem.solvedAt || ""),
    reviewHistory: Array.isArray(problem.reviewHistory) ? problem.reviewHistory : [],
    completionCount,
    stage,
    greenStreak,
    complexityKnown: Boolean(problem.complexityKnown),
    currentIntervalDays: Number.isFinite(Number(problem.currentIntervalDays))
      ? Number(problem.currentIntervalDays)
      : STAGES[stage].intervalDays,
    lastReviewedAt: normalizeDate(problem.lastReviewedAt || ""),
    lastGrade: problem.lastGrade || "",
    nextReview,
    importStage: problem.importStage == null ? null : clampLeetcodeImportStage(problem.importStage),
    masteredAt: normalizeDate(problem.masteredAt || ""),
    source: problem.source || "manual",
    listMemberships,
    createdAt: problem.createdAt || new Date().toISOString(),
    updatedAt: problem.updatedAt || new Date().toISOString(),
    solvedAt: problem.solvedAt || "",
  };

  const withoutUntrustedSchedule = isSeenUnverified(normalized)
    ? { ...normalized, nextReview: "" }
    : normalized;
  return applyMasteryStatus(withoutUntrustedSchedule);
}

function canonicalTopic(value) {
  const topic = String(value || "General").trim() || "General";
  if (/^math\s*(?:&|and)\s*geometry$/i.test(topic)) return "Math & Geometry";
  if (/^arrays\s*(?:&|and)\s*hashing$/i.test(topic)) return "Arrays and Hashing";
  return topic;
}

function normalizeSolution(solution = {}) {
  return {
    ...solution,
    approach: String(solution.approach || ""),
    timeComplexity: String(solution.timeComplexity || ""),
    spaceComplexity: String(solution.spaceComplexity || ""),
    explanation: String(solution.explanation || ""),
  };
}

function normalizeStatus(value, completionCount) {
  const status = String(value || "").trim().toLowerCase();
  if (status === "mastered") return "solved";
  if (status === "done" || status === "solved") return completionCount > 0 ? "review" : "todo";
  if (status === "redo" || status === "review") return "review";
  if (status === "solving") return "solving";
  return completionCount > 0 ? "review" : "todo";
}

function normalizeDifficulty(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "easy" || normalized === "e") return "Easy";
  if (normalized === "hard" || normalized === "h") return "Hard";
  return "Medium";
}

function safeUrl(value) {
  const url = String(value || "").trim();
  if (!url) return "";

  try {
    const parsed = new URL(url);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && !parsed.username && !parsed.password ? parsed.href : "";
  } catch {
    return "";
  }
}

function isLeetcodeUrl(value) {
  const url = safeUrl(value);
  return Boolean(url) && ["leetcode.com", "www.leetcode.com"].includes(new URL(url).hostname.toLowerCase());
}

function problemLinkLabel(value) {
  return isLeetcodeUrl(value) ? "Open on LeetCode" : "Open problem";
}

function findProblemByPlan(planProblem) {
  return findProblemBySlug(planProblem.slug) || findProblemByTitle(planProblem.title);
}

function findBuiltInPlan(slug, title) {
  const canonical = canonicalSlug(slug);
  const normalizedTitle = normalizeTitle(title);
  for (const studyList of Object.values(STUDY_LISTS)) {
    const planProblem = studyList.problems.find(
      (problem) => (canonical && canonicalSlug(problem.slug) === canonical) || normalizeTitle(problem.title) === normalizedTitle,
    );
    if (planProblem) return planProblem;
  }
  // Practice also picks from the wider catalog, and those picks have to save like any other.
  return (canonical && BUILT_IN_CATALOG.match?.({ titleSlug: canonical })) || null;
}

function getBuiltInMemberships(slug, title) {
  return BUILT_IN_CATALOG.membershipsFor?.({ titleSlug: slug, title }) || [];
}

function effectiveMemberships(problem) {
  return getBuiltInMemberships(problem?.titleSlug || problem?.slug, problem?.title);
}

function findProblemBySlug(slug) {
  const canonical = canonicalSlug(slug);
  if (!canonical) return null;
  return problems.find((problem) => problemIdentitySlug(problem) === canonical) || null;
}

function findProblemByTitle(title) {
  const normalized = normalizeTitle(title);
  return problems.find((problem) => normalizeTitle(problem.title) === normalized) || null;
}

function isAttempted(problem) {
  return Number(problem.completionCount || 0) > 0 || Boolean(problem.firstAttemptAt || problem.lastReviewedAt);
}

function hasProperGradeHistory(problem) {
  return isProperGrade(problem?.lastGrade) ||
    (problem?.reviewHistory || []).some((entry) => isProperGrade(entry.grade));
}

function isSeenUnverified(problem) {
  if (!problem || hasProperGradeHistory(problem)) return false;
  const hasImportedContext = (problem.reviewHistory || []).some((entry) => entry.grade === "imported") ||
    problem.lastGrade === "imported" ||
    problem.source === "csv" ||
    problem.source === "leetcode-progress";
  return hasImportedContext && isAttempted(problem);
}

function problemDisplayStatus(problem) {
  return isSeenUnverified(problem) ? "Seen, unverified" : statusLabel(problem.status);
}

function problemDisplayStage(problem) {
  if (!isSeenUnverified(problem)) return stageName(problem.stage);
  return isFeatureEnabled("practiceV2") ? "Assessment pending" : "Cold check needed";
}

function problemDisplayReview(problem) {
  const familiarity = latestActiveFamiliarityEntry(problem);
  if (familiarity?.eligibleAgainAt && familiarity.eligibleAgainAt > toIsoDate(new Date())) {
    return `From ${formatDate(familiarity.eligibleAgainAt)}`;
  }
  return isSeenUnverified(problem) ? "Not scheduled" : formatDate(problem.nextReview);
}

function isMastered(problem) {
  if (isSeenUnverified(problem)) return false;
  return problem.status === "solved" || Boolean(problem.masteredAt);
}

function applyMasteryStatus(problem) {
  const mastered = isMasteryEligible(problem);
  return {
    ...problem,
    status: mastered ? "solved" : isAttempted(problem) ? "review" : problem.status === "solving" ? "solving" : "todo",
    masteredAt: mastered ? problem.masteredAt || toIsoDate(new Date()) : "",
    solvedAt: mastered ? problem.solvedAt || new Date().toISOString() : problem.solvedAt || "",
  };
}

function isMasteryEligible(problem) {
  if (isSeenUnverified(problem)) return false;
  const attempts = countMasteryEligibleAttempts(problem);
  const threshold = MASTERY_ATTEMPT_THRESHOLDS[problem.difficulty] || MASTERY_ATTEMPT_THRESHOLDS.Medium;
  const recent = (problem.reviewHistory || []).filter((entry) => entry.source !== "leetcode-progress").slice(-3);
  const hasRecentRed = recent.some((entry) => entry.grade === "red");
  const firstAttemptAt = problem.firstAttemptAt || problem.reviewHistory?.[0]?.date || "";
  const daysSinceFirstAttempt = firstAttemptAt
    ? Math.floor((dateOnly(new Date()) - parseIsoDate(firstAttemptAt)) / 86400000)
    : 0;

  return (
    attempts >= threshold &&
    Number(problem.greenStreak || 0) >= 2 &&
    clampStage(problem.stage) >= 4 &&
    daysSinceFirstAttempt >= 14 &&
    !hasRecentRed &&
    Boolean(problem.complexityKnown)
  );
}

function countMasteryEligibleAttempts(problem) {
  const history = Array.isArray(problem.reviewHistory) ? problem.reviewHistory : [];
  if (history.length === 0) return Number(problem.completionCount || 0);

  return history.filter((entry) => {
    if (isProperGrade(entry.grade)) return true;
    return entry.grade === "imported" && entry.source !== "leetcode-progress";
  }).length;
}

function getBlindOrder(problem) {
  return getCatalogOrder(problem, "blind75");
}

function getStudyListOrder(problem, studyList) {
  return getCatalogOrder(problem, studyList.membership);
}

function getCatalogOrder(problem, scope = "all") {
  const canonical = BUILT_IN_CATALOG.match(problem);
  if (scope === "leetcode") {
    // Most liked on LeetCode first.
    const rank = Number(canonical?.popularityRank);
    return Number.isInteger(rank) && rank > 0 ? rank : Number.MAX_SAFE_INTEGER;
  }
  const membership = scope === "all" ? "neetcode250" : scope;
  const order = Number(canonical?.listOrders?.[membership]);
  return Number.isInteger(order) && order > 0 ? order : Number.MAX_SAFE_INTEGER;
}

function mergeMemberships(a = [], b = []) {
  return [...new Set([...(a || []), ...(b || [])].filter(Boolean))];
}

function inferStageFromCount(count) {
  const numeric = Number(count);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  if (numeric === 1) return 1;
  if (numeric === 2) return 2;
  if (numeric === 3) return 3;
  return 4;
}

function intervalToStage(days) {
  const index = STAGES.findIndex((stage) => stage.intervalDays === days);
  return index >= 0 ? index : 0;
}

function clampStage(stage) {
  return Math.round(clamp(Number(stage || 0), 0, STAGES.length - 1));
}

function stageLabel(stage) {
  return STAGES[clampStage(stage)].label;
}

function stageName(stage) {
  const index = clampStage(stage);
  return `${STAGES[index].label} (Stage ${index})`;
}

function compactStageName(stage) {
  const index = clampStage(stage);
  const labels = ["Learning", "Recall", "Pattern", "Transfer", "Durable", "Maint."];
  return `S${index} ${labels[index]}`;
}

function computeGreenStreak(history) {
  let streak = 0;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i]?.grade !== "green") break;
    streak += 1;
  }
  return streak;
}

function getDaysOverdue(value) {
  if (!value) return 0;
  return Math.max(0, Math.floor((dateOnly(new Date()) - parseIsoDate(value)) / 86400000));
}

function reviewTimingLabel(value) {
  if (!value) return "not scheduled";
  const daysOverdue = getDaysOverdue(value);
  if (daysOverdue > 0) return `${daysOverdue} ${daysOverdue === 1 ? "day" : "days"} overdue`;
  if (isReviewDue(value)) return "due today";
  return `due ${formatDate(value)}`;
}


function statusLabel(status) {
  const labels = {
    todo: "Unattempted",
    solving: "Learning",
    solved: "Mastered",
    review: "Reviewing",
  };
  return labels[status] || status;
}

function formatDate(value, { includeYear = false } = {}) {
  const normalized = normalizeDate(value);
  const date = parseIsoDate(normalized);
  if (Number.isNaN(date.getTime())) return "Not set";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", ...(includeYear ? { year: "numeric" } : {}) }).format(date);
}

function formatMonth(value) {
  const date = parseIsoDate(normalizeDate(value));
  return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(date);
}

function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "just now";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function isValidCalendarParts(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
}

function formatCalendarParts(year, month, day) {
  if (!isValidCalendarParts(year, month, day)) return "";
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function normalizeDate(value) {
  const date = String(value || "").trim();
  if (!date || /^\d+$/.test(date)) return "";
  const ymd = date.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymd) return formatCalendarParts(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
  const mdy = date.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})$/);
  if (mdy) {
    const rawYear = Number(mdy[3]);
    const year = mdy[3].length === 2 ? (rawYear <= 69 ? 2000 + rawYear : 1900 + rawYear) : rawYear;
    return formatCalendarParts(year, Number(mdy[1]), Number(mdy[2]));
  }
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  return formatCalendarParts(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
}

function parseIsoDate(value) {
  return new Date(`${value}T00:00:00`);
}

function isReviewDue(value) {
  if (!value) return false;
  return parseIsoDate(value) <= dateOnly(new Date());
}

function dateOnly(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfWeekMonday(date) {
  const start = dateOnly(date);
  const day = start.getDay();
  const daysSinceMonday = (day + 6) % 7;
  start.setDate(start.getDate() - daysSinceMonday);
  return start;
}

function dateValue(value) {
  return value ? parseIsoDate(value).getTime() : Number.MAX_SAFE_INTEGER;
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function slugFromUrl(url) {
  const match = String(url || "").match(/leetcode\.com\/problems\/([^/?#]+)/i);
  return canonicalSlug(match?.[1] || "");
}

function leetcodeUrl(slug) {
  return slug ? `https://leetcode.com/problems/${slug}/` : "";
}

function slugifyTitle(title) {
  return canonicalSlug(
    normalizeTitle(title)
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, ""),
  );
}

function problemIdentitySlug(problem) {
  return canonicalSlug(slugFromUrl(problem.url) || problem.titleSlug || problem.slug || slugifyTitle(problem.title));
}

function canonicalSlug(slug) {
  return window.CatalogMemberships?.canonicalSlug(slug) ?? String(slug || "").trim().toLowerCase().replace(/\/+$/g, "");
}

function normalizeTitle(title) {
  return String(title || "")
    .toLowerCase()
    .replace(/\bsoduku\b/g, "sudoku")
    .replace(/\bstrings\b/g, "strings")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

function cloneState(value) {
  return JSON.parse(JSON.stringify(value));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("`", "&#096;");
}


// Short explanations of Solve's own words. A button with data-term shows one on hover, focus, tap or click.
const TERMS = {
  rep: ["Graded rep", "One try at a problem that you rated when you finished."],
  independent: ["Independent", "You solved it on your own, without help."],
  newMedium: ["New Mediums solved alone", "Your last 20 first tries at Mediums you had never submitted on LeetCode, imported or marked familiar. Tries where you didn’t say whether you had help, or whose imported history is incomplete, aren’t counted. A try is checked when an import made after it shows no earlier submission."],
  velocity: ["Velocity", "How many problems you get through in a week, averaged over the last 4 weeks."],
  newlyIndependent: ["Newly independent", "Problems you solved cleanly on your own for the first time."],
  review: ["Review", "Any rated try at a problem you’ve already tried before."],
  practicedSkill: ["Practiced skill", "You rated at least one problem in this topic in the last 30 days."],
  independentSkill: ["Independent skill", "You solved at least one problem in this topic cleanly on your own in the last 30 days."],
  transfer: ["Transfer", "You know the idea, not just one answer: in the last 30 days you solved two or more problems in this topic on your own, including one Solve picked to test it. These come up in Practice by themselves."],
  efficient: ["Efficient solutions", "All time. Of the solved problems where you recorded efficiency, how many reached the time and space complexity an interviewer expects."],
  studyList: ["Study list progress", "How many problems on each list you’ve tried. Independent: you solved it cleanly on your own. Developing: you tried it in the period shown, but not cleanly on your own."],
  // Examples for "Was anything hard?", about a problem solved alone in about the target time.
  hardApproach: ["Finding the approach", "Example, merging overlapping ranges: you thought of sorting them first without help, but only after trying other ideas."],
  hardSteps: ["Working out the exact steps", "Example, merging overlapping ranges: you soon knew to sort first, but had to work out how to tell when two overlap, or where the merged range should end."],
  hardCode: ["Getting the code right", "Example, merging overlapping ranges: you could say every correct step before coding, but it took real debugging, like fixing a wrong index or a skipped last range."],
  // Examples for "What went wrong?". The first four use the same problem, so they show the difference.
  problemApproach: ["Finding an approach was hard", "Example, merging overlapping ranges: you didn’t think of sorting them first, or only saw it after a long time or a hint."],
  problemWrong: ["My approach was wrong or not efficient enough", "Example, merging overlapping ranges: you compared every pair, which was too slow. Or you used a method that gives wrong answers and had to change it."],
  problemSteps: ["I had the right idea, but working out the exact steps was hard", "Example, merging overlapping ranges: you knew to sort first, but had to work out how to tell when two overlap, or where the merged range should end."],
  problemCode: ["I knew the steps, but getting the code right was hard", "Example, merging overlapping ranges: you could say every correct step before coding, but the code did something else, like using the wrong index or skipping the last range."],
  problemSlow: ["I was never stuck, just slow throughout", "You had no real mistakes, but every part was a little slow and you went past the target time. If one part took most of the time, pick the answer for that part instead. This one can’t be combined with the others."],
  problemOther: ["Something else", "You misread the question, forgot syntax, were interrupted, or spent extra time cleaning up code that already worked. Write what happened in the note."],
  evidence: ["Latest result", "How your last rated try went. Independent: solved cleanly on your own. Assisted: you needed help. Needs repair: you couldn’t solve it."],
};

(function setUpTermTips() {
  const tip = document.createElement("div");
  tip.id = "termTip";
  tip.className = "term-tip-card";
  tip.setAttribute("role", "tooltip");
  // Browsers without popovers show the same card as a plain fixed element.
  const popover = typeof tip.showPopover === "function";
  if (popover) tip.setAttribute("popover", "manual");
  else tip.hidden = true;
  document.body.append(tip);
  let owner = null;
  let pinned = false;
  let timer = 0;

  document.querySelectorAll(".term-tip").forEach((button) => {
    button.setAttribute("aria-label", `What does “${TERMS[button.dataset.term][0]}” mean?`);
  });

  function hide() {
    clearTimeout(timer);
    owner?.removeAttribute("aria-describedby");
    owner = null;
    pinned = false;
    if (!popover) tip.hidden = true;
    else if (tip.matches(":popover-open")) tip.hidePopover();
  }
  function show(button) {
    clearTimeout(timer);
    if (owner === button) return;
    hide();
    const term = TERMS[button.dataset.term];
    if (!term) return;
    owner = button;
    tip.textContent = term[1];
    button.setAttribute("aria-describedby", tip.id);
    // An open dialog hides everything outside it from screen readers, so the tip lives next to its button.
    (button.closest("dialog") || document.body).append(tip);
    if (popover) tip.showPopover();
    else tip.hidden = false;
    place();
  }
  function place() {
    const box = owner.getBoundingClientRect();
    if (!box.width || box.bottom <= 0 || box.top >= window.innerHeight) return hide();
    const { offsetWidth: width, offsetHeight: height } = tip;
    const edge = document.documentElement.clientWidth - 12;
    // Beside a list of answers, so it doesn't cover the others.
    const list = owner.closest(".multi-select-options")?.getBoundingClientRect();
    if (list && list.right + 8 + width <= edge) {
      tip.style.left = `${list.right + 8}px`;
      tip.style.top = `${Math.max(12, Math.min(box.top + box.height / 2 - height / 2, window.innerHeight - 12 - height))}px`;
      return;
    }
    tip.style.left = `${Math.max(12, Math.min(box.left + box.width / 2 - width / 2, edge - width))}px`;
    tip.style.top = `${box.top - height - 8 >= 8 ? box.top - height - 8 : box.bottom + 8}px`;
  }
  const button = (event) => event.target.closest?.(".term-tip");
  document.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch") return;
    if (button(event)) show(button(event));
    else if (event.target === tip) clearTimeout(timer);
    else if (owner && !pinned) {
      clearTimeout(timer);
      timer = setTimeout(hide, 150);
    }
  });
  document.addEventListener("focusin", (event) => {
    if (button(event)?.matches(":focus-visible")) show(button(event));
    else if (owner && event.target !== owner) hide();
  });
  document.addEventListener("focusout", (event) => { if (button(event) === owner && !pinned) hide(); });
  document.addEventListener("click", (event) => {
    const clicked = button(event);
    if (!clicked) {
      if (owner && event.target !== tip) hide();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (owner === clicked && pinned) hide();
    else {
      show(clicked);
      pinned = true;
    }
  }, true);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !owner) return;
    event.preventDefault();
    event.stopPropagation();
    hide();
  }, true);
  // Tabbing to a button can scroll it into view, so the tip follows it instead of closing.
  window.addEventListener("scroll", () => { if (owner) place(); }, true);
  window.addEventListener("resize", hide);
})();
