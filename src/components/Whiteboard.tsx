import { useEffect,useRef,useState,useCallback } from 'react'
import { ref,onValue,push,remove,set } from 'firebase/database'
import { useRoom } from '../context/RoomContext'
import { db } from '../lib/firebase'

type Point={x:number;y:number}
type Tool='pen'|'eraser'|'shape'
type Mark={id:string;tool:Tool;color:string;width:number;points:Point[]}
type Background='white'|'dark'|'dotted'
export default function Whiteboard({width=1200,height=800}:{width?:number;height?:number}){
  const {currentRoom,isPresenter}=useRoom()
  const roomId=currentRoom?.roomId
  const canvas=useRef<HTMLCanvasElement>(null)
  const draft=useRef<Mark|null>(null)
  const [marks,setMarks]=useState<Mark[]>([])
  const [background,setBackground]=useState<Background>('white')
  const [tool,setTool]=useState<Tool>('pen')
  const [color,setColor]=useState('#000000')
  const [lineWidth,setLineWidth]=useState(3)
  const [error,setError]=useState('')
  const paint=useCallback(()=>{
    const c=canvas.current,ctx=c?.getContext('2d');if(!ctx||!c)return
    ctx.clearRect(0,0,c.width,c.height)
    const draw=(m:Mark)=>{
      if(!m.points?.length)return
      ctx.save();ctx.lineWidth=m.width;ctx.strokeStyle=m.color;ctx.lineCap='round';ctx.lineJoin='round'
      if(m.tool==='eraser')ctx.globalCompositeOperation='destination-out'
      const first=m.points[0],last=m.points[m.points.length-1]
      if(m.tool==='shape')ctx.strokeRect(first.x,first.y,last.x-first.x,last.y-first.y)
      else {ctx.beginPath();ctx.moveTo(first.x,first.y);for(const p of m.points.slice(1))ctx.lineTo(p.x,p.y);if(m.points.length===1)ctx.lineTo(first.x+.1,first.y+.1);ctx.stroke()}
      ctx.restore()
    }
    marks.forEach(draw);if(draft.current)draw(draft.current)
  },[marks])
  useEffect(()=>{paint()},[paint])
  useEffect(()=>{
    if(!roomId)return
    const a=onValue(ref(db,`rooms/${roomId}/boardState/strokes`),s=>{
      const list:Mark[]=[];s.forEach(child=>{const v=child.val();if(v?.points)list.push({...v,id:child.key!});else if(typeof v?.x==='number')list.push({...v,id:child.key!,points:[{x:v.x,y:v.y}]})});setMarks(list)
    },()=>setError('Cannot read board'))
    const b=onValue(ref(db,`rooms/${roomId}/boardBackground`),s=>setBackground(s.val()||'white'))
    return()=>{a();b()}
  },[roomId])
  const point=(e:React.PointerEvent<HTMLCanvasElement>):Point=>{
    const r=e.currentTarget.getBoundingClientRect()
    return {x:Math.max(0,Math.min(width,(e.clientX-r.left)*width/r.width)),y:Math.max(0,Math.min(height,(e.clientY-r.top)*height/r.height))}
  }
  const start=(e:React.PointerEvent<HTMLCanvasElement>)=>{
    if(!isPresenter||!roomId)return
    e.currentTarget.setPointerCapture(e.pointerId);draft.current={id:'draft',tool,color,width:lineWidth,points:[point(e)]};paint()
  }
  const move=(e:React.PointerEvent<HTMLCanvasElement>)=>{
    const m=draft.current;if(!m||!isPresenter)return
    const p=point(e);if(m.tool==='shape')m.points=[m.points[0],p];else if(m.points.length<2000)m.points.push(p)
    paint()
  }
  const finish=async(e:React.PointerEvent<HTMLCanvasElement>)=>{
    const m=draft.current;draft.current=null
    if(!m||!roomId||!isPresenter){paint();return}
    if(m.points.length<2000)m.points.push(point(e))
    try{await push(ref(db,`rooms/${roomId}/boardState/strokes`),{tool:m.tool,color:m.color,width:m.width,points:m.points});setError('')}catch{setError('Drawing permission denied');paint()}
  }
  const action=async(fn:()=>Promise<unknown>)=>{try{await fn();setError('')}catch{setError('Board change denied')}}
  return <section className="flex flex-col bg-gray-100 dark:bg-gray-900 h-full">
    <div className="flex flex-wrap gap-2 p-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-white">
      <span>{isPresenter?'Presenter':'Viewer'} · {marks.length} strokes</span>
      {(['pen','eraser','shape'] as Tool[]).map(t=><button key={t} disabled={!isPresenter} aria-pressed={tool===t} onClick={()=>setTool(t)}>{t}</button>)}
      <input aria-label="Drawing color" type="color" value={color} onChange={e=>setColor(e.target.value)} disabled={!isPresenter}/>
      <input aria-label="Stroke width" type="range" min="1" max="20" value={lineWidth} onChange={e=>setLineWidth(Number(e.target.value))} disabled={!isPresenter}/>
      <button disabled={!isPresenter||!marks.length} onClick={()=>void action(()=>remove(ref(db,`rooms/${roomId}/boardState/strokes/${marks.at(-1)!.id}`)))}>Undo</button>
      <button disabled={!isPresenter||!marks.length} onClick={()=>void action(()=>remove(ref(db,`rooms/${roomId}/boardState/strokes`)))}>Clear board</button>
      {(['white','dark','dotted'] as Background[]).map(bg=><button key={bg} disabled={!isPresenter} aria-pressed={background===bg} onClick={()=>void action(()=>set(ref(db,`rooms/${roomId}/boardBackground`),bg))}>{bg}</button>)}
    </div>
    {error&&<p role="alert" className="text-red-500">{error}</p>}
    <div className="overflow-auto flex-1 flex items-center justify-center">
      <canvas data-testid="whiteboard" ref={canvas} width={width} height={height} onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={()=>{draft.current=null;paint()}}
        className="max-w-full h-auto border touch-none cursor-crosshair shadow"
        style={{backgroundColor:background==='dark'?'#1f2937':'#fff',backgroundImage:background==='dotted'?'radial-gradient(#a0a0a0 1px,transparent 1px)':'none',backgroundSize:'20px 20px'}}/>
    </div>
  </section>
}
