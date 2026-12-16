// The same hosts the service recognises; here they only name what the paste box holds before it is sent.
const LINKS = [
  ['tiktok', /https?:\/\/(?:[\w-]+\.)*tiktok\.com\/[^\s，。]*/giu],
  ['douyin', /https?:\/\/(?:[\w-]+\.)*(?:douyin\.com|iesdouyin\.com)\/[^\s，。]*/giu],
  ['xiaohongshu', /https?:\/\/(?:[\w-]+\.)*(?:xiaohongshu\.com|xhslink\.com)\/[^\s，。]*/giu],
  ['bilibili', /https?:\/\/(?:[\w-]+\.)*(?:bilibili\.com|b23\.tv|bili2233\.cn)\/[^\s，。]*/giu],
]
/**
 * @param {string} text Pasted share text.
 * @returns {Array<{platform:string,at:number,url:string}>} Recognized links in source order.
 */
export function detectLinks(text) {
  const found = []
  for (const [platform, pattern] of LINKS) for (const match of text.matchAll(pattern)) found.push({ platform, at: match.index, url: match[0] })
  return found.sort((a, b) => a.at - b.at)
}
