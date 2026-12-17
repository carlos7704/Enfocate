// Sprites pixel art de las historias, dibujados con código (como la mascota):
// contorno oscuro, luz arriba a la izquierda y sombra abajo a la derecha.
// Cada letra es un color; el punto es transparente.
const PAL = {
  k: '#0a1215', r: '#f2574b', R: '#a6342b', p: '#ff9a8c', g: '#43c28e', G: '#2a8460',
  y: '#fdb53a', d: '#b5780f', Y: '#ffe08a', w: '#ffffff', W: '#c9d6db', o: '#f08a2c', O: '#a95b12',
  b: '#2c9df0', B: '#1a68a8', c: '#8fd0ff', s: '#123047', m: '#b77cf2', M: '#7b4bb3',
}

export const ICONOS = {
  tomate: ['.......kk.......', '......kGgk......', '...kkkkggkkkk...', '..kgggkGgkgggk..', '.krrkkggggkkrrk.', 'krrrrrkkkkrrrrRk', 'krpprrrrrrrrrrRk', 'krpprrrrrrrrrrRk', 'krprrrrrrrrrrrRk', 'krrrrrrrrrrrrRRk', 'krrrrrrrrrrrrRRk', '.krrrrrrrrrrRRk.', '.kRrrrrrrrrRRRk.', '..kRRrrrrRRRRk..', '...kkRRRRRRkk...', '.....kkkkkk.....'],
  moneda: ['................', '.....kkkkkk.....', '...kkYYYYYYkk...', '..kYYyyyyyyddk..', '.kYyyyyyyyyyydk.', '.kYyyYYYYdyyydk.', 'kYyyYyyyyydyyydk', 'kYyyYyyyyydyyydk', 'kYyyYyyyyydyyydk', 'kYyyYyyyyydyyydk', '.kyyydddddyyydk.', '.kyyyyyyyyyyydk.', '..kdyyyyyyyyddk.', '...kkddddddkk...', '.....kkkkkk.....', '................'],
  llama: ['......k.........', '.....kok........', '.....koOk..k....', '....koooOk.kok..', '....kooooOkkook.', '...kooyooOOooOk.', '..kooyyooooooOk.', '..koyyyyooooOOk.', '.kooyYYyyoooOOk.', '.koyyYwYyyooOOk.', '.koyYwwwYyyoOOk.', '.koyYwwwYyyoOk..', '..koyYwYyyoOOk..', '..kooyyyyooOk...', '...kkooooOkk....', '.....kkkkk......'],
  celular: ['.kkkkkkkkkk.', 'kbbbbbbbbbbk', 'kbkkkkkkkkBk', 'kbkcwsssskBk', 'kbkcssssskBk', 'kbksssssskBk', 'kbksssrsskBk', 'kbksssssskBk', 'kbksssssskBk', 'kbksssssskBk', 'kbkkkkkkkkBk', 'kbbbbbbbbbBk', 'kbbbbkkbbbBk', 'kbbbbkkbbbBk', 'kBBBBBBBBBBk', '.kkkkkkkkkk.'],
  pantalla: ['kkkkkkkkkkkkkkkk', 'kWWWWWWWWWWWWWWk', 'kWkkkkkkkkkkkkWk', 'kWkcwsssssssskWk', 'kWkcsssrrsssskWk', 'kWksssrrrrssskWk', 'kWkssrrwwrrsskWk', 'kWkssrrwwrrsskWk', 'kWksssrrrrssskWk', 'kWkssssrrsssskWk', 'kWkkkkkkkkkkkkWk', 'kWWWWWWWWWWWWWWk', 'kkkkkkkWWkkkkkkk', '......kWWk......', '....kkWWWWkk....', '....kkkkkkkk....'],
  ojos: ['................', '................', '................', '................', '................', '.kkkkkk..kkkkkk.', 'kwwwwwwkkwwwwwwk', 'kwwwwkkkkwwwwkkk', 'kwwwwkkkkwwwwkkk', 'kwwwwwwkkwwwwwwk', '.kkkkkk..kkkkkk.', '................', '................', '................', '................', '................'],
  silla: ['....kkkkkkkk....', '...kmmmmmmmMk...', '...kmmmmmmmMk...', '...kmmmmmmmMk...', '...kmmmmmmmMk...', '...kmmmmmmmMk...', '..kkkkkkkkkkkk..', '..kmmmmmmmmmMk..', '..kMMMMMMMMMMk..', '..kkkkkkkkkkkk..', '.......kk.......', '.......kk.......', '....kkkkkkkk....', '...k..k..k..k...', '..kk..k..k..kk..', '................'],
  camara: ['................', '....kkkk........', '...kWWWWk.......', 'kkkkkkkkkkkkkkk.', 'kWWWWWWWWWWWWWk.', 'kWWWkkkkkWWWWWk.', 'kWWkkssskkWWrWk.', 'kWWksscsskWWWWk.', 'kWWkssssskWWWWk.', 'kWWkkssskkWWWWk.', 'kWWWkkkkkWWWWWk.', 'kWWWWWWWWWWWWWk.', 'kkkkkkkkkkkkkkk.', '................', '................', '................'],
  sol: ['......k..k......', '.k...kYkkYk...k.', 'kYk...k..k...kYk', '.kk..kkkkkk..kk.', '....kYYyyyyk....', '...kYyyyyyydk...', '.kkYyyyyyyyydkk.', 'kYkYyyyyyyyydkYk', 'kYkYyyyyyyyydkYk', '.kkyyyyyyyyydkk.', '...kyyyyyyddk...', '....kddddddk....', '.kk..kkkkkk..kk.', 'kYk...k..k...kYk', '.k...kYkkYk...k.', '......k..k......'],
  trofeo: ['..kkkkkkkkkkkk..', 'kkkYYyyyyyyydkkk', 'kYkYyyyyyyyydkdk', 'kYkYyyyyyyyydkdk', '.kkYyyyyyyyydkk.', '...kyyyyyyyydk..', '....kyyyyyydk...', '.....kyyyydk....', '......kyydk.....', '.......kdk......', '.......kdk......', '.....kkyydkk....', '....kYyyyyydk...', '...kkkkkkkkkkk..', '...kWWWWWWWWWk..', '...kkkkkkkkkkk..'],
  palomita: ['................', '............kkk.', '...........kwwk.', '..........kwwk..', '.........kwwk...', '.kkk....kwwk....', 'kwwwk..kwwk.....', '.kwwwkkwwk......', '..kwwwwwk.......', '...kwwwk........', '....kkk.........', '................', '................', '................', '................', '................'],
  lapiz: ['............kkk.', '...........kpprk', '..........kpprk.', '.........kwWWk..', '........kwWWk...', '.......kYydk....', '......kYydk.....', '.....kYydk......', '....kYydk.......', '...kYydk........', '..kYydk.........', '.kYYdk..........', 'kYYdk...........', 'kkkk............', 'kk..............', 'k...............'],
  flecha: ['....k....', '...kwk...', '..kwwwk..', '.kwwwwwk.', 'kwwwwwwwk', 'kkkwwwkkk', '..kwwwk..', '..kwwwk..', '..kkkkk..'],
  chispa: ['..k..', '.kwk.', 'kwYwk', '.kwk.', '..k..'],
}

// Un sprite como SVG; P = tamaño de cada pixel en pantalla (4 en casi todo).
export function sprite(nombre, P = 4, clase = '') {
  const filas = ICONOS[nombre] || ICONOS.chispa
  const alto = filas.length
  const ancho = Math.max(...filas.map((f) => f.length))
  let r = ''
  filas.forEach((f, y) =>
    [...f].forEach((c, x) => {
      if (PAL[c]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${PAL[c]}"/>`
    }),
  )
  return `<svg class="pix ${clase}" viewBox="0 0 ${ancho} ${alto}" width="${ancho * P}" height="${alto * P}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`
}
