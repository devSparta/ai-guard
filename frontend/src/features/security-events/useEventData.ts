import { useEffect, useState } from 'react'
import { eventError } from './security-events.api'

export function useEventData<T>(load:(signal:AbortSignal)=>Promise<T>, enabled:boolean, delay=0) {
  const [result,setResult] = useState<{load:typeof load;data?:T;error?:string}>()
  useEffect(()=>{
    if (!enabled) return
    const controller = new AbortController()
    const {signal} = controller
    const timer = setTimeout(()=>{
      load(signal).then(data=>{
        if (!signal.aborted) setResult({load,data})
      }).catch(e=>{
        if (!signal.aborted) setResult({load,error:eventError(e)})
      })
    },delay)
    return ()=>{clearTimeout(timer); controller.abort()}
  },[load,enabled,delay])
  return enabled && result?.load===load ? result : undefined
}
