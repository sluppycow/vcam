// perf probe: frames per second (software renderer) in the intro and looking at the cruiser / the BearCat. CAR='x,z,yaw,pitch' TRK='x,z,yaw,pitch'
module.exports = async ({ ev, wait }) => {
  const fps = async (ms) => ev('new Promise((ok)=>{ let n=0; const t0=performance.now(); const f=()=>{ n++; if(performance.now()-t0<' + ms + ') requestAnimationFrame(f); else ok(+(n/((performance.now()-t0)/1000)).toFixed(2)); }; requestAnimationFrame(f); })');
  await ev('VCAM.start()'); await wait(1500);
  const a = await fps(5000); await ev('VCAM.skipIntro()'); await wait(1500); await ev('VCAM.P.hp=999');
  const [cx, cz, cy, cp] = process.env.CAR.split(','); await ev('VCAM.tp(' + cx + ',' + cz + ',' + cy + ',' + cp + ')'); await wait(1200); const b = await fps(4000);
  const [tx, tz, ty, tp] = process.env.TRK.split(','); await ev('VCAM.tp(' + tx + ',' + tz + ',' + ty + ',' + tp + ')'); await wait(1200); const c = await fps(4000);
  console.log('PERF intro ' + a + ' car ' + b + ' truck ' + c);
};
