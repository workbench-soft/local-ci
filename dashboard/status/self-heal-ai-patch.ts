import { aiPath, type Source } from './self-heal-ai-context.ts';

type Edit = { path: string; old: string; new: string };

const suppression =
  /(?:@ts-ignore|@ts-nocheck|@ts-expect-error|eslint-disable|oxlint-disable|noinspection|nolint|#\s*noqa|#\s*type:\s*ignore|@Suppress|#\s*\[\s*allow|\.skip\s*\(|\.only\s*\()/gi;
const privileged =
  /(?:\b(?:eval|exec|execFile|spawn|subprocess|system|popen|fetch|WebSocket|XMLHttpRequest|curl|wget)\s*\(|child_process|https?:\/\/|process\.env|os\.environ)/gi;

function additions(before: string, after: string, pattern: RegExp): boolean {
  const old = before.match(pattern) ?? [];
  const fresh = after.match(pattern) ?? [];
  return fresh.some(
    (word) => fresh.filter((item) => item === word).length > old.filter((item) => item === word).length,
  );
}

/** Only small, unique, complete-line replacements in supplied application source files. */
export function applyAiProposal(raw: string, sources: Source[]): Source[] {
  const parsed = JSON.parse(raw) as { edits?: Edit[] };
  if (!Array.isArray(parsed.edits) || !parsed.edits.length || parsed.edits.length > 6)
    throw new Error('AI did not propose a bounded source patch');
  const files = new Map(sources.map((file) => [file.path, file.text]));
  const changed = new Set<string>();
  let lines = 0;
  for (const edit of parsed.edits) {
    if (
      typeof edit.path !== 'string' ||
      typeof edit.old !== 'string' ||
      typeof edit.new !== 'string' ||
      !edit.old ||
      edit.old === edit.new ||
      !aiPath(edit.path)
    )
      throw new Error('Invalid AI source edit');
    const text = files.get(edit.path);
    if (text === undefined) throw new Error('AI tried to edit a file outside its diagnostic context');
    const start = text.indexOf(edit.old);
    if (
      start < 0 ||
      start !== text.lastIndexOf(edit.old) ||
      (start > 0 && text[start - 1] !== '\n') ||
      (!edit.old.endsWith('\n') && start + edit.old.length !== text.length)
    )
      throw new Error('AI source replacement is ambiguous or not complete lines');
    if (additions(edit.old, edit.new, suppression) || additions(edit.old, edit.new, privileged))
      throw new Error('AI tried to add a suppression, network call or privileged operation');
    lines += edit.old.split('\n').length + edit.new.split('\n').length;
    if (lines > 120 || changed.size + Number(!changed.has(edit.path)) > 3 || edit.new.length > 12_000)
      throw new Error('AI patch is too large');
    files.set(edit.path, text.slice(0, start) + edit.new + text.slice(start + edit.old.length));
    changed.add(edit.path);
  }
  return [...changed].map((path) => ({ path, text: files.get(path)! }));
}
