// The head scan's eyes are shut. The closed upper lid covers texture rows ~262-302, with the lash line
// at ~304, so an open eye is painted over the lid (it sits on the eyeball's bulge, so it reads in 3D).
// Shared by build-textures.mjs (the atlas head) and build-faces.mjs (the face variants).
const eye = (cx, iris) => `
    <ellipse cx="${cx}" cy="291" rx="21" ry="10.5" fill="#d8cfc6"/>
    <circle cx="${cx}" cy="290" r="9.5" fill="${iris}"/>
    <circle cx="${cx}" cy="290" r="4.2" fill="#0a0604"/>
    <path d="M${cx - 23} 293 Q${cx} 270 ${cx + 23} 293" stroke="#2a1b13" stroke-width="3.4" fill="none"/>
    <path d="M${cx - 22} 296 Q${cx} 307 ${cx + 22} 296" stroke="#5b3d32" stroke-width="1.8" fill="none"/>`;
export const EYES = [446, 586]; // where the eyeballs sit in the 1024² head texture
export const eyesSvg = (iris = '#4b3725') => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs><filter id="b"><feGaussianBlur stdDeviation="0.8"/></filter></defs><g filter="url(#b)">${eye(EYES[0], iris)}${eye(EYES[1], iris)}</g></svg>`);
