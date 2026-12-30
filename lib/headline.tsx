/** "It ~~always~~ **mostly** works" shows a crossed-out word and an emphasised one. */
export function Headline({ text }: { text: string }) {
  return text.split(/(~~[^~]+~~|\*\*[^*]+\*\*)/).map((part, i) =>
    part.startsWith('~~') ? <del key={i}>{part.slice(2, -2)}</del> : part.startsWith('**') ? <em key={i}>{part.slice(2, -2)}</em> : <span key={i}>{part}</span>)
}
export const plainText = (s: string) => s.replace(/~~[^~]+~~\s?/g, '').replace(/\*\*/g, '')
