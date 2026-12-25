import { useEffect,useRef,useState,useCallback } from 'react'
import { ref,onValue,push,remove,set } from 'firebase/database'
import { useRoom } from '../context/RoomContext'
import { db } from '../lib/firebase'
import { drawMark,type Point,type Mark } from '../services/notebookImage'

type Tool='pen'|'eraser'|'shape'
type Background='white'|'dark'|'dotted'
export default function Whiteboard({width=1200,height=800}:{width?:number;height?:number}){
  const {currentRoom,isPresenter}=useRoom()
  const roomId=currentRoom?.roomId
  const canvas=useRef<HTMLCanvasElement>(null)
  const draft=useRef<Mark|null>(null)
  const [marks,setMarks]=useState<Mark[]>([])
  const [activePage,setActivePage]=useState('plain')
  const [pageUrl,setPageUrl]=useState('')
  const [background,setBackground]=useState<Background>('white')
  const [tool,setTool]=useState<Tool>('pen')
  const [color,setColor]=useState('#000000')
  const [lineWidth,setLineWidth]=useState(3)
  const [error,setError]=useState('')
  const paint=useCallback(()=>{
    const c=canvas.current,ctx=c?.getContext('2d');if(!ctx||!c)return
    ctx.clearRect(0,0,c.width,c.height)
    const draw=(m:Mark)=>drawMark(ctx,m)
    marks.forEach(draw);if(draft.current)draw(draft.current)
  },[marks])
  useEffect(()=>{paint()},[paint])
  useEffect(()=>{
    if(!roomId)return
    const a=onValue(ref(db,`rooms/${roomId}/boardState/activePage`),s=>{draft.current=null;setActivePage(s.val()||'plain')},()=>{} )
    const b=onValue(ref(db,`rooms/${roomId}/boardBackground`),s=>setBackground(s.val()||'white'),()=>{})
    return()=>{a();b()}
  },[roomId])
  const strokesPath=activePage==='plain'?'boardState/strokes':`boardState/pageStrokes/${activePage}`
  useEffect(()=>{
    if(!roomId)return
    const a=onValue(ref(db,`rooms/${roomId}/${strokesPath}`),s=>{
      const list:Mark[]=[];s.forEach(child=>{const v=child.val();if(v?.points)list.push({...v,id:child.key!});else if(typeof v?.x==='number')list.push({...v,id:child.key!,points:[{x:v.x,y:v.y}]})});setMarks(list)
    },()=>setError('Cannot read board'))
    const b=activePage==='plain'?null:onValue(ref(db,`rooms/${roomId}/sharedPages/${activePage}/url`),s=>setPageUrl(s.val()||''),()=>setPageUrl(''))
    if(activePage==='plain')setPageUrl('')
    return()=>{a();b?.()}
  },[roomId,strokesPath,activePage])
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
    try{await push(ref(db,`rooms/${roomId}/${strokesPath}`),{tool:m.tool,color:m.color,width:m.width,points:m.points});setError('')}catch{setError('Drawing permission denied');paint()}
  }
  const action=async(fn:()=>Promise<unknown>)=>{try{await fn();setError('')}catch{setError('Board change denied')}}
  return <section className="flex flex-col bg-gray-100 dark:bg-gray-900 h-full">
    <div className="flex flex-wrap gap-2 p-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-white">
      <span>{activePage==='plain'?'':'Notebook page '+activePage+' · '}{isPresenter?'Presenter':'Viewer'} · {marks.length} strokes</span>
      {(['pen','eraser','shape'] as Tool[]).map(t=><button key={t} disabled={!isPresenter} aria-pressed={tool===t} onClick={()=>setTool(t)}>{t}</button>)}
      <input aria-label="Drawing color" type="color" value={color} onChange={e=>setColor(e.target.value)} disabled={!isPresenter}/>
      <input aria-label="Stroke width" type="range" min="1" max="20" value={lineWidth} onChange={e=>setLineWidth(Number(e.target.value))} disabled={!isPresenter}/>
      <button disabled={!isPresenter||!marks.length} onClick={()=>void action(()=>remove(ref(db,`rooms/${roomId}/${strokesPath}/${marks.at(-1)!.id}`)))}>Undo</button>
      <button disabled={!isPresenter||!marks.length} onClick={()=>void action(()=>remove(ref(db,`rooms/${roomId}/${strokesPath}`)))}>Clear board</button>
      {(['white','dark','dotted'] as Background[]).map(bg=><button key={bg} disabled={!isPresenter} aria-pressed={background===bg} onClick={()=>void action(()=>set(ref(db,`rooms/${roomId}/boardBackground`),bg))}>{bg}</button>)}
    </div>
    {error&&<p role="alert" className="text-red-500">{error}</p>}
    <div className="overflow-auto flex-1 flex items-center justify-center">
      <canvas data-testid="whiteboard" ref={canvas} width={width} height={height} onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={()=>{draft.current=null;paint()}}
        className="max-w-full h-auto border touch-none cursor-crosshair shadow"
        style={{backgroundImage:activePage!=='plain'&&pageUrl?`url(${pageUrl})`:background==='dotted'?'radial-gradient(#a0a0a0 1px,transparent 1px)':'none',backgroundSize:activePage!=='plain'?'contain':'20px 20px',backgroundPosition:'center',backgroundRepeat:activePage!=='plain'?'no-repeat':'repeat',backgroundColor:activePage!=='plain'?'#fff':background==='dark'?'#1f2937':'#fff'}}/>
    </div>
  </section>
}
