import {plan} from "./engine.mjs"
self.onmessage=({data:{id,input}})=>{
  try {self.postMessage({id,result:plan(input)})}
  catch(error){self.postMessage({id,error:error.message})}
}
