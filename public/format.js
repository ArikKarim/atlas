export const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );

export const formatDate = (value) =>
  value
    ? new Date(value + "T12:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Not recorded";

export const reviewedDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "America/New_York",
      })
    : "Not recorded";

const cosponsorOrder = new Intl.Collator("en", {
  sensitivity: "base",
  ignorePunctuation: true,
});
export function sortCosponsors(value) {
  const surname = name => name.replace(/\s*\([^)]*\)\s*$/, "").trim();
  return String(value ?? "")
    .split(";")
    .map(name => name.trim())
    .filter(Boolean)
    .sort((a, b) => cosponsorOrder.compare(surname(a), surname(b)) || cosponsorOrder.compare(a, b))
    .join("; ");
}

export function csvRows(rows) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value ?? "");
          return (
            '"' +
            (/^[=+@\-\t\r]/.test(text) ? "'" : "") +
            text.replace(/"/g, '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
}
