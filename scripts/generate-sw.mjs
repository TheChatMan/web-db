import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const home = await readFile(join(dist, "index.html"), "utf8");
const linked = [...home.matchAll(/(?:href|src)="(\/[^"]+\.(?:css|js))"/g)].map((match) => match[1]);
const precache = [
  "/",
  "/offline/",
  "/wi/",
  "/progress/",
  "/fonts/barlow-condensed-800-latin.woff2",
  "/favicon.svg",
  "/manifest.webmanifest",
  "/search.json",
  "/scripts/mode-boot.js",
  "/scripts/mode.js",
  "/scripts/picker.js",
  "/scripts/search.js",
  "/scripts/share-boot.js",
  "/scripts/share.js",
  "/scripts/register-sw.js",
  ...linked,
];
const unique = [...new Set(precache)];
for (const path of unique) {
  if (path.endsWith("/")) continue;
  await readFile(join(dist, path.replace(/^\//, "")));
}
const version = createHash("sha256")
  .update(await readFile(join(root, "data", "counties.json")))
  .update(await readFile(join(root, "data", "rules.json")))
  .update(unique.join("\n"))
  .digest("hex")
  .slice(0, 12);

const source = `const VERSION=${JSON.stringify(version)};
const SHELL="usebikedb-shell-"+VERSION;
const PAGES="usebikedb-pages-"+VERSION;
const PRECACHE=${JSON.stringify(unique)};
self.addEventListener("install",function(event){
  event.waitUntil(caches.open(SHELL).then(function(cache){return cache.addAll(PRECACHE);}).then(function(){return self.skipWaiting();}));
});
self.addEventListener("activate",function(event){
  event.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(key){return key.indexOf(VERSION)===-1;}).map(function(key){return caches.delete(key);}));
  }).then(function(){return self.clients.claim();}));
});
function countyLike(path){return path.indexOf("/wi/")===0;}
self.addEventListener("fetch",function(event){
  var request=event.request;
  if(request.method!=="GET")return;
  var url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  if(request.mode==="navigate"){
    event.respondWith((async function(){
      var cache=await caches.open(PAGES);
      var cached=await caches.match(request);
      var fresh=fetch(request).then(function(response){
        if(response&&response.ok)cache.put(request,response.clone());
        return response;
      }).catch(function(){return null;});
      if(cached&&countyLike(url.pathname)){
        event.waitUntil(fresh);
        return cached;
      }
      var network=await fresh;
      if(network)return network;
      return cached||await caches.match("/offline/");
    })());
    return;
  }
  event.respondWith(caches.match(request).then(function(cached){
    var fetched=fetch(request).then(function(response){
      if(response&&response.ok){
        var copy=response.clone();
        caches.open(SHELL).then(function(cache){cache.put(request,copy);});
      }
      return response;
    }).catch(function(){return cached;});
    return cached||fetched;
  }));
});
`;
await writeFile(join(dist, "sw.js"), source);
console.log(`Service worker ${version}, ${unique.length} precached URLs.`);
