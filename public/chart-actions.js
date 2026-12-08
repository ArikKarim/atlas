import { chartSvg, chartCsv, patternsHash } from "./chart-export.js";
import { saveFile } from "./download.js";
async function pngBlob(svg) {
  const url = URL.createObjectURL(
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
  );
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(Error("Image could not be rendered"));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth * 2;
    canvas.height = image.naturalHeight * 2;
    const context = canvas.getContext("2d");
    if (!context) throw Error("Image export unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(Error("Image could not be exported")),
        "image/png",
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
let shareDialog;
const appearance = () =>
  document.documentElement.dataset.theme === "dark" ? "dark" : "light";
function shareOptions(spec, chamber) {
  if (!shareDialog) {
    shareDialog = document.createElement("dialog");
    shareDialog.className = "chart-share-dialog";
    shareDialog.setAttribute("aria-labelledby", "share-chart-title");
    document.body.append(shareDialog);
    shareDialog.addEventListener("click", (e) => {
      if (e.target === shareDialog) shareDialog.close();
    });
  }
  shareDialog.innerHTML =
    '<div class="share-dialog-header"><h2 id="share-chart-title"></h2><button type="button" class="share-close" aria-label="Close sharing options"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><p class="share-chart-name"></p><div class="share-preview" aria-label="Chart export preview"></div><p class="share-appearance"></p><div class="share-options" role="group" aria-label="Sharing options"></div>';
  shareDialog.querySelector("h2").textContent = "Share chart";
  shareDialog.querySelector(".share-chart-name").textContent =
    spec.title + " · " + spec.scope;
  shareDialog.querySelector(".share-close").onclick = () => shareDialog.close();
  shareDialog.querySelector(".share-preview").innerHTML = chartSvg(
    spec,
    appearance(),
  );
  shareDialog.querySelector(".share-appearance").textContent =
    (appearance() === "dark" ? "Dark" : "Light") +
    " appearance · © 2026 Arik Karim";
  const bar = shareDialog.querySelector(".share-options");
  const status = document.createElement("span");
  status.className = "chart-action-status";
  status.setAttribute("role", "status");
  for (const format of ["PNG", "SVG", "CSV"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "plain";
    button.textContent =
      format === "PNG"
        ? "PNG image"
        : format === "SVG"
          ? "SVG vector"
          : "CSV data";
    button.setAttribute(
      "aria-label",
      "Download " + format + " of " + spec.title,
    );
    button.title =
      "Download " +
      (format === "PNG"
        ? "high-resolution image"
        : format === "SVG"
          ? "vector image"
          : "chart data");
    button.onclick = async () => {
      button.disabled = true;
      status.textContent = "Preparing " + format + "…";
      try {
        const name = spec.filename ||
          "atlas-" +
          spec.id +
          "-" +
          (chamber ? chamber.toLowerCase() : "all-chambers");
        if (format === "PNG")
          saveFile(name + ".png", await pngBlob(chartSvg(spec, appearance())));
        else if (format === "SVG")
          saveFile(
            name + ".svg",
            new Blob([chartSvg(spec, appearance())], {
              type: "image/svg+xml;charset=utf-8",
            }),
          );
        else
          saveFile(
            name + ".csv",
            new Blob([chartCsv(spec)], { type: "text/csv;charset=utf-8" }),
          );
        status.textContent = format + " downloaded.";
      } catch {
        status.textContent = "Export failed. Please try another format.";
      } finally {
        button.disabled = false;
      }
    };
    bar.append(button);
  }
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "plain";
  copy.textContent = "Copy link";
  copy.setAttribute("aria-label", "Copy link to " + spec.title);
  copy.title = "Copy a link to this chart and its current filters";
  copy.onclick = async () => {
    const url = new URL(location.href);
    url.hash = spec.shareHash || patternsHash(chamber, spec.id);
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = ["localhost", "127.0.0.1"].includes(url.hostname)
        ? "Local chart link copied."
        : "Chart link copied.";
    } catch {
      status.textContent = "Copy this chart link:";
      let input = bar.querySelector("input");
      if (!input) {
        input = document.createElement("input");
        input.className = "chart-link-field";
        input.readOnly = true;
        input.setAttribute("aria-label", "Chart link");
        bar.append(input);
      }
      input.value = url.href;
      input.select();
    }
  };
  bar.append(copy, status);
  shareDialog.showModal();
}
export function addChartActions(panel, spec, chamber, currentSpec = () => spec) {
  panel.id = spec.id;
  const bar = document.createElement("div");
  bar.className = "chart-actions";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "plain";
  button.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 16V3m-4 4 4-4 4 4M5 13v7h14v-7"/></svg><span>Share</span>';
  button.title = "Share chart";
  button.setAttribute("aria-label", "Share " + spec.title);
  button.setAttribute("aria-haspopup", "dialog");
  button.onclick = () => shareOptions(currentSpec(), chamber);
  bar.append(button);
  panel.append(bar);
}
