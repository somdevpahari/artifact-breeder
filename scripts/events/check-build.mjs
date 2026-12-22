// Exercise the compiled offline header against a tiny DOM adapter.
// Separately check the genome export version; this is not full browser testing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {exportGenome} from '../../src/core/exports.ts';
import {panel} from '../forensics/common.mjs';
const manifest=JSON.parse(fs.readFileSync('package.json')),html=fs.readFileSync('dist/index.html','utf8');
const scripts=[...html.matchAll(/<script type="module"[^>]*>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length,1);assert.doesNotMatch(html,/<script[^>]+src=|<link[^>]+rel="stylesheet"[^>]*href=/i);
class Element{
 constructor(){this.children=[];this.relList={supports:()=>true};}
 setAttribute(){} addEventListener(){} append(node){this.children.push(node);}
}
const env={Node:Element,document:{createElement:()=>new Element(),getElementById:()=>new Element()},window:{},console,URL,Blob};
const entry=/window\.artifactBreeder=new (\w+)\(\w+\);\s*$/;
assert.match(scripts[0][1],entry);
vm.runInNewContext(scripts[0][1].replace(entry,'window.bar=Object.create($1.prototype).buildTopBar();'),env);
const badge=env.window.bar.children.find(x=>x.className==='brand').children.find(x=>x.className==='ver').children.join('');
assert.equal(badge,'v'+manifest.version+' · 2D evolutionary mechanics lab');
assert.equal(exportGenome(panel[0].genome,'check').appVersion,manifest.version);
console.log(badge,'package and export agree');
