// Made by tools/build-portraits.mjs: which square of the picture sheets is whose.
import faces from '../assets/career_faces.webp?url';
import views from '../assets/career_views.webp?url';
const F = ["corvinus","crassipes","felix","naso","facundus","rufinus","claudia","drusus","ferox","dagomar","hermes","labeo","varenus","philon","bostar","sabinus","chelidon","mother","cornelia","vibia","aelia","boy","girl","old1","man1","woman1","man2","man3","man4","man5","man6","old2","woman2","woman3","hero0","hero0a","hero1","hero1a","hero2","hero2a","hero3","hero3a","hero4","hero4a","hero5","hero5a","hero6","hero6a","hero7","hero7a"], V = ["forum","court","dining","arena","study","senate","street","atrium","camp","square","temple","triumph","river","sea","r_garden","r_dining","r_gallery","r_library","r_guard","r_shrine","r_baths","r_statue"];
const at = (url, list, name, cols) => { const i = Math.max(0, list.indexOf(name)), rows = Math.ceil(list.length / cols); return `background-image:url(${url});background-size:${cols * 100}% ${rows * 100}%;background-position:${(i % cols) / (cols - 1) * 100}% ${rows > 1 ? Math.floor(i / cols) / (rows - 1) * 100 : 0}%`; };
/** Style for an element that is to show someone's face (192 by 240). */
export const faceStyle = (id) => at(faces, F, id, 9);
/** Style for an element that is to show a place (16 by 9). */
export const viewStyle = (id) => at(views, V, id, 5);
