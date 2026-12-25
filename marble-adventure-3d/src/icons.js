const paths={
 play:'<path fill="currentColor" d="M6 4Q6 2 8 3L21 11Q22.5 12 21 13L8 21Q6 22 6 20Z" stroke-width="1.5"/>',
 map:'<path d="M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/>',
 ball:'<circle cx="12" cy="12" r="9.5"/><path d="M5 5Q3 14 18 19M8 3Q5 11 21 15"/>',
 sound:'<path d="M11 4 6 9H3v6h3l5 5zM15.5 8a5.9 5.9 0 0 1 0 8M18.6 4.6q7.2 7.4 0 14.8"/>',
 mute:'<path d="M11 4 6 9H3v6h3l5 5zM16 9l6 6m0-6-6 6"/>',
 help:'<circle cx="12" cy="12" r="9.75"/><path d="M9 9a3.1 3.1 0 1 1 5 2.4Q12 12.5 12 14M12 17h.01"/>',
 settings:'<path d="m10 2-.7 2.1L7 5.5 4.8 5 2.6 8.5 4.2 10v4l-1.6 1.5L4.8 19l2.2-.5 2.3 1.4L10 22h4l.7-2.1 2.3-1.4 2.2.5 2.2-3.5-1.6-1.5v-4l1.6-1.5L19.2 5l-2.2.5-2.3-1.4L14 2Z"/><circle cx="12" cy="12" r="3.2"/>',
 back:'<path d="m11 5-7 7 7 7M5 12h15"/>',
 retry:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
 close:'<path d="M5 5l14 14M19 5 5 19"/>',
 pause:'<path stroke-width="5" d="M8 6v12M16 6v12"/>',
 star:'<path fill="currentColor" d="m12 2 3.1 6.5L22 10l-5.1 4.9 1.2 7L12 18.5 5.9 22l1.2-7L2 10l6.9-1.5Z" stroke-width="1.25"/>',
 clock:'<circle cx="12" cy="13.5" r="8.5"/><path d="M12 9v5l3 1M10 2h4M18 6l2-2"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2.3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v1.5"/>',
 flag:'<path d="M5 22V3m0 1C9 0 14 8 20 4v10c-6 4-10-4-15 0"/>',
 tick:'<path d="m4 12 5 5L20 6"/>',
 next:'<path d="m13 5 7 7-7 7M19 12H4"/>',
 home:'<path d="M2 11 12 3l10 8m-17-2v12h5v-7h4v7h5V9"/>',
 medal:'<path d="M10 12 4 2h6l3 6M12 12l4-10h5l-6 11"/><circle cx="12" cy="16" r="6" fill="currentColor"/>'
}
export const icon=n=>`<svg class="icon i-${n}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round">${paths[n]}</svg>`

// Hand-drawn block capitals keep the logotype independent of installed fonts.
const letters={
 M:'M0 100V0H29L44 42 60 0H89V100H64V49L50 86H38L24 49V100Z',
 A:'M0 100 24 0H59L83 100H55L52 82H30L26 100ZM34 61H48L41 26Z',
 R:'M0 100V0H39Q76 0 76 34Q76 55 59 62L79 100H49L33 68H27V100ZM27 22V47H36Q49 47 49 34Q49 22 36 22Z',
 B:'M0 100V0H43Q73 0 73 25Q73 42 61 47Q77 51 77 72Q77 100 44 100ZM27 20V39H37Q47 39 47 29Q47 20 37 20ZM27 58V80H38Q50 80 50 69Q50 58 38 58Z',
 L:'M0 0H28V76H64V100H0Z',
 E:'M0 0H66V23H27V39H60V60H27V77H67V100H0Z',
 D:'M0 0H32Q80 0 80 49Q80 100 32 100H0ZM27 23V77H32Q52 77 52 50Q52 23 32 23Z',
 V:'M0 0H29L41 65 54 0H83L60 100H23Z',
 N:'M0 0H27L53 51V0H79V100H53L26 49V100H0Z',
 T:'M0 0H77V24H52V100H25V24H0Z',
 U:'M0 0H28V61Q28 78 41 78Q54 78 54 61V0H82V62Q82 102 41 102Q0 102 0 62Z',
 3:'M0 10Q11 -1 34 -1Q72 -1 72 26Q72 43 58 49Q74 54 74 73Q74 104 31 101Q13 101 0 93L5 70Q17 78 32 78Q46 78 46 68Q46 59 30 59H18V39H32Q44 39 44 30Q44 22 32 22Q20 21 7 30Z'
}
function word(text,widths,id,x,y,k,fill,side) {
  let dx=0
  const chars=[...text].map((c,i)=>{
    const item='<path transform="translate('+dx+' 0)" d="'+letters[c]+'"/>'
    dx+=widths[i]+6
    return item
  }).join('')
  return `<g transform="translate(${x} ${y}) skewX(-9) scale(${k})" stroke-linejoin="round" fill-rule="evenodd">
  <defs><g id="${id}">${chars}</g></defs>
  <use href="#${id}" fill="#0c3267" stroke="#0c3267" stroke-width="19" y="9"/>
  <use href="#${id}" fill="#0c3267" stroke="#0c3267" stroke-width="18"/>
  <use href="#${id}" fill="${side}" y="5" stroke="#0c3267" stroke-width="4"/>
  <use href="#${id}" fill="${fill}"/></g>`
}
export const logo=`<svg role="img" aria-label="Marble Adventure 3D" viewBox="-10 -10 656 290" class="logo">
  <defs>
    <linearGradient id="milky" x2="0" y2="1"><stop offset=".4" stop-color="white"/><stop offset="1" stop-color="#cef3ff"/></linearGradient>
    <linearGradient id="sunny" x2="0" y2="1"><stop stop-color="#fff693"/><stop offset=".42" stop-color="#ffda2b"/><stop offset="1" stop-color="#ffab06"/></linearGradient>
  </defs>
  ${word('MARBLE',[89,83,79,77,64,66],'marble',48,8,1.124,'url(#milky)','#44b7ef')}
  ${word('ADVENTURE',[83,80,83,67,79,77,82,79,67],'adventure',29,136,.64,'url(#sunny)','#e36b0a')}
  <g transform="translate(508 136) rotate(7)">
  <rect width="96" height="80" rx="15" y="4" stroke="#0c3267" stroke-width="12" fill="#a32d1a"/>
  <rect width="96" height="75" rx="10" fill="#ff5126"/>
  ${word('3D',[74,80],'dimension',13,11,.5,'#fffceb','#ffbc33').replaceAll('#0c3267','#d4381b')}
  </g>
  <g fill="#fff" stroke="#fff" stroke-linejoin="round" stroke-width="3"><path d="M144 -6Q145 13 163 16Q145 18 141 38Q140 19 122 17Q139 14 144 -6Z"/><path d="M565 99Q565 114 581 117Q565 118 560 134Q561 118 546 116Q561 114 565 99Z"/></g>
  <g fill="#10396d" transform="translate(318 254)"><text text-anchor="middle" font-size="24" font-weight="1000" letter-spacing="4">マーブルアドベンチャー</text><path d="M-237 -11H-158V-6H-219ZM237 -11H158V-6H219Z"/></g>
</svg>`
