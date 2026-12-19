// Check the public Kystverket AIS stream from this deployment region.
// The probe never stores or returns vessel details.
import {connect} from "cloudflare:sockets";
import service from "./worker.mjs";
async function signals(){
  const socket=connect({hostname:"153.44.253.27",port:5631});
  try {
    const reader=socket.readable.getReader();
    const decoder=new TextDecoder();
    let data="";
    while(data.length<4096) {
      const {done,value}=await reader.read();
      if(done) break;
      data+=decoder.decode(value);
      if(data.includes("!AIVDM")) return "ais";
    }
    return "unexpected";
  } catch {return "unavailable";}
  finally {await socket.close().catch(()=>{});}
}
export default {
  async fetch(req,env) {
    const result=await service.fetch(req,env);
    if(!result.ok) return result;
    const timeout=new Promise(resolve=>setTimeout(()=>resolve("timeout"),11000));
    try {result.headers.set("X-Kystverket",await Promise.race([signals(),timeout]));}
    catch {result.headers.set("X-Kystverket","failed");}
    return result;
  }
};
