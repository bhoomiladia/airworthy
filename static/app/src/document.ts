// Keep the original UTF-16 positions for both verifier spans and copied evidence.
// Federal Register print exports hard-wrap prose and include page furniture.
export function displayDocument(raw: string) {
  const offsets: number[] = [];
  let text = "",
    last = 0;
  const tokens = raw.matchAll(
    /(^[ \t]*\[\[Page \d+\]\][ \t]*\r?$|^0[ \t]*\r?$(?=\r?\n(?:Under the authority|\d+\. )))|\S+/gm,
  );
  for (const token of tokens) {
    const word = token[0],
      start = token.index!;
    if (token[1]) continue;
    if (text) {
      const gap = raw.slice(last, start);
      let separator = " ";
      if (gap.includes("\n") && raw[last - 1] === "-") separator = "";
      else if (/\n\s*\n/.test(gap)) separator = "\n\n";
      else if (gap.includes("\n")) {
        if (
          (/\n[ \t]+$/.test(gap) && /^\(\w+\)/.test(word)) ||
          /^\d+\.$|^\[|^PART$/.test(word)
        )
          separator = "\n";
      }
      for (let i = 0; i < separator.length; i++) offsets.push(last + i);
      text += separator;
    }
    for (let i = 0; i < word.length; i++) offsets.push(start + i);
    text += word;
    last = start + word.length;
  }
  offsets.push(raw.length);
  return {
    text,
    displayIndex: (index: number) => offsets.findIndex((n) => n >= index),
    originalQuote: (start: number, end: number) =>
      end > start ? raw.slice(offsets[start], offsets[end - 1] + 1).trim() : "",
  };
}
