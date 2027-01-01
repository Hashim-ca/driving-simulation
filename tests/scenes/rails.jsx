// python3 tests/shot.py tests/scenes/rails.jsx
// Use the browser's finished road index. The Node world builds its own after Sim.init.
const road = S.car.w.road, contacts = [];
for (let i = 0; i <= 2800; i++) {
  const x = -263.5 - i / 100;
  road.h(x, 46.3);
  if (road.on === 5 && (!contacts.length || contacts[contacts.length - 1] - x > .2)) contacts.push(x);
}
if (contacts.length !== 4) throw Error('Expected four rails across 4th Street, found ' + contacts);
return contacts;
