import * as THREE from 'three';

// All models stand on y = 0 and face +Z. Keep the mill's moving sails separate
// so the renderer can bake the rest of each island into the scenery.
const PI = Math.PI;
const GOLD = 0xffb626, CREAM = 0xfff3cf, WOOD = 0x844532, RED = 0xf53d34;
const TEAL = 0x078399, INK = 0x273657, WHITE = 0xfffaff, AQUA = 0x53f6ef;

function part(parent, x = 0, y = 0, z = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

function mesh(parent, color, geometry, x, y, z) {
  const obj = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color, flatShading: true }));
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}

function box(parent, color, x, y, z, w, h, d) {
  return mesh(parent, color, new THREE.BoxGeometry(w, h, d), x, y, z);
}

function drum(parent, color, x, y, z, bottom, top, h, sides = 12) {
  const shape = new THREE.CylinderGeometry(top, bottom, h, sides, 1, false, -PI / sides);
  return mesh(parent, color, shape, x, y, z);
}

function pebble(parent, color, x, y, z, radius, height = radius, depth = radius) {
  const obj = mesh(parent, color, new THREE.IcosahedronGeometry(1), x, y, z);
  obj.scale.set(radius, height, depth);
  return obj;
}

function ring(parent, color, x, y, z, radius, thickness, arc = PI * 2) {
  return mesh(parent, color, new THREE.TorusGeometry(radius, thickness, 6, 24, arc), x, y, z);
}

function disk(parent, color, x, y, z, radius, depth) {
  const obj = drum(parent, color, x, y, z, radius, radius, depth);
  obj.rotation.x = PI / 2;
  return obj;
}

function mill(g) {
  // Tapered stucco tower, masonry skirt, timber gallery and flared tile roof.
  drum(g, CREAM, 0, 3.3, 0, 2.19, 1.57, 6.6);
  drum(g, 0x54738b, 0, .23, 0, 2.32, 2.28, .46);
  drum(g, 0xb25e38, 0, .51, 0, 2.31, 2.24, .14);
  drum(g, WOOD, 0, 2.94, 0, 2.4, 2.4, .22);
  drum(g, 0xd78242, 0, 3.08, 0, 2.45, 2.45, .11);
  drum(g, WOOD, 0, 6.39, 0, 1.95, 1.98, .26);
  drum(g, 0xb32330, 0, 6.61, 0, 2.18, 2.16, .2);
  drum(g, RED, 0, 7.09, 0, 2.19, 1.26, .81);
  drum(g, 0xff5740, 0, 8.16, 0, 1.37, .11, 1.46);
  pebble(g, GOLD, 0, 8.99, 0, .24);

  // Arched entry, two brass hinges and shuttered windows around the tower.
  disk(g, WOOD, 0, 1.47, 2.02, .68, .36);
  box(g, WOOD, 0, .76, 2.03, 1.36, 1.5, .4);
  disk(g, TEAL, 0, 1.48, 2.17, .51, .24);
  box(g, TEAL, 0, .82, 2.23, 1.02, 1.34, .15);
  for (const y of [.53, 1.35]) box(g, GOLD, -.34, y, 2.32, .35, .11, .08);
  disk(g, GOLD, .28, .94, 2.34, .095, .12);
  box(g, 0xffdea1, 0, .11, 2.35, 1.63, .22, .73);
  for (let i = 0; i < 12; i++) {
    const bay = part(g);
    bay.rotation.y = i * PI / 6;
    box(bay, WOOD, 0, 2.61, 2.04, .12, .75, .16).rotation.x = .65;
    if (i % 3 === 0) {
      box(bay, WOOD, 0, 4.49, 1.7, .86, 1.19, .25);
      box(bay, 0x31bfee, 0, 4.49, 1.84, .65, .93, .07);
      box(bay, WHITE, 0, 4.49, 1.89, .085, .96, .06);
      box(bay, WHITE, 0, 4.49, 1.89, .69, .085, .06);
      for (const side of [-1, 1]) {
        const shutter = box(bay, RED, .57 * side, 4.49, 1.72, .29, 1.05, .13);
        shutter.rotation.y = side * .39;
      }
      box(bay, 0xd78242, 0, 3.9, 1.82, 1.12, .13, .35);
    }
  }
  disk(g, WOOD, 0, 6.1, 1.98, .25, 1.1);
  const rotor = part(g, 0, 6.1, 2.5);
  g.userData.rotor = rotor;
  rotor.rotation.z = .55;
  for (let i = 0; i < 4; i++) {
    const blade = part(rotor);
    blade.rotation.z = i * PI / 2;
    box(blade, WOOD, 0, 2, 0, .2, 4.05, .2);
    box(blade, WHITE, .5, 2.46, 0, .91, 2.96, .12);
    box(blade, RED, .5, 3.69, 0, .93, .32, .145);
    for (const y of [1, 1.98, 2.96, 3.97]) box(blade, WOOD, .48, y, .065, 1.06, .09, .08);
    box(blade, WOOD, .95, 2.48, .02, .085, 3.04, .13);
  }
  disk(rotor, WOOD, 0, 0, 0, .54, .48);
  disk(rotor, GOLD, 0, 0, .23, .42, .19);
  disk(rotor, RED, 0, 0, .35, .26, .13);
}

function balloon(g) {
  drum(g, 0xd58032, 0, .54, 0, .79, .99, 1.08, 8);
  for (const [y, r] of [[.1, .84], [1.04, 1.05]]) drum(g, WOOD, 0, y, 0, r, r, .19, 8);
  for (const x of [-.59, .59]) for (const z of [-.59, .59]) {
    drum(g, WOOD, x, 1.83, z, .051, .051, 1.55, 5);
  }
  drum(g, GOLD, 0, 1.48, 0, .36, .15, .92, 6);
  drum(g, TEAL, 0, 2.54, 0, .92, 1.09, .34);
  // Alternating longitudinal gores follow the same faceted profile.
  const profile = [[2.7, 1.08], [4.35, 2.45], [6.16, 3.28], [7.75, 3.12],
    [9.15, 2.26], [9.87, 1.04], [10, .32]];
  const colors = [0xf6424e, CREAM, 0x12bfc7, GOLD];
  for (let i = 0; i < 16; i++) {
    for (let j = 1; j < profile.length; j++) {
      const [a, r] = profile[j - 1], [b, s] = profile[j];
      const panel = new THREE.CylinderGeometry(s, r, b - a, 2, 1, true, PI * i / 8, PI / 8);
      mesh(g, colors[i % 4], panel, 0, (a + b) / 2, 0);
    }
  }
  drum(g, GOLD, 0, 10, 0, .39, .32, .13);
}

function factory(g) {
  box(g, 0x326589, 0, 1.83, 0, 5.6, 3.66, 4.4);
  box(g, INK, 0, 3.71, 0, 5.95, .34, 4.8);
  for (const x of [-1.28, 1.28]) {
    const top = x < 0 ? 8.38 : 6.53;
    drum(g, 0xeb5936, x, (top + 3.8) / 2, -.56, 1.01, .73, top - 3.8);
    for (let y = top - .89; y > 4; y -= 1.56) {
      const r = .75 + (top - y) * .28 / (top - 3.8);
      drum(g, CREAM, x, y, -.56, r + .072, r - .025, .62);
    }
    drum(g, INK, x, top, -.56, .85, .85, .31);
    for (let i = 0; i < 3; i++) {
      pebble(g, i === 0 ? 0x94a5bd : 0xd8e0f4, x + i * .48, top + .56 + i * .89, -.56, .47 + i * .18);
    }
  }
  for (const [x, y, r, tint] of [[-1.23, 2.35, 1.37, GOLD], [1.28, 1.4, 1, 0x5cd6da]]) {
    const gear = part(g, x, y, 2.46);
    for (let i = 0; i < 10; i++) {
      const tooth = part(gear);
      tooth.rotation.z = i * PI / 5;
      box(tooth, tint, 0, r, 0, .34 * r, .39 * r, .32);
    }
    disk(gear, tint, 0, 0, 0, r, .4);
    disk(gear, INK, 0, 0, .21, .65 * r, .08);
    disk(gear, tint, 0, 0, .29, .35 * r, .24);
  }
}

function icePalace(g) {
  const frost = 0xa7edff, blue = 0x398ae6;
  for (const [x, y, z, r] of [[0, 6.55, -.62, 1.69], [-2.17, 4.53, .54, 1.1], [2.17, 4.53, .54, 1.1]]) {
    drum(g, frost, x, y / 2, z, r, r * .85, y, 8);
    drum(g, WHITE, x, y, z, r * .9, r * 1.09, .41, 8);
    drum(g, blue, x, y + r + .19, z, r * 1.1, 0, 2 * r, 8);
    pebble(g, WHITE, x, y + 2 * r, z, .17, .52, .17);
    for (let i = 0; i < 8; i++) {
      const side = part(g, x, y - .99, z);
      side.rotation.y = i * PI / 4;
      box(side, blue, 0, 0, .83 * r, .28 * r, 1, .12);
    }
  }
  box(g, 0x76ccf8, 0, 1.47, .83, 3.76, 2.94, 1.4);
  box(g, INK, 0, .87, 1.56, 1.41, 1.74, .24);
  disk(g, INK, 0, 1.72, 1.57, .71, .26);
  for (let i = -2; i <= 2; i++) box(g, WHITE, i * .72, 3.09, 1.22, .45, .46, .59);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const p = part(g, side * (2 + .52 * i), .2, 1.86);
      p.rotation.z = (.33 - i * .43) * side;
      const h = i === 1 ? 2.61 : 1.56;
      pebble(g, WHITE, side * (2 + .52 * i), .26, 1.86, .66, .3, .66);
      drum(p, AQUA, 0, h / 2, 0, .39, .43, h, 5);
      drum(p, WHITE, 0, h + .36, 0, .43, 0, .72, 5);
    }
  }
}

function garden(g) {
  for (const x of [-2.64, 2.64]) for (const z of [-1.82, 1.82]) {
    drum(g, CREAM, x, 3.23, z, .57, .44, 6.4, 10);
    for (const y of [.4, 6.04]) {
      box(g, WHITE, x, y, z, 1.46, .8, 1.46);
      drum(g, GOLD, x, y < 1 ? .83 : 5.61, z, .67, .67, .2);
    }
  }
  for (const z of [-1.82, 1.82]) box(g, WOOD, 0, 6.58, z, 8.5, .36, .46);
  for (let i = -3; i <= 3; i++) box(g, 0xc7854c, i * 1.24, 6.93, 0, .46, .39, 5.84);
  for (const z of [-1.8, 1.8]) for (let i = -4; i <= 4; i++) {
    const y = 7.21 + .29 * Math.sin(i * 2 + z);
    pebble(g, i % 2 ? 0x58cd52 : 0x239c56, i * .91, y, z, 1.18, .82, 1.36);
    const fz = z * 1.58;
    const petals = i % 2 ? 0xff678a : 0xffcf53;
    for (let j = 0; j < 5; j++) {
      const a = j * PI * .4;
      pebble(g, petals, i * .91 + .28 * Math.sin(a), y + .28 * Math.cos(a), fz, .25);
    }
    pebble(g, WHITE, i * .91, y, fz * 1.04, .21);
  }
  for (const x of [-3.28, 2.61, 3.47]) for (let i = 0; i < 7; i++) {
    pebble(g, i % 2 ? 0x239c56 : 0x74d631, x + .17 * (i % 2), 6.52 - i * .43, 2.64, .39 - i * .035, .5);
  }
}

function orbit(g) {
  for (let i = 0; i < 3; i++) {
    drum(g, INK, 0, i * .61 + .25, 0, 3.5 - i * .85, 3.12 - i * .85, .5, 8);
    drum(g, AQUA, 0, i * .61 + .56, 0, 2.72 - i * .85, 2.72 - i * .85, .15, 8);
  }
  const core = mesh(g, 0xea53ee, new THREE.OctahedronGeometry(1), 0, 6, 0);
  core.scale.set(1.75, 2.91, 1.75);
  core.rotation.y = .54;
  for (let i = 0; i < 3; i++) {
    const orbit = part(g, 0, 6, 0);
    orbit.rotation.order = 'ZXY';
    orbit.rotation.set(1.12, 0, i * PI / 3 + .27);
    ring(orbit, [0x7175ef, GOLD, AQUA][i], 0, 0, 0, 3.54 + i * .31, .115);
    pebble(orbit, WHITE, -(3.54 + i * .31), 0, 0, .38);
  }
}

function volcano(g) {
  // Stagger the rock facets without opening seams at the color boundaries.
  const layers = [[0, 4.54], [2.2, 3.31], [4.86, 2.3], [5.62, 2.04], [5.87, 1.64]];
  const rock = [0x654557, 0x473147, 0xc33637, 0xff7920];
  for (let i = 0; i < rock.length; i++) {
    const [y, r] = layers[i], [top, next] = layers[i + 1];
    const shape = new THREE.CylinderGeometry(next, r, top - y, 13, 1, true);
    const p = shape.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const row = j < 14 ? i + 1 : i;
      const rough = row === 2 ? .51 : .18;
      if (row && row !== 4) p.setY(j, p.getY(j) + rough * Math.sin((j % 14 % 13) * 20 + row));
    }
    shape.computeVertexNormals();
    mesh(g, rock[i], shape, 0, (top + y) / 2, 0);
  }
  drum(g, GOLD, 0, 5.8, 0, 1.72, 1.66, .17, 13);
  for (let i = 0; i < 7; i++) {
    const jet = part(g);
    jet.rotation.y = i * PI * 2 / 7;
    const plume = part(jet, 0, 5.72, .58);
    plume.rotation.x = i % 2 ? .63 : .23;
    const h = i % 2 ? 2.08 : 3.4;
    drum(plume, 0xff5620, 0, h / 2, 0, .68, .08, h, 5);
    pebble(plume, GOLD, 0, h + .56, .09, .25, .38);
    pebble(jet, 0xff5620, 0, 6 + .92 * Math.sin(i * 3), 3.13, .36);
    pebble(jet, i % 2 ? 0x695467 : 0x946674, 0, 9.55 + Math.sin(i * 2) * .72, 1.22, 1.13, .86, 1.3);
  }
}

function spire(g) {
  drum(g, CREAM, 0, 2.83, 0, 2.81, 1.56, 5.66, 8);
  for (let i = 0; i < 3; i++) {
    const y = i * 2.26 + 1.25;
    const r = 3.67 - i * .58;
    drum(g, GOLD, 0, y, 0, r, r, .2, 8);
    drum(g, TEAL, 0, y + .49, 0, r, r * .55, .82, 8);
    for (let j = 0; j < 8; j++) {
      const corner = part(g, 0, y, 0);
      corner.rotation.y = j * PI / 4 + PI / 8;
      pebble(corner, GOLD, 0, .18, r, .25, .55, .25);
      box(corner, INK, 0, -.66, 2.62 - i * .5, .57, .88, .3);
    }
  }
  drum(g, 0xffdb61, 0, 7.23, 0, 1.13, 1.13, 1.84, 8);
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4 + PI / 8;
    drum(g, RED, 1.17 * Math.sin(a), 7.2, 1.17 * Math.cos(a), .12, .12, 1.73, 6);
  }
  drum(g, TEAL, 0, 8.98, 0, 1.94, 0, 2.24, 8);
  drum(g, GOLD, 0, 10.04, 0, .16, 0, 1.71, 8);
  pebble(g, GOLD, 0, 10.28, 0, .29);
}

function ruins(g) {
  for (const x of [-3, 3]) {
    for (let i = 0; i < 5; i++) {
      const stone = box(g, i % 2 ? 0xd69a68 : 0xedb87b, x, i + .49, 0, 1.66, .98, 2.39);
      stone.rotation.y = Math.sin(x + i) * .06;
    }
    for (const y of [.36, 4.79]) box(g, 0x985d43, x, y, 0, 2, .71, 2.64);
    for (const y of [1.4, 2.5, 3.6]) {
      box(g, TEAL, x, y, 1.24, .73, .73, .19).rotation.z = PI / 4;
      box(g, AQUA, x, y, 1.37, .34, .34, .1).rotation.z = PI / 4;
    }
  }
  for (let i = -5; i <= 5; i++) {
    const wedge = part(g, 0, 5.12);
    wedge.rotation.z = i * PI / 11;
    box(wedge, i % 2 ? 0xedb87b : 0xd69a68, 0, 3.02, 0, 1.06, 1.62, 2.46);
    if (i < -2 || i > 0) pebble(wedge, 0x74a543, 0, 3.76, .27, .85, .56, 1.16);
  }
  box(g, TEAL, 0, 8.07, 0, 1.46, 2.26, 2.78);
  box(g, GOLD, 0, 8.09, 1.44, .91, .91, .31).rotation.z = PI / 4;
  box(g, AQUA, 0, 8.09, 1.61, .46, .46, .18).rotation.z = PI / 4;
}

function crown(g) {
  const colors = [0xff375c, 0xff842c, 0xffdf33, 0x55de70, 0x25cbd5, 0x3783fc, 0xb664ff];
  colors.forEach((color, i) => ring(g, color, 0, 5.1, -1.4, 4.27 - .28 * i, .17, PI));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      pebble(g, WHITE, (2.47 + .56 * i) * side, 4.7 + .55 * (i % 2), -.98, .92, .83, 1.12);
    }
  }
  drum(g, INK, 0, .33, 0, 3.65, 3.5, .66);
  drum(g, GOLD, 0, .74, 0, 3.38, 3.29, .18);
  drum(g, 0x904dce, 0, 1.28, 0, 2.72, 2.63, .94);
  drum(g, GOLD, 0, 2.46, 0, 2.13, 2.48, 1.55);
  drum(g, 0xffdf4e, 0, 1.88, 0, 2.33, 2.38, .34);
  pebble(g, 0xcc214a, 0, 3.02, 0, 2.51, 2.24, 2.51);
  for (let i = 0; i < 8; i++) {
    const tip = part(g);
    tip.rotation.y = i * PI / 4;
    const point = part(tip, 0, 3.12, 2.07);
    point.rotation.x = .23;
    const h = i % 2 ? 1.67 : 2.47;
    drum(point, 0xffd12f, 0, h / 2, 0, 1.01, .06, h, 4).rotation.y = PI / 4;
    pebble(point, GOLD, 0, h, 0, .32);
    box(tip, i % 2 ? 0xef2451 : 0x20cbf6, 0, 2.74, 2.35, .73, .73, .32).rotation.z = PI / 4;
  }
}

const builders = [mill, balloon, factory, icePalace, garden, orbit, volcano, spire, ruins, crown];

export function landmark(index) {
  const group = new THREE.Group();
  builders[index](group);
  return group;
}
