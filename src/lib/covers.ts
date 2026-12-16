/** Deterministic cover art (SVG data URI) for listings without uploaded images. */
export function placeholderCover(title: string, seed = 0): string {
  const hue = (title.split('').reduce((a, c) => a + c.charCodeAt(0), 0) + seed * 37) % 360;
  const hue2 = (hue + 65) % 360;
  const label = title.length > 26 ? `${title.slice(0, 24)}…` : title;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="hsl(${hue},72%,22%)"/>
<stop offset="1" stop-color="hsl(${hue2},80%,12%)"/>
</linearGradient>
<radialGradient id="glow" cx="0.75" cy="0.2" r="0.8">
<stop offset="0" stop-color="hsl(${hue2},90%,60%)" stop-opacity="0.55"/>
<stop offset="1" stop-color="hsl(${hue2},90%,60%)" stop-opacity="0"/>
</radialGradient>
</defs>
<rect width="800" height="600" fill="url(#g)"/>
<rect width="800" height="600" fill="url(#glow)"/>
<g fill="none" stroke="hsl(${hue2},85%,70%)" stroke-opacity="0.35" stroke-width="2">
<circle cx="640" cy="140" r="90"/><circle cx="640" cy="140" r="130"/>
<path d="M0 470 Q200 400 400 460 T800 430"/>
</g>
<g transform="translate(60,430)">
<rect width="74" height="74" rx="16" fill="#04060C" fill-opacity="0.72"/>
<path d="M18 22h19c10 0 17 6 17 15 0 7-4 12-11 14l12 15H45L34 52h-6v13H18V22zm8 7v12h10c5 0 8-2 8-6s-3-6-8-6H26z" fill="hsl(${hue},90%,62%)"/>
<circle cx="56" cy="27" r="5" fill="#22D3EE"/>
</g>
<text x="60" y="120" font-family="Space Grotesk, Arial" font-size="52" font-weight="700" fill="#fff" fill-opacity="0.96">${label.replace(/[<>&]/g, '')}</text>
<text x="60" y="170" font-family="Inter, Arial" font-size="26" font-weight="600" fill="hsl(${hue2},85%,75%)">LAWALLI • VERIFIED LISTING</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
