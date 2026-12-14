import {createServer} from "node:http";
import {readFile,realpath} from "node:fs/promises";
import {join,extname} from "node:path";
import {checkout,within} from "../workspace.ts";

const contentTypes:Record<string,string>={
  ".bin":"application/octet-stream",
  ".js":"text/javascript",".css":"text/css",".html":"text/html",".pdf":"application/pdf",".json":"application/json"
};
export async function preview(port=0) {
  const root=await realpath(join(checkout,"docs"));
  const server=createServer(async (request,response)=>{
    try {
      const path=new URL(request.url || "/","http://localhost").pathname;
      const file=await realpath(join(root,path==="/"?"index.html":decodeURIComponent(path)));
      const mime=contentTypes[extname(file)];
      if (!mime || !within(root,file)) throw Error("Unknown file");
      const bytes=await readFile(file);
      response.writeHead(200,{"Content-Type":mime,"Cache-Control":"no-store"}).end(bytes);
    } catch {
      response.writeHead(404).end("Not found");
    }
  });
  await new Promise<void>((ok,fail)=>server.once("error",fail).listen(port,"127.0.0.1",ok));
  const address=server.address();
  if (!address || typeof address==="string") throw Error("No local preview");
  return {server,url:"http://127.0.0.1:"+address.port+"/"};
}
if (import.meta.main) console.log((await preview(8766)).url);
