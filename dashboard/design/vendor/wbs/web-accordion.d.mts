export function resolveAccordionSection<Key extends string>(
  sections: readonly Key[],
  saved: Key | null | undefined,
  defaultSection: Key | undefined,
): Key | null;

export function toggleAccordionSection<Key extends string>(
  open: Key | null,
  section: Key,
): Key | null;

export function bindAccordionHeader(
  button: HTMLButtonElement,
  expanded: boolean,
  panelId?: string,
): void;
