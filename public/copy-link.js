export async function copyLink(path, status, label) {
  const url = new URL(path, location.href).href;
  status.replaceChildren();
  try {
    await navigator.clipboard.writeText(url);
    status.textContent = label + " copied.";
  } catch {
    const input = document.createElement("input");
    input.readOnly = true;
    input.setAttribute("aria-label", label);
    input.value = url;
    status.append(input);
    input.select();
  }
}
