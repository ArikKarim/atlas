import { mountGlobe } from "./globe.js";

// Keep the decoration independent of password validation and session restoration.
const gate = document.getElementById("password-gate");
if (gate) {
  const stop = mountGlobe(gate.querySelector(".globe-stage"));
  const removal = new MutationObserver(() => {
    if (gate.isConnected) return;
    removal.disconnect();
    stop();
  });
  removal.observe(gate.parentNode, { childList: true });
}
