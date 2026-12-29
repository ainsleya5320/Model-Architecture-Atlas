// The soldiers' rig and clips outside a browser, for the tools that make movements.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
registerHooks({ resolve: (s, c, next) => (/\?url$/.test(s) ? { url: 'data:text/javascript,export default ""', shortCircuit: true } : next(s, c)) });
globalThis.self ||= globalThis;
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { prepareRig } = await import('../src/soldier/body.js'), { prepareArchery } = await import('../src/soldier/archery.js'), { prepareSling } = await import('../src/soldier/sling.js');
export const parse = (file) => new Promise((ok, no) => { const b = readFileSync(file); new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '', ok, no); });
export async function loadRig(file = 'src/assets/soldier.glb') { const rig = prepareRig(await parse(file)); prepareArchery(rig); prepareSling(rig); return rig; }
