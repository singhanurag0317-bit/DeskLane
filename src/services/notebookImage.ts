export type Point={x:number;y:number}
export type Mark={id?:string;tool:'pen'|'eraser'|'shape';color:string;width:number;points:Point[]}
export const IMAGE_LIMIT=262144
export function encodeJpeg(source:HTMLCanvasElement){
  const c=document.createElement('canvas')
  let scale=Math.min(1,1280/Math.max(source.width,source.height))
  for(let attempt=0;attempt<10;attempt++){
    c.width=Math.max(1,Math.round(source.width*scale));c.height=Math.max(1,Math.round(source.height*scale))
    const ctx=c.getContext('2d')!;ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(source,0,0,c.width,c.height)
    for(const quality of [.85,.72,.58,.45,.32]){
      const url=c.toDataURL('image/jpeg',quality)
      if(url.startsWith('data:image/jpeg;base64,')&&url.length<=IMAGE_LIMIT)return url
    }
    scale*=.8
  }
  throw new Error('Image is too large. Try capturing a smaller page.')
}
export function drawMark(ctx:CanvasRenderingContext2D,m:Mark){
  if(!m.points?.length)return
  ctx.save();ctx.lineWidth=m.width;ctx.strokeStyle=m.color;ctx.lineCap='round';ctx.lineJoin='round'
  if(m.tool==='eraser')ctx.globalCompositeOperation='destination-out'
  const first=m.points[0],last=m.points[m.points.length-1]
  if(m.tool==='shape')ctx.strokeRect(first.x,first.y,last.x-first.x,last.y-first.y)
  else{ctx.beginPath();ctx.moveTo(first.x,first.y);for(const p of m.points.slice(1))ctx.lineTo(p.x,p.y);if(m.points.length===1)ctx.lineTo(first.x+.1,first.y+.1);ctx.stroke()}
  ctx.restore()
}
export async function compositeNotebook(url:string,marks:Mark[]){
  const image=new Image();image.src=url;await image.decode()
  const c=document.createElement('canvas');c.width=1200;c.height=800
  const ctx=c.getContext('2d')!;ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)
  const factor=Math.min(c.width/image.width,c.height/image.height)
  const w=image.width*factor,h=image.height*factor
  ctx.drawImage(image,(c.width-w)/2,(c.height-h)/2,w,h)
  const ink=document.createElement('canvas');ink.width=c.width;ink.height=c.height
  const layer=ink.getContext('2d')!;marks.forEach(m=>drawMark(layer,m));ctx.drawImage(ink,0,0)
  return encodeJpeg(c)
}
