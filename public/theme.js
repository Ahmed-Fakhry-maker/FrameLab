// Runs before the page is drawn, so a saved dark theme does not flash white.
(() => {
  let saved = null;
  try { saved = localStorage.getItem("framelab-theme"); } catch { /* Storage can be turned off. */ }
  const theme = saved === "light" || saved === "dark" ? saved
    : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').setAttribute("content", theme === "dark" ? "#161d26" : "#ffffff");
})();
