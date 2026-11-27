const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }) : null;

export default function WaveTitle({ as = 'h1', children, ...props }) {
  const Heading = as;
  const text = String(children);
  const words = [];
  let offset = 0;
  for (const word of text.split(/(\s+)/u)) {
    if (!word.trim()) { words.push(word); continue; }
    const letters = segmenter ? Array.from(segmenter.segment(word), part => part.segment) : Array.from(word);
    const start = offset;
    words.push(<span className="wave-word" aria-hidden="true" key={start}>
      {letters.map((letter, index) => <span className="wave-glyph" key={index}
        style={{ '--wave-index': start + index }}>{letter}</span>)}
    </span>);
    offset += letters.length;
  }
  return <Heading {...props} aria-label={text} role={as === 'div' ? 'heading' : undefined}
    aria-level={as === 'div' ? 1 : undefined}>{words}</Heading>;
}