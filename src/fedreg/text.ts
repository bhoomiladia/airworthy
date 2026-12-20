/**
 * Federal Register "raw text" pages (raw_text_url) are HTML with the document inside one <pre>, plus NUL bytes,
 * links and entities. This turns them into the plain text Airworthy stores and quotes against.
 */
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

export function frHtmlToText(html: string): string {
  const noNul = html.replace(/\u0000/g, '');
  const pre = /<pre[^>]*>([\s\S]*)<\/pre>/i.exec(noNul);
  const body = (pre ? pre[1]! : noNul).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, '');
  return decodeEntities(body)
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n';
}
