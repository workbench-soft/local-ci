const variants = new Set(["primary", "secondary", "quiet", "danger"]);

function appendIcon(button, icon) {
  if (!icon) return;
  if (icon.localName !== "svg" || icon.namespaceURI !== "http://www.w3.org/2000/svg") {
    throw new TypeError("Expected a decorative SVG icon");
  }
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  icon.classList.add("wbs-button-icon");
  button.append(icon);
}

export function createActionButton(document, options) {
  const {
    label,
    variant = "secondary",
    leadingIcon,
    trailingIcon,
    busyMessage,
    onActivate,
    disabled = false,
    busy = false,
  } = options;
  if (typeof label !== "string" || !label.trim() || !variants.has(variant)) {
    throw new TypeError("Expected a visible label and a named button variant");
  }
  if (typeof onActivate !== "function") throw new TypeError("Expected an action callback");
  if (busyMessage !== undefined && (typeof busyMessage !== "string" || !busyMessage.trim())) {
    throw new TypeError("Expected a localized busy message");
  }
  const root = document.createElement("span");
  root.className = "wbs-button-root";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "wbs-button";
  button.dataset.variant = variant;
  appendIcon(button, leadingIcon);
  const text = document.createElement("span");
  text.className = "wbs-button-label";
  text.textContent = label;
  button.append(text);
  appendIcon(button, trailingIcon);
  if (busyMessage) {
    const progress = document.createElement("span");
    progress.className = "wbs-button-progress";
    progress.setAttribute("aria-hidden", "true");
    progress.textContent = busyMessage;
    button.append(progress);
  }
  const status = document.createElement("span");
  status.className = "wbs-button-status";
  status.setAttribute("role", "status");
  root.append(button, status);

  let isBusy = false;
  function setBusy(next) {
    next = Boolean(next);
    if (next && !busyMessage) throw new TypeError("Busy actions require a localized message");
    if (next === isBusy) return;
    isBusy = next;
    if (next) {
      button.setAttribute("aria-busy", "true");
      button.setAttribute("aria-disabled", "true");
    } else {
      button.removeAttribute("aria-busy");
      button.removeAttribute("aria-disabled");
    }
    status.textContent = next ? busyMessage : "";
  }
  function setDisabled(next) {
    button.disabled = Boolean(next);
  }
  button.addEventListener("click", (event) => {
    if (isBusy || button.disabled) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    onActivate(event);
  });
  setDisabled(disabled);
  setBusy(busy);
  return { element: root, button, setBusy, setDisabled };
}
