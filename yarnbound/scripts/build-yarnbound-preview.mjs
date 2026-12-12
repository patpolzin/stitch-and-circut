import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { relative, resolve, sep } from "node:path";
const app=fileURLToPath(new URL("../",import.meta.url));
const dist=resolve(app,"dist");
await mkdir(resolve(dist,"stitch-yarnbound"),{recursive:true});
await copyFile(resolve(app,"preview/yarnbound.html"),resolve(dist,"index.html"));
const result=await build({external:["./*.woff2","./stitch-yarnbound/*"],metafile:true,absWorkingDir:app,entryPoints:{game:"src/arcade/stitch/client/yarnbound/standalone.ts",replayWorker:"src/arcade/stitch/client/yarnbound/replayWorker.ts"},outdir:dist,entryNames:"[name]",splitting:true,chunkNames:"chunks/[name]-[hash]",bundle:true,minify:true,format:"esm",platform:"browser",target:["es2022"],tsconfig:resolve(app,"tsconfig.json"),legalComments:"eof"});
await copyFile(resolve(app,"public/stitch-yarnbound/world.webp"),resolve(dist,"stitch-yarnbound/world.webp"));
console.log("Yarnbound standalone bundle built from the dedicated game repository.");
const {readFile,writeFile}=await import("node:fs/promises");
const register=JSON.parse(await readFile(resolve(app,"licensing/licenses.json"),"utf8"));
const packages=new Set(Object.values(result.metafile.outputs)
  .flatMap(o=>Object.keys(o.inputs))
  .map(f=>f.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean));
const notices=["Yarnbound · Credits",...register.original];
for(const pkg of [...packages].sort()){
  const dir=resolve(app,"node_modules",pkg);
  const meta=JSON.parse(await readFile(resolve(dir,"package.json"),"utf8"));
  if(!Object.hasOwn(register.browser,pkg)||register.browser[pkg]!==meta.license)
    throw new Error("Review the license before including "+pkg);
  // The colord tarball names the author and license but omits a license file.
  const license=pkg==="@pixi/colord"
    ? (await readFile(resolve(app,"node_modules/pixi.js/LICENSE"),"utf8"))
      .replace(/^Copyright.*$/m,"Copyright (c) Vlad Shilov")
    : await readFile(resolve(dir,pkg==="parse-svg-path"?"License":"LICENSE"),"utf8");
  notices.push(meta.name+" "+meta.version+"\n"+license);
}
const fonts=[];
for(const [pkg,license] of Object.entries(register.fonts)){
  const dir=resolve(app,"node_modules",pkg);
  const meta=JSON.parse(await readFile(resolve(dir,"package.json"),"utf8"));
  if(meta.license!==license)throw new Error("Review font license for "+pkg);
  const name=pkg.split("/")[1];
  const file=name+".woff2";
  await copyFile(resolve(dir,"files",name+"-latin-wght-normal.woff2"),resolve(dist,file));
  notices.push(pkg+" "+meta.version+"\n"+await readFile(resolve(dir,"LICENSE"),"utf8"));
  fonts.push(file);
}
await writeFile(resolve(dist,"NOTICE.txt"),notices.join("\n\n"));

// Rasterise our original spool mark with the image tool in the locked game build.
for(const size of [192,512]){
  await sharp(resolve(app,"preview/icon.svg")).resize(size,size).png()
    .toFile(resolve(dist,"icon-"+size+".png"));
}
await copyFile(resolve(app,"preview/manifest.webmanifest"),resolve(dist,"manifest.webmanifest"));
const outputs=Object.keys(result.metafile.outputs)
  .map(file=>relative(dist,resolve(app,file)).split(sep).join("/"));
const assets=["index.html","manifest.webmanifest","icon-192.png","icon-512.png",
  "stitch-yarnbound/world.webp","NOTICE.txt",...outputs,...fonts].sort();
const template=await readFile(resolve(app,"preview/offline.js"),"utf8");
const revision=createHash("sha256").update(template);
for(const path of assets)revision.update(path).update(await readFile(resolve(dist,path)));
await writeFile(resolve(dist,"sw.js"),template.replace("__PRECACHE__",JSON.stringify(assets))
  .replace("__VERSION__",revision.digest("hex").slice(0,20)));
