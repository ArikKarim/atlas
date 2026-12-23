import { animateGlobe } from "./landing.js";

// Keep the decoration independent of password validation and session restoration.
const gate = document.getElementById("password-gate");
if (gate) {
  const stage = gate.querySelector(".globe-stage");
  stage.hidden = false;
  const stop = animateGlobe(stage.querySelector(".globe"), stage.querySelector(".flight"));
  const removal = new MutationObserver(() => {
    if (gate.isConnected) return;
    removal.disconnect();
    stop();
  });
  removal.observe(gate.parentNode, { childList: true });
}
