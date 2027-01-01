import {readFileSync} from "node:fs";
import type {PDFObject} from "@cantoo/pdf-lib";
import type {Layout} from "./layout.ts";

// The bundled build avoids loading hundreds of modules for every PDF subprocess.
const bundle=new URL("../dist/pdf-lib.min.js",import.meta.resolve("@cantoo/pdf-lib"));
const {ParseSpeeds,PDFArray,PDFDict,PDFDocument,PDFHexString,PDFName,PDFNull,PDFNumber,PDFRef,PDFString}:
  typeof import("@cantoo/pdf-lib")=(await import(bundle.href)).default;

// Preserve the destination strings used in archived evidence and its checksums.
function destination(target:PDFObject) {
  if(target instanceof PDFString||target instanceof PDFHexString) return target.decodeText();
  if(target instanceof PDFName) return "/"+target.decodeText();
  if(target instanceof PDFArray) {
    const parts=target.asArray().map(v=>v instanceof PDFName?"'/"+v.decodeText()+"'":v===PDFNull?"NullObject":v.toString());
    return "["+parts.join(", ")+"]";
  }
  return target.toString();
}

// Some reports have an owner password but open normally with an empty user password.
const doc=await PDFDocument.load(readFileSync(process.argv[2]),{
  password:"",updateMetadata:false,parseSpeed:ParseSpeeds.Fastest
});
const pages=doc.getPages();
const numbers=new Map(pages.map((p,i)=>[p.ref,i+1]));
const name=PDFName.of;
const links:Layout["annotations"]=[];
for(const [i,page] of pages.entries()) {
  if(page.getRotation().angle) throw Error("Rotated pages need manual coordinate review");
  const box=page.node.CropBox()??page.node.MediaBox();
  const left=box.lookup(0,PDFNumber).asNumber(),top=box.lookup(3,PDFNumber).asNumber();
  const annotations=page.node.Annots();
  if(!annotations) continue;
  for(let j=0;j<annotations.size();j++) {
    const a=annotations.lookup(j,PDFDict);
    if(a.lookup(name("Subtype"))!==name("Link")) continue;
    const rect=a.lookup(name("Rect"),PDFArray);
    if(rect.size()!==4) throw Error("Invalid link rectangle");
    const [x0,y0,x1,y1]=[0,1,2,3].map(k=>rect.lookup(k,PDFNumber).asNumber());
    const link={page:i+1,x:Math.min(x0,x1)-left,y:top-Math.max(y0,y1),
      right:Math.max(x0,x1)-left,bottom:top-Math.min(y0,y1)};
    const action=a.lookupMaybe(name("A"),PDFDict);
    const uri=action?.lookupMaybe(name("URI"),PDFString,PDFHexString);
    if(uri) {
      links.push({...link,url:uri.decodeText()});
      continue;
    }
    const kind=action?.lookup(name("S"))?.toString()??"/GoTo";
    const target=a.lookup(name("Dest"))??action?.lookup(name("D"));
    const ref=target instanceof PDFArray?target.get(0):undefined;
    if(ref instanceof PDFRef) {
      const pageTarget=numbers.get(ref);
      if(!pageTarget) throw Error("Unknown link destination page");
      links.push({...link,action:kind,pageTarget});
    } else {
      links.push({...link,action:kind,target:target&&destination(target)});
    }
  }
}
process.stdout.write(JSON.stringify(links));
