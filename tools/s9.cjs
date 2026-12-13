module.exports = async ({ ev, wait, shot }) => {
  await ev('VCAM.start()'); await wait(3000);
  console.log(await ev('(()=>{const out=[];const vs=VCAM.G.vmScene;vs.traverse(o=>{if(o.isLight)out.push("L "+o.type+" "+o.intensity.toFixed(2)); }); const mats=new Map(); VCAM.W.root.traverse(o=>{if(o.isMesh&&o.visible){const m=o.material; const k=m.type+" "+(m.color?m.color.getHexString():"")+" e"+(m.emissive?m.emissive.getHexString():"")+" ei"+(m.emissiveIntensity||0)+" env"+m.envMapIntensity+" map"+!!m.map+" emap"+!!m.emissiveMap; mats.set(k,(mats.get(k)||0)+1);}}); return out.join("|")+" ## "+[...mats].map(a=>a.join(" x")).join(" ## ")+" ## exposure "+VCAM.G.renderer?.toneMappingExposure})()'));
};
