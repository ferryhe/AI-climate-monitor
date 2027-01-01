import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {preview} from "../toolkit/preview/index.ts";
import {render} from "../toolkit/dashboard/index.ts";
import {read} from "../toolkit/workspace.ts";
import type {ArchiveIndex} from "../contracts/archive.ts";

const browser=await chromium.launch({channel:"chrome",headless:true});
const {server,url}=await preview();
const catalog=read("docs/data/catalog.json") as ArchiveIndex|{version:1};
try {
  const offline=await browser.newPage();
  const offlineErrors:string[]=[];
  offline.on("pageerror",error=>offlineErrors.push(error.message));
  await offline.setContent(render({issues:[{issue:"sample",label:"Sample",edition:"1",month:"2026-01",
    pdf:"sample.pdf",review:"review.html",items:[],sources:[]}],events:[]}));
  await offline.locator('#month option[value="sample"]').waitFor({state:"attached",timeout:5000});
  assert.deepEqual(offlineErrors,[]);
  await offline.close();
  for (const width of [1440,1024,768,390,320]) {
    const t=await browser.newPage({viewport:{width,height:920}});
    t.setDefaultTimeout(6000);
    const errors:string[]=[];
    t.on("pageerror",err=>errors.push(err.message));
    t.on("response",r=>{if(r.status()>=400) errors.push(r.url());});
    const files:string[]=[];
    t.on("request",r=>{if(r.url().includes("/data/"))files.push(r.url().split("/").at(-1)!);});
    const items=t.locator("article");
    const checkFolds=async()=>{
      const article=items.first();
      const description=article.locator("details.description"),evidence=article.locator("details.evidence");
      assert.equal(await items.locator("details.description:not([open])").count(),await items.count());
      assert.equal(await items.locator("details.evidence:not([open])").count(),await items.count());
      await evidence.locator("summary").click();
      const url=await article.locator("h3 a").getAttribute("href");
      assert.equal(await evidence.locator("a").count(),1);
      assert.equal(await evidence.locator("a").getAttribute("href"),url);
      assert.equal(await evidence.textContent(),"Source evidence"+url);
      assert.equal(await description.locator("p").isVisible(),false);
      await description.locator("summary").click();
      assert.equal(await description.locator("p").isVisible(),true);
      assert.equal(await t.evaluate(()=>document.body.scrollWidth),width);
    };
    const nav=async(key:string)=>{
      const selector="nav a[href='#"+key+"']";
      await t.locator(selector).click();
      await t.locator(selector+"[aria-current]").waitFor();
      await t.locator("#results:not([aria-busy])").waitFor();
    };
    await t.goto(url);
    await t.locator("nav a[aria-current]").waitFor();
    if(catalog.version===2){
      const ready=async()=>{await t.locator("#results:not([aria-busy])").waitFor();};
      const fits=async()=>assert.equal(await t.evaluate(()=>document.body.scrollWidth),width);
      await t.locator(".country-tag").first().waitFor();
      assert.equal(await t.locator("#download").innerText(),"Not provided");
      assert.equal(await t.locator("#download").getAttribute("href"),null);
      assert.equal(await items.count(),15);
      assert.deepEqual([...files].sort(),["catalog.json","land.bin"]);
      await fits();
      if(width===1440){
        const capabilities="https://aiclimate.aiforactuaries.org/v1/sites/climate/capabilities";
        let checks=0;
        await t.route(capabilities,route=>{checks++;return route.abort();});
        const launcher=t.getByRole("button",{name:"Ask Climate AI"});
        const chat=t.locator("ake-chat");
        assert.equal(await chat.count(),0);
        assert.equal(checks,0);
        await launcher.press("Enter");
        const retry=chat.getByRole("button",{name:"Retry"});
        await retry.waitFor();
        assert.match(await chat.getByRole("status").innerText(),/unavailable/i);
        await chat.locator("#filters dd").getByText("All permitted",{exact:true}).waitFor();
        await retry.click();
        await retry.waitFor();
        assert.equal(checks,2);
        const id=catalog.editions.at(-1)!.issue;
        await t.selectOption("#month",id);
        await chat.locator("#filters dd").getByText(id,{exact:true}).waitFor();
        await chat.getByRole("dialog",{name:/Public sources beta/}).getByText(/Search public sources only/).waitFor();
        assert.match(await chat.getByRole("status").innerText(),/unavailable/i);
        await retry.click();
        await retry.waitFor();
        assert.equal(checks,3);
        await chat.getByRole("button",{name:"Close chat"}).press("Escape");
        await launcher.waitFor();
        assert.ok(await launcher.evaluate(button=>button===document.activeElement));
        await t.selectOption("#month","");
        await ready();
        await t.unroute(capabilities);
      }
      const peer=t.getByRole("link",{name:"Open Actuarial AI Monitor"});
      assert.equal(await peer.getAttribute("href"),"https://ferryhe.github.io/AI-Actuarial-CaseStudy/");
      assert.ok(await peer.isVisible());
      const ocean=()=>t.locator("#ocean stop").first().evaluate(node=>getComputedStyle(node).stopColor);
      assert.equal(await ocean(),"rgb(244, 252, 255)");
      await t.getByRole("button",{name:"Switch to dark mode"}).click();
      assert.equal(await ocean(),"rgb(40, 81, 106)");
      assert.ok(await t.locator("#theme-toggle .sun").isVisible());
      await fits();
      assert.equal(await t.locator("#month option").count(),catalog.editions.length+1);
      assert.match(await t.locator("#count").innerText(),new RegExp("^"+catalog.rows.length+" of "+catalog.rows.length));
      await checkFolds();
      await t.locator("#pages button").last().click();await ready();
      assert.deepEqual(files.slice(2),[catalog.files["page-1"]]);
      await t.locator("#pages button").first().click();await ready();
      assert.equal(files.length,3);
      await nav("summary");await fits();
      const totals=async()=>{
        assert.deepEqual((await t.locator("#metrics dt").allTextContents()).slice(0,2),["Total reports","Reports shown"]);
        assert.deepEqual((await t.locator("#metrics dd").allTextContents()).slice(0,2),[String(catalog.editions.length),"1"]);
      };
      await totals();
      assert.equal(await t.locator(".lead[open]").count(),1);
      assert.equal(await t.locator(".development[open]").count(),0);
      assert.equal(files.filter(x=>x.startsWith("summary-")).length,1);
      const developments=t.locator(".chapter").filter({has:t.locator(".development")});
      await developments.locator(":scope > summary").click();
      await developments.locator(".development > summary").first().click();
      assert.ok(await developments.locator(".development[open] .summary-links a").first().isVisible());
      const deadlines=t.locator(".chapter").filter({has:t.locator("summary",{hasText:/time-sensitive items/i})});
      await deadlines.locator("summary").click();
      assert.ok(await deadlines.locator("p + .summary-links a").first().isVisible());
      assert.equal(await t.locator(".lead .summary-links").count(),0);
      await fits();
      if(width===1440){
        for(const d of catalog.editions){
          await t.selectOption("#month",d.issue);await ready();
          assert.equal(await t.locator("#edition").innerText(),d.label);
          assert.equal(await t.locator(".lead[open]").count(),1);
        }
      }
      await nav("dates");
      if(catalog.files.curated){
        await fits();
        const tabs=t.locator(".date-switch button");
        assert.equal(await tabs.first().getAttribute("aria-pressed"),"true");
        const counts=(await t.locator(".date-buckets b").allTextContents()).map(Number);
        assert.equal(counts[0]+counts[1]+counts[2],counts[3]);
        if(width===1440){
          await t.getByRole("combobox",{name:"Status"}).selectOption("Published");
          assert.equal(await t.locator(".date-buckets [aria-pressed=true]").getAttribute("data-period"),"history");
          await t.locator("article .date-update").first().click();
          await t.locator("body[data-view=updates] #results:not([aria-busy])").waitFor();
          assert.equal(await items.count(),1);
          assert.ok(await items.locator("h3").innerText());
          await t.locator("main #reset").click();await ready();
          await nav("dates");
        }
        await tabs.last().click();await ready();
      }
      assert.equal(await t.inputValue("#period"),"upcoming");
      await t.selectOption("#period","all");await ready();
      assert.equal(await items.count(),await t.locator(".description:not([open])").count());
      assert.ok(await items.count());await fits();
      await t.selectOption("#event-type","DEADLINE");await ready();
      assert.ok(await items.count());
      assert.ok((await t.locator(".badge").allTextContents()).every(x=>x==="DEADLINE"));
      await nav("insight");await fits();
      await totals();
      const newest=catalog.editions.at(-1)!.issue;
      assert.equal(await t.inputValue("#month"),newest);
      assert.deepEqual(await t.locator(".edition-note h4").allTextContents(),["In brief"]);
      assert.equal(await t.locator(".chapter[open]").count(),0);
      assert.equal(await t.locator("#rows a[href*='.pdf#page='],#rows a[download]").count(),0);
      assert.equal(await items.count(),0);
      const first=t.locator(".chapter").first();
      await first.locator("summary").click();
      await items.first().waitFor();
      const title=await items.first().locator("h3 a").innerText();
      await first.locator("summary").click();
      assert.equal(await items.first().isVisible(),false);
      await t.fill("#query",title.slice(0,20));
      await items.first().waitFor();
      assert.equal(await items.locator(".description").count(),0);
      await t.fill("#query","");
      const mode=t.getByRole("combobox",{name:"AI Insight source"});
      if(await mode.isVisible()){
        assert.equal(await mode.inputValue(),"imported");
        await mode.selectOption("generated");await ready();
        assert.equal(await t.locator(".chapter").count(),2);
        await mode.selectOption("imported");await ready();
      }
      await t.selectOption("#month","");await ready();
      assert.equal(await t.locator(".edition-note h4").count(),catalog.editions.length);
      await t.locator("main #reset").click();await ready();
      assert.equal(await t.inputValue("#month"),newest);
      await nav("sources");await fits();
      assert.equal(await t.inputValue("#month"),"");
      assert.ok(await items.count());
      assert.equal(await items.locator("details.description:not([open])").count(),await items.count());
      const profile=items.first().locator("details.description");
      await profile.locator("summary").click();
      assert.ok(await profile.locator("p").isVisible());
      await profile.locator("summary").click();
      assert.ok(await items.getByRole("button",{name:/Browse (updates|dates)/}).first().isVisible());
      await fits();
      await nav("updates");await fits();
      const id=catalog.editions[0].issue;
      await t.selectOption("#month",id);await ready();
      const term=(await items.first().locator("h3").innerText()).slice(0,18);
      await t.fill("#query",term);
      await t.waitForFunction(()=>document.querySelector("#count")?.textContent?.split(" ")[0]!==document.querySelector("#count")?.textContent?.split(" ")[2]);
      await ready();
      assert.ok(await items.count());
      assert.deepEqual(files.filter(x=>x.startsWith("search-")),[catalog.files["search-"+id]]);
      await t.reload();
      await t.getByRole("button",{name:"Switch to light mode"}).click();
      assert.equal(await ocean(),"rgb(244, 252, 255)");
      assert.ok(await t.locator("#theme-toggle .moon").isVisible());
      assert.deepEqual(errors,[]);
      await t.close();
      console.log("Paged archive passed at "+width+"px");
      continue;
    }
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
    assert.ok(await t.locator("nav a").first().evaluate(a=>parseFloat(getComputedStyle(a).fontSize))>=16);
    assert.equal(await items.count(),3);
    assert.match(await items.first().locator("h3 a").getAttribute("href")??"",/^https:/);
    await checkFolds();
    await t.selectOption("#source","wmo");
    await nav("summary");
    assert.match(await items.innerText(),/coastal assumptions/);
    await t.click("#reset");
    assert.equal(await t.locator(".lead[open]").count(),1);
    assert.equal(await t.locator(".chapter:not([open]) .development:not([open])").count(),2);
    await t.selectOption("#country","US");
    assert.equal(await items.count(),1);
    await t.click("#reset");
    await t.clock.setFixedTime(new Date("2025-06-04T12:00:00Z"));
    await nav("events");
    assert.equal(await t.inputValue("#period"),"upcoming");
    assert.equal(await items.count(),2);
    assert.match(await items.first().innerText(),/Global Platform/);
    await checkFolds();
    await t.selectOption("#period","past");
    assert.equal(await items.count(),1);
    await t.selectOption("#event-type","CONFERENCE");
    assert.equal(await items.count(),0);
    await t.click("#rows button");
    assert.equal(await items.count(),2);
    await t.reload();
    await t.waitForSelector("article");
    assert.equal(await t.inputValue("#event-type"),"CONFERENCE");
    await t.selectOption("#event-type","");
    assert.equal(await items.count(),3);
    await t.fill("#query","Belém");
    assert.equal(await items.count(),1);
    await t.click("#reset");
    await nav("insight");
    assert.equal(await items.count(),4);
    assert.equal(await items.locator("details").count(),0);
    assert.equal(await t.locator(".section-label").count(),2);
    await t.selectOption("#month","2025-01");
    await t.waitForSelector("#edition:text-is('January 2025')");
    assert.equal(await items.count(),2);
    assert.equal(await t.locator("#download").innerText(),"Not provided");
    assert.equal(await t.locator("#download").getAttribute("href"),null);
    assert.equal(await t.locator("#download").getAttribute("aria-disabled"),"true");
    await t.click("#directory");
    await t.waitForSelector("nav a[href='#sources'][aria-current]");
    assert.equal(await items.count(),6);
    await items.filter({hasText:"Munich Re"}).locator("button").click();
    await t.waitForSelector("nav a[href='#updates'][aria-current]");
    await t.reload();
    await t.waitForSelector("article .description summary");
    await items.locator(".description summary").click();
    assert.match(await items.innerText(),/140 billion/);
    await t.click("#reset");
    await t.selectOption("#month","2025-03");
    await t.waitForSelector("#edition:text-is('March 2025')");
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
