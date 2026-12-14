export interface AlignLook { name: string; background: readonly [string,string]; effects: readonly (readonly [string, Record<string, number | string>])[] }
export const ALIGN_LOOKS: AlignLook[] = [
  { name: 'Clean', background: ['#f4f1ea','#ddd9d0'], effects: [] },
  { name: 'Liquid', background: ['#d9e9ec','#809ca8'], effects: [['align-edge-glass',{width:38,refraction:55,dispersion:15,highlight:72,haze:18}]] },
  { name: 'Prism', background: ['#e8d7ff','#8acde0'], effects: [['align-edge-glass',{width:42,refraction:74,dispersion:55,highlight:82}],['align-color-fx',{bloom:36,chromatic:32,contrast:108,saturation:132,exposure:100}]] },
  { name: 'Lens', background: ['#dceafa','#8fabc7'], effects: [['align-card-glass',{width:42,refraction:62,dispersion:20}],['align-liquid-lens',{x:50,y:50,width:40,height:40,refraction:58,dispersion:20,highlight:70}]] },
  { name: 'Noir', background: ['#22232a','#090a0d'], effects: [['align-color-fx',{grain:18,vignette:55,contrast:132,saturation:0,exposure:78}]] },
  { name: 'Holo', background: ['#a9e6e9','#dca5ed'], effects: [['align-edge-glass',{refraction:65,dispersion:70,highlight:90}],['align-color-fx',{chromatic:38,saturation:150,bloom:28}]] },
  { name: 'Dreamy', background: ['#edcee6','#9fc6eb'], effects: [['align-color-fx',{bloom:44,saturation:118,contrast:92,exposure:112}]] },
  { name: 'Film', background: ['#ded0b7','#746254'], effects: [['align-color-fx',{grain:32,vignette:30,contrast:112,saturation:82,exposure:96}]] },
  { name: 'Neon', background: ['#10162b','#3d1c61'], effects: [['align-color-fx',{bloom:56,chromatic:18,saturation:158,contrast:130,exposure:112}]] },
] as const;
