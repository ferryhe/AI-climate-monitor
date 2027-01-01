import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {degrees,PDFDocument,PDFHexString,PDFString} from "@cantoo/pdf-lib";
import {layout} from "../toolkit/pdf/layout.ts";

const doc=await PDFDocument.create();
const first=doc.addPage([300,400]),second=doc.addPage([300,400]);
first.drawText("Source",{x:20,y:320,size:12});
first.drawText("Next",{x:20,y:280,size:12});
second.drawText("Destination",{x:20,y:320,size:12});
second.drawText("Remote",{x:20,y:280,size:12});
const url="https://example.org/report?a=1&b=2";
const ctx=doc.context;
const action=ctx.register(ctx.obj({S:"URI",URI:PDFHexString.fromText(url)}));
first.node.addAnnot(ctx.register(ctx.obj({Subtype:"Link",Rect:[80,340,20,315],A:action})));
first.node.addAnnot(ctx.register(ctx.obj({Subtype:"Link",Rect:[20,275,65,300],Dest:[second.ref,"Fit"]})));
second.setCropBox(10,20,280,370);
second.node.addAnnot(ctx.register(ctx.obj({Subtype:"Link",Rect:[20,315,100,340],
  A:{S:"GoTo",D:PDFString.of("overview")}})));
second.node.addAnnot(ctx.register(ctx.obj({Subtype:"Link",Rect:[20,275,100,300],
  A:{S:"GoToR",F:PDFString.of("other.pdf"),D:[0,"XYZ",null,130,null]}})));

const dir=mkdtempSync(join(tmpdir(),"monitor-pdf-"));
const file=join(dir,"test links.pdf");
try {
  writeFileSync(file,await doc.save());
  const result=layout(file);
  assert.deepEqual(result.annotations,[
    {page:1,x:20,y:60,right:80,bottom:85,url},
    {page:1,x:20,y:100,right:65,bottom:125,action:"/GoTo",pageTarget:2},
    {page:2,x:10,y:50,right:90,bottom:75,action:"/GoTo",target:"overview"},
    {page:2,x:10,y:90,right:90,bottom:115,action:"/GoToR",target:"[0, '/XYZ', NullObject, 130, NullObject]"}
  ]);
  assert.deepEqual(result.lines.map(l=>l.links),[[0],[1],[2],[3]]);
  const protectedDoc=await PDFDocument.load(await doc.save());
  protectedDoc.encrypt({ownerPassword:"test-owner",permissions:{copying:true}});
  writeFileSync(file,await protectedDoc.save());
  assert.deepEqual(layout(file).annotations,result.annotations);
  second.setRotation(degrees(90));
  writeFileSync(file,await doc.save());
  assert.throws(()=>execFileSync(process.execPath,["toolkit/pdf/annotations.ts",file],{stdio:"pipe"}),
    /Rotated pages need manual coordinate review/);
} finally {
  rmSync(dir,{recursive:true});
}
