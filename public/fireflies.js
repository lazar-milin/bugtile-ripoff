// Cosmetic lights run independently of turns and survive tile re-rendering.
export function createFireflyLights({random=Math.random,schedule=setTimeout,cancel=clearTimeout,onChange=()=>{}}={}) {
  const lights=new Map();
  function arm(id,light){
    light.timer=schedule(()=>{
      light.lit=!light.lit;
      onChange(id,light.frames[+light.lit]);
      arm(id,light);
    },2000+random()*18000);
  }
  return {
    // frames: the unlit and the lit artwork of the tile's type, in that order.
    src(id,frames){
      if(!lights.has(id)){const light={lit:false,frames};lights.set(id,light);arm(id,light);}
      const light=lights.get(id);return light.frames[+light.lit];
    },
    clear(){for(const light of lights.values())cancel(light.timer);lights.clear();}
  };
}
