import {build} from 'esbuild'
import fs from 'node:fs'
const map=fs.readFileSync('ns-city.webp').toString('base64')
const {outputFiles:[js]}=await build({entryPoints:['main.ts'],bundle:true,minify:true,write:false,define:{CITY:JSON.stringify('data:image/webp;base64,'+map)}})
fs.writeFileSync('NIGHT_SHIFT_City.html',fs.readFileSync('index.template','utf8').replace('/*GAME*/',()=>js.text.replace(/<\/script/gi,'<\\/script')))
