import type { Hint, Status, Warning } from 'hafas-client';
import type { Notice } from '../../types/index.js';

type Remark = Hint | Status | Warning;

// A departure can carry a dozen remarks, nearly all of them `hint`s that never
// change ("bicycles allowed", "wheelchair accessible", fare zones). Riders only
// need what's different today: `warning`s (construction, disruption) and
// `status` remarks ("stop cancelled", "replacement service").
const SHOWN_TYPES = new Set(['warning', 'status']);
const MAX_NOTICES = 3;
// Some networks paste whole press releases into a warning.
const MAX_TEXT_LENGTH = 400;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

// Linear-time HTML tag stripper (avoids quadratic backtracking on long runs
// of `<` without a closing `>`). Turns <br> / <br/> into a space and drops
// all other tags, preserving unmatched trailing `<` as literal text.
function stripHtmlTags(html: string): string {
  let out = '';
  let i = 0;
  while (i < html.length) {
    const open = html.indexOf('<', i);
    if (open === -1) {
      out += html.slice(i);
      break;
    }
    if (open > i) out += html.slice(i, open);
    const close = html.indexOf('>', open + 1);
    if (close === -1) {
      out += html.slice(open);
      break;
    }
    const tag = html.slice(open + 1, close);
    if (/^br\s*\/?$/i.test(tag)) out += ' ';
    i = close + 1;
  }
  return out;
}

// Warning texts are HTML fragments: <br>, <a href>, &nbsp; and the like.
function plainText(html: string | undefined): string {
  if (!html) return '';
  const text = stripHtmlTags(html)
    .replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (match, entity: string) => {
      if (!entity.startsWith('#')) return ENTITIES[entity.toLowerCase()] ?? match;
      const hex = entity[1] === 'x' || entity[1] === 'X';
      const codePoint = parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      // A malformed entity from a network stays as text rather than throwing
      // and failing every board that carries the remark.
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    })
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > MAX_TEXT_LENGTH ? `${text.slice(0, MAX_TEXT_LENGTH - 1).trimEnd()}…` : text;
}

export function toNotices(remarks: readonly Remark[] | undefined): Notice[] | undefined {
  if (!remarks?.length) return undefined;

  const notices: Notice[] = [];
  const seen = new Set<string>();
  for (const remark of remarks) {
    if (!SHOWN_TYPES.has(remark.type)) continue;
    const summary = plainText(remark.summary);
    const text = plainText(remark.text) || summary;
    if (!text || seen.has(text)) continue;
    seen.add(text);

    const notice: Notice = { text, severity: remark.type === 'warning' ? 'warning' : 'info' };
    // A summary that only repeats the start of the text adds nothing.
    if (summary && !text.startsWith(summary)) notice.title = summary;
    notices.push(notice);
    if (notices.length === MAX_NOTICES) break;
  }
  return notices.length > 0 ? notices : undefined;
}
