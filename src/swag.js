// Swag: the backpacks of this neighbourhood carry the names of its companies, a woven label on the front pocket. Plain lettering of ours, never a logo; a few names are jokes.
//
//   Swag.hang(person, model, device)   before a person is put on the street: sews a label on whoever wears a backpack (PACK), a different one each time
//   Swag.paint()               once the typefaces are there: draws all labels into one small picture
//
// A label is one flat piece on the bone of the chest, drawn only with the fine model of a person, so it costs one draw for each backpack within 18 m.
const Swag = {}; if (typeof window !== 'undefined') window.Swag = Swag;
{
  // model -> [height, depth, width, height] of the front pocket in metres, as models/mkpeople.py prints them ("swag")
  const PACK = Swag.PACK = { 0: [1.1615, -.2823, .2386, .2263], 2: [1.1543, -.2702, .2347, .2225], 4: [1.1226, -.2835, .2280, .2162], 8: [1.1358, -.2863, .2293, .2175], 14: [1.1535, -.2770, .2333, .2213] };
  const TILT = 4; // degrees that a backpack leans, see backpack() in models/pcloth.py
  const GROT = '700 $px "Hanken Grotesk","Helvetica Neue",Arial,sans-serif', BOOK = '700 $px "Libre Caslon Text",Georgia,serif', GEO = '500 $px Jost,Futura,sans-serif', MONO = '500 $px "DM Mono",Menlo,monospace';
  // what it says, ground, letters, typeface
  const LABELS = [
    ['OpenAI', '#0d0d0d', '#ffffff', GROT], ['Anthropic', '#e9e4d8', '#1c1a17', BOOK],
    ['Sixtyfour', '#f5f5f5', '#0a0a0a', GEO], ['Devin', '#fbfbfa', '#191919', GROT], ['PostHog', '#d5dcc3', '#1e1f23', GROT], ['WorkOS', '#f1f1fb', '#4b4bd8', GROT],
    ['Databricks', '#1b2b30', '#ff5a3c', GROT], ['Vercel', '#000000', '#ffffff', GEO], ['Figma', '#ffffff', '#16161a', GROT], ['Notion', '#ffffff', '#111111', BOOK],
    ['Perplexity', '#12343b', '#e8f3f2', GEO], ['Cloudflare', '#f38020', '#ffffff', GROT],
    ['ex-stealth', '#23262b', '#9aa3ad', MONO], ['pre-revenue', '#f4e34a', '#141414', GROT], ['YC reject x3', '#ff6a2b', '#ffffff', GROT], ['my agent’s bag', '#dfe8ff', '#1a2a5e', GEO],
  ];
  const COLS = 2, CELL_W = 256, CELL_H = 80, ROWS = LABELS.length / COLS;
  const first = Math.floor(Math.random() * 2); // the two that everybody looks for are always about, the rest in another order each time
  const order = LABELS.map((_, i) => i).sort((a, b) => (a < 2 ? -1 : 0) - (b < 2 ? -1 : 0) || (a < 2 ? (a === first ? -1 : 1) : 0));
  for (let i = order.length - 1; i > 2; i--) { const j = 2 + Math.floor(Math.random() * (i - 1)); [order[i], order[j]] = [order[j], order[i]]; }
  let texture = null, material = null, given = 0;
  const meshes = new Map();

  const dressed = device => {
    if (material) return material;
    texture = new pc.Texture(device, { name: 'swag', width: COLS * CELL_W, height: ROWS * CELL_H, format: pc.PIXELFORMAT_SRGBA8, mipmaps: true, anisotropy: 4, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE });
    material = new pc.StandardMaterial();
    material.name = 'swag';
    material.useMetalness = true;
    material.metalness = 0;
    material.gloss = .15;
    material.diffuseMap = texture;
    material.update();
    return Fade.one(material);
  };
  const label = (device, k) => { // one metre wide; its scale is the pocket's
    if (meshes.has(k)) return meshes.get(k);
    const x = k % COLS, y = Math.floor(k / COLS), e = 1.5, u0 = (x * CELL_W + e) / (COLS * CELL_W), u1 = ((x + 1) * CELL_W - e) / (COLS * CELL_W), v0 = (y * CELL_H + e) / (ROWS * CELL_H), v1 = ((y + 1) * CELL_H - e) / (ROWS * CELL_H), h = CELL_H / CELL_W / 2;
    const mesh = new pc.Mesh(device);
    mesh.setPositions([.5, -h, 0, -.5, -h, 0, -.5, h, 0, .5, h, 0]); // seen from behind the person: left is +x
    mesh.setNormals([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]);
    mesh.setUvs(0, [u0, v1, u1, v1, u1, v0, u0, v0]);
    mesh.setIndices([0, 1, 2, 0, 2, 3]);
    mesh.update();
    meshes.set(k, mesh);
    return mesh;
  };

  Swag.hang = (person, model, device) => {
    const pocket = PACK[model], bone = pocket && person.findByName('chest');
    if (!bone) return;
    const [y, z, w] = pocket, e = new pc.Entity('swag');
    e.addComponent('render', { meshInstances: [new pc.MeshInstance(label(device, order[given++ % order.length]), dressed(device))], castShadows: false });
    // from the place on the standing model into the bone's own measure: at this moment the person still stands as it was made
    const size = w * .90, at = new pc.Mat4().setTRS(new pc.Vec3(0, y, z - .004), new pc.Quat().setFromEulerAngles(TILT, 0, 0), new pc.Vec3(size, size, size));
    const local = new pc.Mat4().copy(bone.getWorldTransform()).invert().mul(at);
    e.setLocalPosition(local.getTranslation());
    e.setLocalRotation(new pc.Quat().setFromMat4(local));
    e.setLocalScale(local.getScale());
    bone.addChild(e);
  };

  Swag.paint = () => {
    if (!texture) return;
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = COLS * CELL_W;
    c.height = ROWS * CELL_H;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    LABELS.forEach(([text, ground, ink, face], k) => {
      const x = k % COLS * CELL_W, y = Math.floor(k / COLS) * CELL_H;
      g.fillStyle = ground;
      g.fillRect(x, y, CELL_W, CELL_H);
      g.strokeStyle = ink;
      g.globalAlpha = .35;
      g.lineWidth = 1.5;
      g.setLineDash([5, 4]); // the seam
      g.strokeRect(x + 5, y + 5, CELL_W - 10, CELL_H - 10);
      g.setLineDash([]);
      g.globalAlpha = 1;
      g.fillStyle = ink;
      let size = 58;
      do g.font = face.replace('$', size); while (g.measureText(text).width > CELL_W - 26 && --size > 10);
      g.fillText(text, x + CELL_W / 2, y + CELL_H / 2 + size * .04);
    });
    texture.setSource(c);
  };
}
