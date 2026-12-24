/**
 * A tiny, safe Markdown renderer → React nodes.
 *
 * The model often replies with **bold**, bullet lists, etc. This turns that
 * into real elements instead of showing the raw symbols — without
 * dangerouslySetInnerHTML (so there's no XSS surface).
 *
 * Supports: paragraphs, bullet and numbered lists, **bold**, *italic*, `code`.
 */

function inline(text, key, onCite) {
  const nodes = [];
  // bold | code | italic | a citation group like [1] or [1, 2]
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[\d+(?:\s*,\s*\d+)*\])/g;
  let last = 0, m, i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) {
      nodes.push(<strong key={key + "-" + i}>{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith("`")) {
      nodes.push(<code key={key + "-" + i} className="mg-code">{tok.slice(1, -1)}</code>);
    } else if (tok.startsWith("[")) {
      // one or more source numbers — render each as its own chip
      tok.slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean).forEach((num, j) => {
        if (onCite) {
          nodes.push(
            <button
              key={key + "-c" + i + "-" + j}
              type="button"
              className="mg-cite"
              onClick={() => onCite(Number(num))}
              title={"Jump to source " + num}
              aria-label={"Jump to source " + num}
            >{num}</button>
          );
        } else {
          nodes.push(<sup key={key + "-c" + i + "-" + j} className="mg-cite mg-cite-static">{num}</sup>);
        }
      });
    } else {
      nodes.push(<em key={key + "-" + i}>{tok.slice(1, -1)}</em>);
    }
    last = m.index + tok.length;
    i++;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/**
 * @param {string} text        the answer text (may contain markdown + [n] citations)
 * @param {object} [opts]
 * @param {(n:number)=>void} [opts.onCite]  called when a [n] chip is clicked
 */
export function renderMarkdown(text, opts) {
  const onCite = opts && opts.onCite;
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
    if (b.type === "p") return <p key={bi} className="mg-mdp">{inline(b.text, "p" + bi, onCite)}</p>;
    const Tag = b.type === "ul" ? "ul" : "ol";
    return (
      <Tag key={bi} className="mg-mdlist">
        {b.items.map((it, ii) => <li key={ii}>{inline(it, "l" + bi + "-" + ii, onCite)}</li>)}
      </Tag>
    );
  });
}