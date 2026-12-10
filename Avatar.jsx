export default function Avatar({emoji="💗",name="",size="md"}) {
  return <div className={`avatar avatar-${size}`} aria-label={name}>{emoji}</div>;
}
