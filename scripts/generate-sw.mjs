import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { liveStates } from "../src/lib/states.mjs";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const live = liveStates();
const home = await readFile(join(dist, "index.html"), "utf8");
const linked = [...home.matchAll(/(?:href|src)="(\/[^"]+\.(?:css|js))"/g)].map((match) => match[1]);
const precache = [
  "/",
  "/offline/",
  "/progress/",
  "/fonts/barlow-condensed-800-latin.woff2",
  "/favicon.svg",
  "/manifest.webmanifest",
  "/scripts/mode-boot.js",
  "/scripts/mode.js",
  "/scripts/picker.js",
  "/scripts/search.js",
  "/scripts/jump.js",
  "/near-me.json",
  "/scripts/share-boot.js",
  "/scripts/share.js",
  "/scripts/register-sw.js",
  ...live.flatMap((state) => [`/${state.code}/`, `/search/${state.code}.json`]),
  ...linked,
];
const unique = [...new Set(precache)];
for (const path of unique) {
  if (path.endsWith("/")) continue;
  await readFile(join(dist, path.replace(/^\//, "")));
}
const versionHash = createHash("sha256");
for (const state of live) {
  versionHash.update(await readFile(join(root, "data", "states", state.code, "counties.json")));
  versionHash.update(await readFile(join(root, "data", "states", state.code, "rules.json")));
}
const version = versionHash.update(unique.join("\n")).digest("hex").slice(0, 12);
const prefixes = live.map((state) => `/${state.code}/`);

const source = `const VERSION=${JSON.stringify(version)};
const SHELL="usebikedb-shell-"+VERSION;
const PAGES="usebikedb-pages-"+VERSION;
const PRECACHE=${JSON.stringify(unique)};
const LIVE=${JSON.stringify(prefixes)};
self.addEventListener("install",function(event){
  event.waitUntil(caches.open(SHELL).then(function(cache){return cache.addAll(PRECACHE);}).then(function(){return self.skipWaiting();}));
});
self.addEventListener("activate",function(event){
  event.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(key){return key.indexOf(VERSION)===-1;}).map(function(key){return caches.delete(key);}));
  }).then(function(){return self.clients.claim();}));
});
function countyLike(path){return LIVE.some(function(prefix){return path.indexOf(prefix)===0;});}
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
