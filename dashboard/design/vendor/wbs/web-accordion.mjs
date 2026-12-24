/**
 * Resolve a single open section. Undefined uses the default. Null keeps all closed.
 * @template {string} Key
 * @param {readonly Key[]} sections
 * @param {Key | null | undefined} saved
 * @param {Key | undefined} defaultSection
 * @returns {Key | null}
 */
export function resolveAccordionSection(sections, saved, defaultSection) {
  if (saved === null) return null;
  if (saved !== undefined && sections.includes(saved)) return saved;
  return defaultSection !== undefined && sections.includes(defaultSection) ? defaultSection : null;
}

/**
 * @template {string} Key
 * @param {Key | null} open
 * @param {Key} section
 * @returns {Key | null}
 */
export function toggleAccordionSection(open, section) {
  return open === section ? null : section;
}

/**
 * Bind state to a native button. Supply a panel ID when the panel has a wrapper.
 * @param {HTMLButtonElement} button
 * @param {boolean} expanded
 * @param {string} [panelId]
 */
export function bindAccordionHeader(button, expanded, panelId) {
  button.type = "button";
  button.setAttribute("aria-expanded", String(expanded));
  if (panelId) button.setAttribute("aria-controls", panelId);
  else button.removeAttribute("aria-controls");
}
