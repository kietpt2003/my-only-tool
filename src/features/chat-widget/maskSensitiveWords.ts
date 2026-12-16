// Treat configured words and phrases as literal text, including punctuation.
export function createSensitiveWordMask(words: string[]) {
  const terms = [...new Set(words.map(word => word.normalize('NFC').trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!terms.length) return (text: string) => text;
  const alternatives = terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  // Unicode boundaries avoid masking ordinary words such as "peacock" or "đụng".
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}_])(?:${alternatives})(?=$|[^\\p{L}\\p{N}_])`, 'giu');
  return (text: string) => text.normalize('NFC').replace(pattern, (_match, prefix: string) => `${prefix}••••`);
}
