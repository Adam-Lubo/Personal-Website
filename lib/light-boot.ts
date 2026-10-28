// Builds a tiny inline script that applies the visitor's time-of-day colours
// before first paint, so the page never flashes the server's default palette.

import { toCss } from "./color";
import { KEYFRAMES, paletteFor } from "./light";

export const CSS_TOKENS = ["ink", "paper", "accent", "sky", "water"] as const;

export function lightBootScript(): string {
  const frames = KEYFRAMES.map(({ hour, key }) => {
    const p = paletteFor(key);
    return [hour, key, CSS_TOKENS.map((t) => toCss(p[t]))];
  });
  return `(function(){try{
var f=${JSON.stringify(frames)},t=${JSON.stringify(CSS_TOKENS)};
var d=new Date(),h=d.getHours()+d.getMinutes()/60,b=f[0],bd=99;
for(var i=0;i<f.length;i++){var x=Math.abs(h-f[i][0]);x=Math.min(x,24-x);if(x<bd){bd=x;b=f[i];}}
var s=document.documentElement.style;
for(var j=0;j<t.length;j++)s.setProperty('--'+t[j],b[2][j]);
document.documentElement.dataset.light=b[1];
}catch(e){}})();`;
}
