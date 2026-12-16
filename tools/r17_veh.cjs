// vehicle views after skipping the intro. cruiser at (5.2,18.3) yaw .35, bear cat at (-3,22.5) nose -X
// VIEWS=[[name,x,z,yaw,pitch],...]  LIGHT=n adds a neutral inspection light at the camera (clearly labelled as such in sheets); HUD is hidden
module.exports = async ({ ev, wait, shot }) => {
  const LIGHT = +process.env.LIGHT || 0;
  await ev('VCAM.start()'); await wait(1500); await ev('VCAM.skipIntro()'); await wait(1500);
  await ev('VCAM.P.hp=999; document.querySelectorAll("body > *:not(#c)").forEach(e=>{ if(e.tagName!=="SCRIPT") e.style.display="none"; }); const G=VCAM.G; if(G.arsenal&&G.arsenal.root) G.arsenal.root.visible=false; if(G.fpbody) G.fpbody.visible=false;');
  if (LIGHT) await ev('(()=>{const T=VCAM.THREE; const l=new T.PointLight(0xdfe6ff, ' + LIGHT + ', 14, 1.4); VCAM.G.scene.add(l); window.__il=l; })()');
  const views = JSON.parse(process.env.VIEWS || '[]');
  for (const [n, x, z, yaw, pitch] of views) { await ev('VCAM.tp(' + x + ',' + z + ',' + yaw + ',' + (pitch || 0) + ')'); if (LIGHT) await ev('(()=>{const c=VCAM.G.camera.position; __il.position.set(c.x - 0.3, c.y + 0.6, c.z)})()'); await wait(+process.env.W || 1600); await shot(n); }
  console.log('tris', await ev('JSON.stringify({car: VCAM.G.cruiser && VCAM.G.cruiser.userData.tris})'));
};
