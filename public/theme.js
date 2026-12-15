export function initializeTheme() {
  const $ = (selector) => document.querySelector(selector);
  const preference = window.matchMedia("(prefers-color-scheme: dark)");
  let savedTheme;
  try {
    savedTheme = localStorage.getItem("atlas-theme");
  } catch {}
  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const dark = theme === "dark";
    $("#favicon").href = new URL(dark ? "./favicon-dark.ico" : "./favicon.ico", import.meta.url).href;
    $("#theme-toggle").setAttribute("aria-pressed", String(dark));
    $("#theme-toggle").setAttribute(
      "aria-label",
      dark ? "Switch to light mode" : "Switch to dark mode",
    );
    $("#theme-toggle").title = dark
      ? "Switch to light mode"
      : "Switch to dark mode";
    $("#theme-toggle").innerHTML =
      '<svg class="theme-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">' +
      (dark
        ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
        : '<path d="M20.5 13a8.5 8.5 0 0 1-9.5-9.5A8.5 8.5 0 1 0 20.5 13Z"/>') +
      "</svg>";
  }
  setTheme(
    savedTheme === "dark" || savedTheme === "light"
      ? savedTheme
      : preference.matches
        ? "dark"
        : "light",
  );
  $("#theme-toggle").onclick = () => {
    savedTheme =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    setTheme(savedTheme);
    try {
      localStorage.setItem("atlas-theme", savedTheme);
    } catch {}
  };
  preference.addEventListener("change", (e) => {
    if (!savedTheme) setTheme(e.matches ? "dark" : "light");
  });
}
