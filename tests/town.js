// The real map with its traffic and people, without a browser: const { City, Sim, d, world } = require('./town.js')(folder of the sources, vehicles, people)
const fs = require('fs'), path = require('path');
const stub = () => { const f = function () { }, p = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () { } : k === 'length' ? 0 : k === 'then' ? undefined : p, apply: () => p, construct: () => p, set: () => true, has: () => true }); return p; };
module.exports = (dir = path.join(__dirname, '../src'), cars = 34, folk = 40) => {
  const S = stub(), names = [...fs.readFileSync(dir + '/index.html', 'utf8').matchAll(/src="([a-z_]+\.js)"/g)].map(m => m[1]).filter(f => !/^(car|touch|main|sim|textures|sky|water|animals|audio|tech|tech_list|posters|ads|art|edge)\.js$/.test(f)), said = [console.log, console.warn, console.error]; console.log = console.warn = console.error = () => { };
  const { City, Sim, Road, Damage, Broken } = new Function('pc', 'document', 'Tex', 'Sky', 'window', 'module', [...names, 'sim.js'].map(f => fs.readFileSync(dir + '/' + f, 'utf8')).join('\n') + '\nreturn { City, Sim, Road, Damage: typeof Damage === "undefined" ? null : Damage, Broken: typeof Broken === "undefined" ? null : Broken };')(S, S, S, S, {}, undefined), d = JSON.parse(fs.readFileSync(dir + '/city.json'));
  City.build(S, d); City.lamps = {}; Sim.init(d, cars, folk); [console.log, console.warn, console.error] = said; Road.rails(Sim.rails);
  const parked = Sim.standing.filter(s => !Sim.blocks(s.x, s.z, s.yaw, s.type));
  return { City, Sim, Road, d, parked, Damage, Broken };
};
