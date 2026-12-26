// Colours use bind-pose coordinates in metres, so the seams follow the skinned
// surface through every pose. Only the sample VRM has this layout.
const hair = `
  float shine = dot(base, vec3(.4, .5, .1));
  vec3 tips = mix(vec3(.53,.135,.28), vec3(.07,.035,.105), smoothstep(1.08,1.44,p.y));
  fabric = tips * (.44 + 6.0 * shine) + vec3(.65,.31,.34)*max(0.,shine-.13);
`

const shirt = `
  // Sailor collar and striped cuffs
  float x = abs(p.x);
  float seam = p.y - 1.208 - min(.086, x * .68);
  fabric = vec3(1.,.855,.80);
  if (seam > 0. || x > .263) {
    fabric = vec3(.185,.082,.208);
    if (abs(seam - .017) < .006 || abs(x - .285) < .007) fabric = vec3(1.,.32,.48);
  }
  // High waist with a double border and soft pleats
  if (p.y < 1.038) {
    float fold = cos(20. * atan(p.x,p.z));
    fabric = vec3(.165,.078,.208) * (.88 + fold*.14);
    if (p.y > .996) fabric = vec3(.103,.045,.138);
    if (abs(p.y-1.024)<.006 || abs(p.y-.865)<.008) fabric = vec3(1.,.32,.47);
    if (abs(p.y-.886)<.004) fabric = vec3(1.,.73,.53);
  }
  fabric *= base;
`

const socks = `
  if (p.y < .61) {
    fabric = vec3(.132,.065,.17);
    if (p.y > .59 || abs(p.y-.57)<.006) fabric = vec3(1.,.38,.51);
    if (abs(p.y-.55)<.004) fabric = vec3(1.,.81,.68);
  }
`

const cheeks = `
  vec2 cheek = (vec2(abs(p.x),p.y) - vec2(.046,1.421)) / vec2(.031,.015);
  float blush = 1. - smoothstep(.15,1.,length(cheek));
  fabric = mix(base, vec3(1.,.16,.24), blush * uBlush * step(.015,p.z));
`

export const patterns: Record<string, string> = {
  Hair_00_HAIR: hair,
  HairBack_00_HAIR: hair,
  Face_00_SKIN: cheeks,
  EyeIris_00_EYE: 'fabric = vec3(.67, .28, .63) * base.r + vec3(.014, .006, .022);',
  Tops_01_CLOTH: shirt,
  Bottoms_01_CLOTH: `
    fabric = vec3(.095,.041,.128) + base;
    if (p.y < .734) fabric = vec3(.26,.11,.24);
    if (abs(p.y-.741)<.006) fabric = vec3(.97,.31,.45);
  `,
  Body_00_SKIN: socks,
  Shoes_01_CLOTH: 'fabric = mix(vec3(.69,.12,.26),vec3(1.,.89,.82),base.r);'
}
