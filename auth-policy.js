function parseAllowedEmails(value = "") {
  return new Set(
    String(value)
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

function verifiedGoogleEmail(profile) {
  const emails = Array.isArray(profile?.emails) ? profile.emails : [];
  const verified = emails.find((email) => email?.verified === true && email.value);
  return String(verified?.value || "").trim().toLowerCase();
}

function isEmailAllowed(email, allowedEmails) {
  return allowedEmails instanceof Set && allowedEmails.has(String(email || "").trim().toLowerCase());
}

module.exports = { isEmailAllowed, parseAllowedEmails, verifiedGoogleEmail };
