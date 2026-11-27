import * as React from 'react';

/*
 * Lesson text as React text nodes (Slice 3.5c): `## ` starts a heading, `- ` a list item, a blank line ends a
 * paragraph, and every other line belongs to the paragraph it is in. Nothing else is interpreted — no HTML, no inline
 * markup, no markdown library — so whatever an author pastes (a `<script>`, a link) is shown as the characters it is.
 */

export type TextBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'paragraph'; text: string };

export function parseLessonText(body: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: 'paragraph', text: paragraph.join('\n') });
    if (list.length) blocks.push({ kind: 'list', items: list });
    paragraph = [];
    list = [];
  };
  for (const raw of body.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    if (line.startsWith('## ') && line.slice(3).trim()) {
      flush();
      blocks.push({ kind: 'heading', text: line.slice(3).trim() });
    } else if (line.startsWith('- ') && line.slice(2).trim()) {
      if (paragraph.length) flush();
      list.push(line.slice(2).trim());
    } else if (!line.trim()) {
      flush();
    } else {
      if (list.length) flush();
      paragraph.push(line.trim());
    }
  }
  flush();
  return blocks;
}

/** Headings sit one level under the lesson's own title (`level`). */
export function LessonText({ body, level = 3 }: { body: string; level?: 3 | 4 }) {
  const Heading = level === 3 ? 'h3' : 'h4';
  return (
    <div className="flex max-w-prose flex-col gap-3 text-base leading-relaxed break-words">
      {parseLessonText(body).map((block, i) =>
        block.kind === 'heading' ? (
          <Heading key={i} className="mt-2 text-lg font-semibold">
            {block.text}
          </Heading>
        ) : block.kind === 'list' ? (
          <ul key={i} className="list-disc space-y-1 pl-6">
            {block.items.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        ) : (
          <p key={i} className="whitespace-pre-line">
            {block.text}
          </p>
        ),
      )}
    </div>
  );
}

/**
 * The link a preview may open: an `https:` address with a host and no credentials, else null. The API refuses
 * anything else on save (D-136); this check stands on its own, so a bad stored value is never turned into an `href`.
 * `host` is the WHATWG form — internationalised names in punycode (`xn--…`), so a look-alike domain is visible.
 */
export function safeHttpsLink(value: string | null): { href: string; host: string } | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
    return { href: url.href, host: url.host };
  } catch {
    return null;
  }
}
