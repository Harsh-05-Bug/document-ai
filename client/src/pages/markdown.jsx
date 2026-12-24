/**
 * A tiny, safe Markdown renderer → React nodes.
 *
 * The model often replies with **bold**, bullet lists, etc. This turns that
 * into real elements instead of showing the raw symbols — without
 * dangerouslySetInnerHTML (so there's no XSS surface).
 *
 * Supports: paragraphs, bullet and numbered lists, **bold**, *italic*, `code`.
 */

function inline(text, key) {
  const nodes = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let last = 0, m, i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) nodes.push(<strong key={key + "-" + i}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`")) nodes.push(<code key={key + "-" + i} className="mg-code">{tok.slice(1, -1)}</code>);
    else nodes.push(<em key={key + "-" + i}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
    i++;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function renderMarkdown(text) {
  const lines = (text || "").split("\n");
  const blocks = [];
  let list = null;
  const flush = () => { if (list) { blocks.push(list); list = null; } };
  lines.forEach((line) => {
    const bullet = /^\s*[-*]\s+(.*)/.exec(line);
    const num = /^\s*\d+\.\s+(.*)/.exec(line);
    if (bullet) {
      if (!list || list.type !== "ul") { flush(); list = { type: "ul", items: [] }; }
      list.items.push(bullet[1]);
    } else if (num) {
      if (!list || list.type !== "ol") { flush(); list = { type: "ol", items: [] }; }
      list.items.push(num[1]);
    } else {
      flush();
      if (line.trim() !== "") blocks.push({ type: "p", text: line });
    }
  });
  flush();

  return blocks.map((b, bi) => {
    if (b.type === "p") return <p key={bi} className="mg-mdp">{inline(b.text, "p" + bi)}</p>;
    const Tag = b.type === "ul" ? "ul" : "ol";
    return (
      <Tag key={bi} className="mg-mdlist">
        {b.items.map((it, ii) => <li key={ii}>{inline(it, "l" + bi + "-" + ii)}</li>)}
      </Tag>
    );
  });
}