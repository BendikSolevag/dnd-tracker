// Renders an STL the way the wiki viewer does. Run from a folder that has playwright-core installed; needs Chrome.
// node preview.mjs <repo> <file.stl> <out.png> [body|head|close]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const [,, repo, file, out, mode='body'] = process.argv, dir = repo+'/node_modules/three/'
const views = mode==='head' ? [[.0,-1,.05],[.5,-1,.1],[1,-.25,.1]] : mode==='close' ? [[.15,-1,.1]] : [[.0,-1,.08],[.45,-1,.25],[-.75,-.8,.15],[.3,1,.25]]
const W = 1800, H = mode==='close'?1300:900
const html = `<body style="margin:0"><script type="importmap">{"imports":{"three":"/build/three.module.js","three/addons/":"/examples/jsm/"}}</script><script type="module">
import * as T from 'three';import {STLLoader} from 'three/addons/loaders/STLLoader.js'
const g=new STLLoader().parse(await (await fetch('/m.stl')).arrayBuffer());g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();const c0=g.boundingBox.getCenter(new T.Vector3()),R=g.boundingSphere.radius
const V=${JSON.stringify(views)},n=V.length,w=${W}/n,h=${H};const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(${W},h);r.setClearColor('#efe7d8');r.autoClear=false;document.body.append(r.domElement);r.clear()
V.forEach((d,i)=>{const s=new T.Scene();s.add(new T.Mesh(g,new T.MeshStandardMaterial({color:'#b8aa95',roughness:.75})),new T.AmbientLight('#fff',.7));const c=new T.PerspectiveCamera(35,w/h,R/50,R*50);c.up.set(0,0,1);c.position.copy(new T.Vector3(...d).normalize().multiplyScalar(R*(${mode==='head'?2.6:mode==='close'?3.3:5.2}))).add(c0);c.lookAt(c0);const l=new T.DirectionalLight('#fff',2.6),f=new T.DirectionalLight('#fff',.7);l.position.set(-1,1.5,1);f.position.set(1.5,-.5,1);l.target.position.set(0,0,-1);f.target.position.set(0,0,-1);c.add(l,l.target,f,f.target);s.add(c);r.setViewport(i*w,0,w,h);r.render(s,c)});document.title='ok'</script>`
const b = await chromium.launch({ channel:'chrome', args:['--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport:{width:W,height:H} })
await p.route('**/*', r => { const u=new URL(r.request().url()).pathname; u==='/'?r.fulfill({contentType:'text/html',body:html}):u==='/m.stl'?r.fulfill({body:fs.readFileSync(file)}):fs.existsSync(dir+u)?r.fulfill({contentType:'text/javascript',body:fs.readFileSync(dir+u)}):r.fulfill({status:404}) })
await p.goto('http://localhost/'); await p.waitForFunction(()=>document.title==='ok',null,{timeout:40000}); await p.screenshot({path:out}); await b.close()
