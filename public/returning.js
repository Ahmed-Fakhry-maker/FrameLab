// Runs before the landing page is drawn. People with saved work go straight to it.
// Links to the landing page itself use "/?home".
(() => {
  try {
    if (new URLSearchParams(location.search).has("home")) return;
    if (localStorage.getItem("framelab-project-v2") || localStorage.getItem("framelab-project")) location.replace("/editor/");
  } catch { /* Storage can be turned off. */ }
})();
