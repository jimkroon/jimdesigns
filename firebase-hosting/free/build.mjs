import {build} from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url));
const development=process.argv.includes('--development');
const out=path.resolve(root,development?'../../.local-review/firebase-free-preview':'../public');
await fs.mkdir(path.join(out,'notas'),{recursive:true});await fs.mkdir(path.join(out,'firebase'),{recursive:true});
const notas=path.join(out,'notas');
const chunks=path.join(notas,'chunks');
const dashboard=await build({
  entryPoints:{firebase:path.join(root,'src/admin.mjs')},outdir:notas,
  bundle:true,format:'esm',splitting:true,chunkNames:'chunks/[name]-[hash]',
  minify:!development,sourcemap:false,define:{__DEV__:String(development)},target:'es2022',jsx:'automatic',
  write:false
});
await fs.mkdir(chunks,{recursive:true});
for(const file of dashboard.outputFiles){
  // firebase.css includes the styles of all dynamic imports as well.
  if(path.dirname(file.path)===chunks&&file.path.endsWith('.css'))continue;
  await fs.writeFile(file.path,file.contents);
}
for(const name of await fs.readdir(chunks)){
  const file=path.join(chunks,name);
  if(/^(?:mount|pdf|chunk)-[A-Z0-9]{8}\.js$/.test(name)&&!dashboard.outputFiles.some(f=>f.path===file))await fs.unlink(file);
}
await build({entryPoints:[path.join(root,'src/contact.mjs')],outfile:path.join(out,'firebase/contact.js'),bundle:true,format:'esm',minify:!development,sourcemap:false,define:{__DEV__:String(development)},target:'es2022',jsx:'automatic'});
const scriptHash=createHash('sha256').update(await fs.readFile(path.join(out,'notas/firebase.js'))).digest('hex').slice(0,12);
await fs.writeFile(path.join(out,'notas/firebase.css'),(await fs.readFile(path.join(root,'src/admin.css'),'utf8'))+'\n'+await fs.readFile(path.join(out,'notas/firebase.css'),'utf8'));
const styleHash=createHash('sha256').update(await fs.readFile(path.join(out,'notas/firebase.css'))).digest('hex').slice(0,12);
await fs.writeFile(path.join(out,'notas/index.html'),(await fs.readFile(path.join(root,'src/admin.html'),'utf8')).replace('/notas/firebase.js','/notas/firebase.js?v='+scriptHash).replace('/notas/firebase.css','/notas/firebase.css?v='+styleHash));
// The local preview needs the same public routes, without copying live Firebase bundles.
if (development) {
  const base = path.resolve(root, '../public');
  for (const item of await fs.readdir(base)) {
    if (['notas', 'firebase', 'contact.js'].includes(item) || item.startsWith('.')) continue;
    await fs.cp(path.join(base, item), path.join(out, item), {recursive: true});
  }
  for (const asset of ['style.css', 'blue-hour.webp']) {
    await fs.copyFile(path.join(base, 'notas', asset), path.join(out, 'notas', asset));
  }
}

const fingerprint = source => createHash('sha256').update(source).digest('hex').slice(0, 12);
const bundle = path.join(out, 'firebase/contact.js');
const compiled = await fs.readFile(bundle, 'utf8');
// Normalize blank lines in esbuild's trailing license notices before fingerprinting.
const contact = compiled.replace(/\/\*! Bundled license information:[\s\S]*?\*\/\s*$/, block =>
  block.replace(/^[ \t]+$/gm, ''));
if (contact !== compiled) await fs.writeFile(bundle, contact);
const loaderSource = await fs.readFile(path.join(root, 'src/contact-loader.js'), 'utf8');
const loader = loaderSource.replace('/firebase/contact.js', '/firebase/contact.js?v=' + fingerprint(contact));
await fs.writeFile(path.join(out, 'contact.js'), loader);
const version = '/contact.js?v=firebase-' + fingerprint(loader);
const pages = (await fs.readdir(out)).filter(name => name.endsWith('.html'));
pages.push('website-concepten/index.html');
for (const name of pages) {
  const target = path.join(out, name);
  const html = await fs.readFile(target, 'utf8');
  const updated = html.replace(/\/contact\.js\?[^"']*/g, version).replaceAll('Google reCAPTCHA v3','Google reCAPTCHA');
  if (updated !== html) await fs.writeFile(target, updated);
}
console.log(JSON.stringify({development,output:out}));
