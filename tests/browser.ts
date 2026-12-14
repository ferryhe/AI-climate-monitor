import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {preview} from "../toolkit/preview/index.ts";
import {readFile} from "node:fs/promises";

const browser=await chromium.launch({channel:"chrome",headless:true});
const {server,url}=await preview();
try {
  for (const width of [1440,1024,768,390,320]) {
    const t=await browser.newPage({viewport:{width,height:920}});
    t.setDefaultTimeout(6000);
    const errors:string[]=[];
    t.on("pageerror",err=>errors.push(err.message));
    t.on("response",r=>{if(r.status()>=400) errors.push(r.url());});
    const items=t.locator("article");
    const nav=async(key:string)=>{
      const selector="nav a[href='#"+key+"']";
      await t.locator(selector).click();
      await t.locator(selector+"[aria-current]").waitFor();
    };
    await t.goto(url);
    await t.locator("#download[href]").waitFor();
    if (await t.locator("#sample").innerText() !== "Sample edition") {
      // Live editions may have different source counts, links and dates.
      for (const key of ["summary","events","insight","sources","updates"]) {
        await nav(key);
        assert.equal(await t.evaluate(()=>document.body.scrollWidth),width);
        assert.ok(await t.locator("#rows").innerText());
      }
      assert.deepEqual(errors,[]);
      await t.close();
      continue;
    }
    await t.locator(".country-tag").first().waitFor();
    assert.equal(await t.evaluate(()=>document.body.scrollWidth),width);
    assert.equal(await t.locator("nav a").count(),5);
    assert.equal(await items.count(),3);
    await t.selectOption("#source","wmo");
    await nav("summary");
    assert.match(await items.innerText(),/coastal assumptions/);
    await t.click("#reset");
    await t.selectOption("#country","US");
    assert.equal(await items.count(),1);
    await t.click("#reset");
    await nav("events");
    assert.equal(await items.count(),3);
    await t.fill("#query","Belém");
    assert.equal(await items.count(),1);
    await t.click("#reset");
    await nav("insight");
    assert.equal(await items.count(),4);
    await t.selectOption("#month","2025-01");
    await t.waitForSelector("#download[href='reports/2025-01.pdf']");
    assert.equal(await items.count(),2);
    const [download]=await Promise.all([t.waitForEvent("download"),t.click("#download")]);
    assert.equal((await readFile(await download.path())).subarray(0,5).toString(),"%PDF-");
    await t.click("#directory");
    await t.waitForSelector("nav a[href='#sources'][aria-current]");
    assert.equal(await items.count(),6);
    await items.filter({hasText:"Munich Re"}).locator("button").click();
    await t.waitForSelector("nav a[href='#updates'][aria-current]");
    await t.reload();
    assert.match(await items.innerText(),/140 billion/);
    await t.click("#reset");
    await t.selectOption("#month","2025-03");
    await t.waitForSelector("#download[href='reports/2025-03.pdf']");
    await t.click(".country-tag[data-country='US']");
    assert.equal(await t.inputValue("#country"),"US");
    assert.equal(await items.count(),1);
    assert.deepEqual(errors,[]);
    await t.close();
    console.log("Explorer passed at "+width+"px");
  }
} finally {
  await browser.close();
  server.close();
}
