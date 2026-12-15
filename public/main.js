const scene = new THREE.Scene();

// Camera with optimized near/far planes to prevent depth buffer dithering and z-fighting
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.4, 250);
camera.position.set(0, 1.7, 5);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
renderer.physicallyCorrectLights = false;
document.body.insertBefore(renderer.domElement, document.body.firstChild);

// --- Global Constants & Labels ---
const SHAPE_LABELS = {
    flower: 'FLOR',
    leaf: 'HOJA',
    sphere: 'ESFERA',
    heart: 'CORAZÓN',
    star: 'ESTRELLA',
    stick: 'BARRA',
    spray: 'SPRAY'
};

const COLOR_OPTIONS = [
    { value: '#ffffff', name: 'BLANCO' },
    { value: '#ff3366', name: 'ROSA' },
    { value: '#cc0033', name: 'CARMESÍ' },
    { value: '#88aa55', name: 'OLIVA' },
    { value: '#111111', name: 'NEGRO' },
    { value: 'gradient', name: 'DEGRADADO' }
];

const MAX_REACH = 22;
const MUSEUM_HALF_SIZE = 50;

const MUSEUM_ZONES = [
    { id: 'jardin', code: '09', name: 'JARDÍN EXTERIOR', short: 'JARDÍN', cx: 0, cz: -70, test: (x, z) => z < -50 },
    { id: 'atrio', code: '00', name: 'ATRIO CENTRAL', short: 'ATRIO', cx: 0, cz: 0, test: (x, z) => Math.abs(x) < 15 && Math.abs(z) < 15 },
    { id: 'estanque', code: '01', name: 'SALA DEL ESTANQUE', short: 'ESTANQUE', cx: 22.5, cz: 22.5, test: (x, z) => x >= 15 && z >= 15 },
    { id: 'organica', code: '02', name: 'SALA NOROESTE', short: 'NOROESTE', cx: -22.5, cz: -22.5, test: (x, z) => x <= -15 && z <= -15 },
    { id: 'animalia', code: '03', name: 'GALERÍA SUR', short: 'SUR', cx: 0, cz: 22.5, test: (x, z) => Math.abs(x) < 15 && z >= 15 },
    { id: 'norte', code: '04', name: 'GALERÍA NORTE', short: 'NORTE', cx: 0, cz: -22.5, test: (x, z) => Math.abs(x) < 15 && z <= -15 },
    { id: 'oeste', code: '05', name: 'ALA OESTE', short: 'OESTE', cx: -22.5, cz: 0, test: (x, z) => x <= -15 && Math.abs(z) < 15 },
    { id: 'este', code: '06', name: 'ALA ESTE', short: 'ESTE', cx: 22.5, cz: 0, test: (x, z) => x >= 15 && Math.abs(z) < 15 },
    { id: 'suroeste', code: '07', name: 'MIRADOR SUROESTE', short: 'SUROESTE', cx: -22.5, cz: 22.5, test: (x, z) => x <= -15 && z >= 15 },
    { id: 'noreste', code: '08', name: 'MIRADOR NORESTE', short: 'NORESTE', cx: 22.5, cz: -22.5, test: (x, z) => x >= 15 && z <= -15 }
];

const PEDESTAL_DATA = [
    { x: 22.5, z: 22.5, code: '01', room: 'SALA DEL ESTANQUE', title: 'ONDA PERPETUA', desc: 'Repetición rítmica de esferas en onda sinusoidal suspendida sobre el estanque.' },
    { x: -22.5, z: -22.5, code: '02', room: 'SALA NOROESTE', title: 'NÚCLEO EN ÓRBITA', desc: 'Nudo escultórico verde oliva suspendido con centro despejado y satélites en órbita.' },
    { x: -22.5, z: 7.5, code: '03', room: 'ALA OESTE', title: 'ESFERA MONUMENTAL', desc: 'Gran esfera escultórica en degradado continuo levitando sobre el pedestal.' },
    { x: 22.5, z: -7.5, code: '04', room: 'ALA ESTE', title: 'FAUNA ESCULTÓRICA', desc: 'Escultura zoomorfa contemporánea en degradado, rosa, carmesí y acentos oliva.' },
    { x: 0, z: 39.5, code: '05', room: 'PASILLO SUR', title: 'CABEZA MONUMENTAL', desc: 'Escultura gigante de cabeza 3D en degradado satinado en el eje del corredor sur.' },
    { x: -39.5, z: -15, code: '06', room: 'PASILLO OESTE', title: 'COLUMNA INFINITA', desc: 'Tótem vertical de siete niveles suspendidos con separación limpia en el corredor oeste.' },
    { x: 39.5, z: 10, code: '07', room: 'PASILLO ESTE', title: 'CASCADA DE PÉTALOS', desc: 'Composición minimalista de nueve corazones con un corazón protagonista monumental y satélites en escala contrastada.' },
    { x: -18, z: -39.5, code: '08', room: 'PASILLO NORTE', title: 'ECLIPSE', desc: 'Halo graduado de 14 perlas junto al pasillo hacia el jardín exterior.' }
];

// --- Seeded PRNG for Deterministic Shared Museum Labyrinth ---
function mulberry32(seed) {
    let a = seed >>> 0;
    return function() {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// --- Toast Helper ---
const toastContainer = document.getElementById('toast-container');
function showToast(message) {
    if (!toastContainer) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 2300);
}

// --- Procedural Micro-Texture Generators ---
function createProceduralNoiseTexture(width = 512, height = 512, contrast = 30) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(width, height);
    for (let i = 0; i < imgData.data.length; i += 4) {
        const val = Math.floor(128 + (Math.random() - 0.5) * contrast);
        imgData.data[i] = val;
        imgData.data[i + 1] = val;
        imgData.data[i + 2] = val;
        imgData.data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    return tex;
}

const floorNoiseTex = createProceduralNoiseTexture(512, 512, 25);
floorNoiseTex.repeat.set(16, 16);

// --- Sky & Mirrored Seamless HDRI Atmospheres (Día / Atardecer / Noche) ---
function createSkyTexture(mode = 'day') {
    const halfW = 1024;
    const h = 1024;
    const fullW = halfW * 2;

    // 1. Build left half with seamless mirror-padded blur so x=0 and x=1024 have zero seam
    const halfCanvas = document.createElement('canvas');
    halfCanvas.width = halfW;
    halfCanvas.height = h;
    const hctx = halfCanvas.getContext('2d');

    const gradient = hctx.createLinearGradient(0, 0, 0, h);
    if (mode === 'sunset') {
        gradient.addColorStop(0, '#1e1b4b');
        gradient.addColorStop(0.38, '#7c2d64');
        gradient.addColorStop(0.68, '#f472b6');
        gradient.addColorStop(0.86, '#fb923c');
        gradient.addColorStop(1, '#fde68a');
    } else if (mode === 'night') {
        gradient.addColorStop(0, '#050816');
        gradient.addColorStop(0.45, '#0f172a');
        gradient.addColorStop(0.78, '#1e1b4b');
        gradient.addColorStop(1, '#3b0764');
    } else {
        gradient.addColorStop(0, '#1e3a8a');
        gradient.addColorStop(0.45, '#3b82f6');
        gradient.addColorStop(0.7, '#bae6fd');
        gradient.addColorStop(1, '#ec4899');
    }
    hctx.fillStyle = gradient;
    hctx.fillRect(0, 0, halfW, h);

    const skyRng = mulberry32(mode === 'sunset' ? 202 : (mode === 'night' ? 303 : 101));

    // Mirror-padded soft clouds / nocturnal nebula layer (continuous across both edges)
    const pad = 160;
    const cloudCanvas = document.createElement('canvas');
    cloudCanvas.width = halfW + pad * 2;
    cloudCanvas.height = h;
    const cctx = cloudCanvas.getContext('2d');
    cctx.filter = 'blur(32px)';

    if (mode === 'night') {
        cctx.fillStyle = 'rgba(139, 92, 246, 0.14)';
        for (let i = 0; i < 12; i++) {
            const cx = skyRng() * halfW;
            const cy = 140 + skyRng() * 340;
            const rx = 100 + skyRng() * 140;
            const ry = 35 + skyRng() * 55;
            [cx, -cx, halfW * 2 - cx].forEach(px => {
                cctx.beginPath();
                cctx.ellipse(pad + px, cy, rx, ry, 0, 0, Math.PI * 2);
                cctx.fill();
            });
        }
        cctx.filter = 'none';
        hctx.drawImage(cloudCanvas, pad, 0, halfW, h, 0, 0, halfW, h);

        // Crisp starfield (kept cleanly inside half-width so mirrored stars never double on seam)
        for (let i = 0; i < 260; i++) {
            const sx = 10 + skyRng() * (halfW - 20);
            const sy = 10 + skyRng() * 540;
            const sr = 0.7 + skyRng() * 1.8;
            hctx.fillStyle = `rgba(255, 255, 255, ${0.35 + skyRng() * 0.65})`;
            hctx.beginPath();
            hctx.arc(sx, sy, sr, 0, Math.PI * 2);
            hctx.fill();
        }
    } else {
        cctx.fillStyle = mode === 'sunset' ? 'rgba(255, 214, 170, 0.32)' : 'rgba(255, 255, 255, 0.34)';
        for (let i = 0; i < 20; i++) {
            const cx = skyRng() * halfW;
            const cy = 150 + skyRng() * 350;
            const rx = 110 + skyRng() * 165;
            const ry = 38 + skyRng() * 58;
            // Draw original + mirrored ghosts across x=0 and x=halfW so blur is 100% seamless
            [cx, -cx, halfW * 2 - cx].forEach(px => {
                cctx.beginPath();
                cctx.ellipse(pad + px, cy, rx, ry, 0, 0, Math.PI * 2);
                cctx.fill();
            });
        }
        cctx.filter = 'none';
        hctx.drawImage(cloudCanvas, pad, 0, halfW, h, 0, 0, halfW, h);
    }

    // 2. Compose full 2048x1024 HDRI by mirroring left half onto right half (zero cut at 0/360° and 180°)
    const canvas = document.createElement('canvas');
    canvas.width = fullW;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(halfCanvas, 0, 0);
    ctx.save();
    ctx.translate(fullW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(halfCanvas, 0, 0);
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
}

const skyTextures = {
    day: createSkyTexture('day'),
    sunset: createSkyTexture('sunset'),
    night: createSkyTexture('night')
};

function applyEnvironmentAndSky() {
    scene.background = skyTextures[currentAtmosphere];
    scene.environment = null;
}

let currentAtmosphere = 'day';
const ATMOSPHERE_ORDER = ['day', 'sunset', 'night'];
const ATMOSPHERE_CONFIG = {
    day: {
        label: 'DÍA',
        fogColor: 0xebdce5, fogDensity: 0.007,
        ambientColor: 0xffe3ec, ambientInt: 0.45,
        hemiSky: 0x7dd3fc, hemiGround: 0x831843, hemiInt: 0.45,
        dirColor: 0xfff7ed, dirInt: 0.75, dirPos: [40, 50, -30],
        exposure: 0.85, nightLightsInt: 0.0
    },
    sunset: {
        label: 'ATARDECER',
        fogColor: 0xf4c7c3, fogDensity: 0.0085,
        ambientColor: 0xffcbb8, ambientInt: 0.42,
        hemiSky: 0xfb923c, hemiGround: 0x6b1d45, hemiInt: 0.5,
        dirColor: 0xffb36b, dirInt: 1.05, dirPos: [62, 18, -42],
        exposure: 0.9, nightLightsInt: 0.35
    },
    night: {
        label: 'NOCHE',
        fogColor: 0x101326, fogDensity: 0.011,
        ambientColor: 0x8da2fb, ambientInt: 0.22,
        hemiSky: 0x3b82f6, hemiGround: 0x3b0764, hemiInt: 0.28,
        dirColor: 0xc7d2fe, dirInt: 0.38, dirPos: [-35, 48, 35],
        exposure: 0.30, nightLightsInt: 1.45
    }
};

scene.background = skyTextures.day;
scene.fog = new THREE.FogExp2(0xebdce5, 0.007);

// --- Lighting ---
const ambientLight = new THREE.AmbientLight(0xffe3ec, 0.45);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x831843, 0.45);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfff7ed, 0.75);
dirLight.position.set(40, 50, -30);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.near = 10;
dirLight.shadow.camera.far = 120;
dirLight.shadow.camera.left = -60;
dirLight.shadow.camera.right = 60;
dirLight.shadow.camera.top = 60;
dirLight.shadow.camera.bottom = -60;
dirLight.shadow.bias = -0.0001;
dirLight.shadow.radius = 12.0;
scene.add(dirLight);

// Gallery accent lights (illuminating room & corridor sculptures at Sunset & Night)
const galleryAccentLights = [];
[
    [0, 8, 0, 0xfff1f5, 28],
    [22.5, 7, 22.5, 0xbae6fd, 24],
    [-22.5, 7, -22.5, 0xffe4e6, 24],
    [-22.5, 7, 7.5, 0xe0e7ff, 22],
    [22.5, 7, -7.5, 0xffe4e6, 22],
    [0, 7, 39.5, 0xfef3c7, 26],
    [-39.5, 7, -15, 0xe0e7ff, 26],
    [39.5, 7, 10, 0xfce7f3, 26],
    [-18, 7, -39.5, 0xffe4e6, 26]
].forEach(([lx, ly, lz, lcol, ldist]) => {
    const pt = new THREE.PointLight(lcol, 0, ldist, 1.5);
    pt.position.set(lx, ly, lz);
    scene.add(pt);
    galleryAccentLights.push(pt);
});

// --- Global State ---
let isEditMode = false;
let isDragging = false;
let isMapOpen = false;
let isFrameModalOpen = false;
let isObjModalOpen = false;
let isPostFxOpen = false;
let isStartScreenOpen = true;
let isFlyMode = false;
let isSitting = false;
let sittingBench = null;
window.isChatting = false;

let currentShapeType = 'flower';
let currentColor = '#ff3366';
let previewYawOffset = 0;
let hoveredObject = null;
let hoveredFrame = null;
let hoveredBench = null;
let activeUploadFrame = null;
let activeCustomModelId = null;
let editingObject = null;
let editStartSnapshot = null;

const customModels = {}; // id -> { id, name, text, triangles, geometry }
const museumBenches = [];

const placedObjects = [];
const collidableBoxes = [];
const placeableSurfaces = [];
const galleryFrames = [];
const galleryFramesById = {};
const museumWalls = [];
const undoStack = [];

// --- Post-Processing (Scalable Ambient Occlusion SAOPass + Bloom + FXAA + Live Controls) ---
let composer = null;
let renderScenePass = null;
let saoPass = null;
let bloomPass = null;
let fxaaPass = null;

const LOCKED_SAO_INTENSITY = 0.0;

const POSTFX_DEFAULTS = {
    saoEnabled: false,
    saoOutput: 'default', // 'default' | 'beauty' | 'sao' | 'depth' | 'normal'
    saoBias: 0.5,
    saoIntensity: LOCKED_SAO_INTENSITY,
    saoScale: 6.0,
    saoKernelRadius: 48,
    saoMinResolution: 0.0,
    saoBlur: true,
    saoBlurRadius: 8,
    saoBlurStdDev: 4.0,
    saoBlurDepthCutoff: 0.01,
    bloomEnabled: true,
    bloomStrength: 0.28,
    bloomThreshold: 0.92,
    fxaaEnabled: true,
    ultraHdrBgEnabled: false,
    hdriEnvEnabled: false
};

const postFxState = { ...POSTFX_DEFAULTS };

function initPostProcessing() {
    try {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(dpr);

        renderScenePass = new THREE.RenderPass(scene, camera);
        composer = new THREE.EffectComposer(renderer);
        composer.setPixelRatio(dpr);
        composer.addPass(renderScenePass);

        if (typeof THREE.SAOPass !== 'undefined') {
            try {
                const rtW = Math.max(1, Math.floor(window.innerWidth * dpr));
                const rtH = Math.max(1, Math.floor(window.innerHeight * dpr));
                // Matches Three.js webgl_postprocessing_sao.html (depthTexture=false, useNormals=true)
                saoPass = new THREE.SAOPass(scene, camera, false, true, new THREE.Vector2(rtW, rtH));
                saoPass.enabled = false; // Ambient Occlusion permanently locked at 0.00
                saoPass.params.output = THREE.SAOPass.OUTPUT.Default;
                saoPass.params.saoBias = postFxState.saoBias;
                saoPass.params.saoIntensity = LOCKED_SAO_INTENSITY;
                saoPass.params.saoScale = postFxState.saoScale;
                saoPass.params.saoKernelRadius = postFxState.saoKernelRadius;
                saoPass.params.saoMinResolution = postFxState.saoMinResolution;
                saoPass.params.saoBlur = postFxState.saoBlur;
                saoPass.params.saoBlurRadius = postFxState.saoBlurRadius;
                saoPass.params.saoBlurStdDev = postFxState.saoBlurStdDev;
                saoPass.params.saoBlurDepthCutoff = postFxState.saoBlurDepthCutoff;

                // Keep SAO depth & normal override passes clean by excluding sky HDRI, fog,
                // floating white particles (THREE.Points), wireframes, and translucent overlays
                const origRenderOverride = saoPass.renderOverride.bind(saoPass);
                saoPass.renderOverride = function(rendererRef, overrideMaterial, renderTarget, clearColor, clearAlpha) {
                    const prevBg = scene.background;
                    const prevFog = scene.fog;
                    const hidden = [];
                    scene.background = null;
                    scene.fog = null;

                    scene.traverse((obj) => {
                        if (!obj.visible) return;
                        if (obj.isPoints || obj.isLine || obj.isLineSegments || obj.isSprite) {
                            obj.visible = false;
                            hidden.push(obj);
                        } else if (
                            (typeof previewMesh !== 'undefined' && obj === previewMesh) ||
                            (typeof selectionBoxHelper !== 'undefined' && obj === selectionBoxHelper)
                        ) {
                            obj.visible = false;
                            hidden.push(obj);
                        } else if (obj.isMesh && obj.material && obj.material.transparent && obj.material.opacity < 0.85) {
                            obj.visible = false;
                            hidden.push(obj);
                        }
                    });

                    try {
                        origRenderOverride(rendererRef, overrideMaterial, renderTarget, clearColor, clearAlpha);
                    } finally {
                        scene.background = prevBg;
                        scene.fog = prevFog;
                        for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
                    }
                };

                composer.addPass(saoPass);
            } catch (e) {
                console.warn("SAO Pass failed:", e);
                saoPass = null;
            }
        }

        if (typeof THREE.UnrealBloomPass !== 'undefined') {
            try {
                bloomPass = new THREE.UnrealBloomPass(
                    new THREE.Vector2(window.innerWidth, window.innerHeight),
                    postFxState.bloomStrength,
                    0.75,
                    postFxState.bloomThreshold
                );
                composer.addPass(bloomPass);
            } catch (e) {
                console.warn("Bloom Pass failed:", e);
                bloomPass = null;
            }
        }

        if (typeof THREE.FXAAShader !== 'undefined') {
            try {
                fxaaPass = new THREE.ShaderPass(THREE.FXAAShader);
                fxaaPass.material.uniforms['resolution'].value.set(
                    1 / (window.innerWidth * dpr),
                    1 / (window.innerHeight * dpr)
                );
                composer.addPass(fxaaPass);
            } catch (e) {
                console.warn("FXAA Pass failed:", e);
                fxaaPass = null;
            }
        }

        // Synchronize all pass render targets to current DPR & viewport size
        composer.setSize(window.innerWidth, window.innerHeight);
    } catch (err) {
        console.error("Post-processing fallback:", err);
        composer = null;
    }
}
initPostProcessing();

// --- Floor Texture & Architectural Materials ---
function createProceduralFloorTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, 0, 512, 512);

    const imgData = ctx.getImageData(0, 0, 512, 512);
    for (let i = 0; i < imgData.data.length; i += 4) {
        const noise = (Math.random() - 0.5) * 8;
        imgData.data[i] = Math.min(255, Math.max(0, imgData.data[i] + noise));
        imgData.data[i + 1] = Math.min(255, Math.max(0, imgData.data[i + 1] + noise));
        imgData.data[i + 2] = Math.min(255, Math.max(0, imgData.data[i + 2] + noise));
    }
    ctx.putImageData(imgData, 0, 0);

    ctx.strokeStyle = 'rgba(0,0,0,0.05)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 2); ctx.lineTo(512, 2);
    ctx.moveTo(2, 0); ctx.lineTo(2, 512);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(50, 50);
    return tex;
}

const floorMapTex = createProceduralFloorTexture();

const wallMat = new THREE.MeshStandardMaterial({
    color: 0xfafafa,
    roughness: 0.9,
    metalness: 0.0
});

const floorMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: floorMapTex,
    roughness: 0.22,
    metalness: 0.08,
    bumpMap: floorNoiseTex,
    bumpScale: 0.002,
    clearcoat: 0.4,
    clearcoatRoughness: 0.25
});

function createSurface(x, y, z, w, h, d, mat, isFloor = false, recordWall = false) {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = !isFloor;
    scene.add(mesh);

    if (!isFloor && h > 0.5) {
        collidableBoxes.push(new THREE.Box3().setFromObject(mesh));
    }
    if (recordWall) {
        museumWalls.push({ x, z, w, d });
    }
    placeableSurfaces.push(mesh);
    return mesh;
}

// Floor & Perimeter Walls (North wall split with a monumental 10m x 9.5m portal to the Exterior Garden)
createSurface(0, -0.5, 0, 100, 1, 100, floorMat, true, false);
createSurface(-27.5, 10, -50, 45, 20, 2, wallMat, false, true);
createSurface(27.5, 10, -50, 45, 20, 2, wallMat, false, true);
// Upper lintel above the grand door (y = 9.5 .. 20) - no horizontal collision needed at player height
const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(10, 10.5, 2), wallMat);
doorLintel.position.set(0, 14.75, -50);
doorLintel.castShadow = true;
doorLintel.receiveShadow = true;
scene.add(doorLintel);
placeableSurfaces.push(doorLintel);

createSurface(0, 10, 50, 100, 20, 2, wallMat, false, true);
createSurface(-50, 10, 0, 2, 20, 100, wallMat, false, true);
createSurface(50, 10, 0, 2, 20, 100, wallMat, false, true);

// --- Grand Architectural Double Door (Leads to Exterior Garden at z = -50) ---
let doorOpenAmount = 0; // 0 = closed, 1 = fully open
let doorWasOpen = false;
const doorPortalMat = new THREE.MeshStandardMaterial({ color: 0x6c707a, roughness: 0.52, metalness: 0.2 });
const doorLeafMat = new THREE.MeshStandardMaterial({ color: 0x8e929c, roughness: 0.5, metalness: 0.16 });
const doorTrimMat = new THREE.MeshStandardMaterial({ color: 0xd8dbe2, roughness: 0.42, metalness: 0.15 });
const doorHandleMat = new THREE.MeshStandardMaterial({ color: 0x4b4e57, roughness: 0.35, metalness: 0.45 });

// Portal jambs & header framing the 10m x 9.5m opening
[
    [-5.15, 4.75, -50, 0.35, 9.6, 2.35],
    [5.15, 4.75, -50, 0.35, 9.6, 2.35],
    [0, 9.65, -50, 10.7, 0.4, 2.35]
].forEach(([px, py, pz, pw, ph, pd]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), doorPortalMat);
    m.position.set(px, py, pz);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
});

// Minimalist architectural frieze above grand door: NO letters, ONLY the 5 sculptural composing symbols
function createPortalSignTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 160;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#5e626c';
    ctx.fillRect(0, 0, 1024, 160);
    ctx.fillStyle = '#e62e5c';
    ctx.fillRect(0, 150, 1024, 10);

    const cy = 76;
    const xs = [172, 342, 512, 682, 852];

    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Subtle dot dividers between the 5 symbols
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    for (let i = 0; i < xs.length - 1; i++) {
        ctx.beginPath();
        ctx.arc((xs[i] + xs[i + 1]) * 0.5, cy, 3.5, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = '#ffffff';

    // 1. FLOR (5 radial petals + center dot)
    {
        const x = xs[0];
        const petalDist = 19;
        for (let k = 0; k < 5; k++) {
            const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
            ctx.beginPath();
            ctx.arc(x + Math.cos(a) * petalDist, cy + Math.sin(a) * petalDist, 12.5, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x, cy, 7.5, 0, Math.PI * 2);
        ctx.fill();
    }

    // 2. HOJA (minimalist sculpted leaf + central vein)
    {
        const x = xs[1];
        ctx.beginPath();
        ctx.moveTo(x - 26, cy + 26);
        ctx.bezierCurveTo(x - 28, cy - 8, x - 4, cy - 28, x + 28, cy - 28);
        ctx.bezierCurveTo(x + 28, cy + 4, x + 8, cy + 28, x - 26, cy + 26);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - 26, cy + 26);
        ctx.lineTo(x + 14, cy - 14);
        ctx.stroke();
    }

    // 3. ESFERA (pure circle + equatorial ring)
    {
        const x = xs[2];
        ctx.beginPath();
        ctx.arc(x, cy, 29, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(x, cy, 29, 11, -0.18, 0, Math.PI * 2);
        ctx.stroke();
    }

    // 4. CORAZÓN (clean contemporary heart)
    {
        const x = xs[3];
        ctx.beginPath();
        ctx.moveTo(x, cy + 28);
        ctx.bezierCurveTo(x - 36, cy + 6, x - 36, cy - 26, x - 16, cy - 26);
        ctx.bezierCurveTo(x - 5, cy - 26, x, cy - 16, x, cy - 11);
        ctx.bezierCurveTo(x, cy - 16, x + 5, cy - 26, x + 16, cy - 26);
        ctx.bezierCurveTo(x + 36, cy - 26, x + 36, cy + 6, x, cy + 28);
        ctx.closePath();
        ctx.stroke();
    }

    // 5. ESTRELLA (crisp 5-pointed star)
    {
        const x = xs[4];
        const outerR = 31;
        const innerR = 13.5;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
            const a = -Math.PI / 2 + (k * Math.PI) / 5;
            const r = k % 2 === 0 ? outerR : innerR;
            const px = x + Math.cos(a) * r;
            const py = cy + Math.sin(a) * r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}
const portalSignTex = createPortalSignTexture();
const portalSignMat = new THREE.MeshBasicMaterial({ map: portalSignTex, toneMapped: false });
const portalSign = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.1), portalSignMat);
portalSign.position.set(0, 10.75, -48.95);
scene.add(portalSign);

const portalSignOut = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.1), portalSignMat);
portalSignOut.position.set(0, 10.75, -51.05);
portalSignOut.rotation.y = Math.PI;
scene.add(portalSignOut);

// Hinged Double Doors (swinging smoothly outward into the garden)
const doorPivotL = new THREE.Group();
doorPivotL.position.set(-4.95, 0, -50);
scene.add(doorPivotL);

const doorPivotR = new THREE.Group();
doorPivotR.position.set(4.95, 0, -50);
scene.add(doorPivotR);

function buildDoorLeaf(pivot, side) {
    // side = +1 for left pivot (extends toward +X), -1 for right pivot (extends toward -X)
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(4.92, 9.45, 0.34), doorLeafMat);
    leaf.position.set(side * 2.46, 4.725, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    pivot.add(leaf);

    // Architectural white relief rectangle on both sides of the door
    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.8, 7.6, 0.38), doorTrimMat);
    trim.position.set(side * 2.46, 4.75, 0);
    pivot.add(trim);

    const innerPanel = new THREE.Mesh(new THREE.BoxGeometry(3.45, 7.25, 0.4), doorLeafMat);
    innerPanel.position.set(side * 2.46, 4.75, 0);
    pivot.add(innerPanel);

    // Tall coral-accent vertical pull handles (both museum and garden sides)
    const handleIn = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), doorHandleMat);
    handleIn.position.set(side * 4.42, 3.2, 0.28);
    pivot.add(handleIn);

    const handleOut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), doorHandleMat);
    handleOut.position.set(side * 4.42, 3.2, -0.28);
    pivot.add(handleOut);
}
buildDoorLeaf(doorPivotL, 1);
buildDoorLeaf(doorPivotR, -1);

// --- Exterior Sculpture Garden (z = -51 to -115, x = -46 to +46) ---
function createGardenGrassTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#739562';
    ctx.fillRect(0, 0, 512, 512);
    const rng = mulberry32(909);
    for (let i = 0; i < 3500; i++) {
        const gx = rng() * 512;
        const gy = rng() * 512;
        const r = 1 + rng() * 3.5;
        ctx.fillStyle = rng() > 0.5 ? 'rgba(138, 175, 112, 0.35)' : 'rgba(84, 116, 68, 0.3)';
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 16);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}

const gardenGrassMat = new THREE.MeshStandardMaterial({
    map: createGardenGrassTexture(),
    roughness: 0.94,
    metalness: 0.0
});
const gardenGround = new THREE.Mesh(new THREE.BoxGeometry(96, 1, 66), gardenGrassMat);
gardenGround.position.set(0, -0.5, -83);
gardenGround.receiveShadow = true;
scene.add(gardenGround);
placeableSurfaces.push(gardenGround);

// Architectural white stone entry terrace & stepped promenade into the garden
const stonePathMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.72 });
const gardenTerrace = new THREE.Mesh(new THREE.BoxGeometry(14, 0.14, 8), stonePathMat);
gardenTerrace.position.set(0, 0.07, -55);
gardenTerrace.receiveShadow = true;
scene.add(gardenTerrace);
placeableSurfaces.push(gardenTerrace);

// Stepping stone pavers leading from terrace toward the garden pond and beyond
for (let z = -61.2; z >= -74.5; z -= 2.6) {
    const paver = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 1.8), stonePathMat);
    paver.position.set(0, 0.06, z);
    paver.receiveShadow = true;
    scene.add(paver);
    placeableSurfaces.push(paver);
}
for (let z = -93.5; z >= -104; z -= 2.6) {
    const paver = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 1.8), stonePathMat);
    paver.position.set(0, 0.06, z);
    paver.receiveShadow = true;
    scene.add(paver);
    placeableSurfaces.push(paver);
}

// --- GPGPU Interactive Water System (based on Three.js webgl_gpgpu_water.html) ---
const gpgpuWaterPonds = [];
const gpgpuWaterMeshes = [];

function createWaterRippleTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 42; i++) {
        const x = (i * 53) % 256;
        const y = (i * 97) % 256;
        const r = 18 + (i % 5) * 10;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
        g.addColorStop(0.6, 'rgba(56, 189, 248, 0.1)');
        g.addColorStop(1, 'rgba(14, 165, 233, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return tex;
}
const poolWaterTex = createWaterRippleTexture();

function createGpgpuWaterPond({ width, depth, x, y, z, color = 0x2299dd, specular = 0xe0f2fe, resolution = 128, staticObstacle = null }) {
    if (typeof THREE.GPUComputationRenderer === 'undefined') {
        const fallbackMat = new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8, map: poolWaterTex, roughness: 0.08, metalness: 0.25, clearcoat: 1.0, transparent: true, opacity: 0.86
        });
        const fallbackMesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, depth), fallbackMat);
        fallbackMesh.position.set(x, y - 0.06, z);
        fallbackMesh.receiveShadow = true;
        scene.add(fallbackMesh);
        return null;
    }

    // Shared obstacle array (up to 4 solid AABBs in local pond coords: vec4(cx, cy, halfW, halfD))
    // Slot 0 = static architecture (pedestal / stone bridge), slots 1..3 = dynamic placed objects touching the water
    const obstacleVecs = [
        new THREE.Vector4(9999, 9999, 0, 0),
        new THREE.Vector4(9999, 9999, 0, 0),
        new THREE.Vector4(9999, 9999, 0, 0),
        new THREE.Vector4(9999, 9999, 0, 0)
    ];
    let initialObsCount = 0;
    if (staticObstacle) {
        obstacleVecs[0].set(staticObstacle.cx || 0, staticObstacle.cy || 0, staticObstacle.hx || 0, staticObstacle.hy || 0);
        initialObsCount = 1;
    }

    let gpuCompute = null;
    let heightmapVariable = null;
    try {
        const tryInitGpgpu = (useHalfFloat) => {
            const comp = new THREE.GPUComputationRenderer(resolution, resolution, renderer);
            if (useHalfFloat) comp.setDataType(THREE.HalfFloatType);

            const dtHeightmap = comp.createTexture();
            dtHeightmap.image.data.fill(0);

            const heightmapFragmentShader = `
                #include <common>
                uniform vec2 mousePos;
                uniform float mouseSize;
                uniform float viscosityConstant;
                uniform float heightCompensation;
                uniform vec2 pondBounds;
                uniform vec4 obstacles[4];
                uniform int numObstacles;

                bool isBlockedUV(vec2 pUV, vec2 cellSize) {
                    if (pUV.x <= cellSize.x * 1.5 || pUV.x >= 1.0 - cellSize.x * 1.5 ||
                        pUV.y <= cellSize.y * 1.5 || pUV.y >= 1.0 - cellSize.y * 1.5) {
                        return true;
                    }
                    vec2 lp = (pUV - vec2(0.5)) * pondBounds;
                    for (int i = 0; i < 4; i++) {
                        if (i >= numObstacles) break;
                        vec4 obs = obstacles[i];
                        if (abs(lp.x - obs.x) <= obs.z && abs(lp.y - obs.y) <= obs.w) {
                            return true;
                        }
                    }
                    return false;
                }

                void main() {
                    vec2 cellSize = 1.0 / resolution.xy;
                    vec2 uv = gl_FragCoord.xy * cellSize;

                    // Inside any solid geometry (pedestal, bridge, placed object, or curb wall): zero wave height
                    if (isBlockedUV(uv, cellSize)) {
                        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
                        return;
                    }

                    vec4 heightmapValue = texture2D(heightmap, uv);
                    vec2 nUV = uv + vec2(0.0, cellSize.y);
                    vec2 sUV = uv + vec2(0.0, -cellSize.y);
                    vec2 eUV = uv + vec2(cellSize.x, 0.0);
                    vec2 wUV = uv + vec2(-cellSize.x, 0.0);

                    // Neumann solid-wall reflection: waves physically bounce off geometry instead of passing through
                    float hN = isBlockedUV(nUV, cellSize) ? heightmapValue.x : texture2D(heightmap, nUV).x;
                    float hS = isBlockedUV(sUV, cellSize) ? heightmapValue.x : texture2D(heightmap, sUV).x;
                    float hE = isBlockedUV(eUV, cellSize) ? heightmapValue.x : texture2D(heightmap, eUV).x;
                    float hW = isBlockedUV(wUV, cellSize) ? heightmapValue.x : texture2D(heightmap, wUV).x;

                    float newHeight = ((hN + hS + hE + hW) * 0.5 - heightmapValue.y) * viscosityConstant;

                    // Interactive ripple impulse at mousePos (in local pond coordinates)
                    vec2 worldLocal = (uv - vec2(0.5)) * pondBounds;
                    float mousePhase = clamp(length(worldLocal - mousePos) * PI / mouseSize, 0.0, PI);
                    newHeight += (cos(mousePhase) + 1.0) * 0.22;

                    newHeight = clamp(newHeight, -1.15, 1.15);

                    heightmapValue.y = heightmapValue.x;
                    heightmapValue.x = newHeight;
                    gl_FragColor = heightmapValue;
                }
            `;

            const hVar = comp.addVariable('heightmap', heightmapFragmentShader, dtHeightmap);
            comp.setVariableDependencies(hVar, [hVar]);

            hVar.material.uniforms['mousePos'] = { value: new THREE.Vector2(10000, 10000) };
            hVar.material.uniforms['mouseSize'] = { value: Math.max(0.8, Math.min(width, depth) * 0.09) };
            hVar.material.uniforms['viscosityConstant'] = { value: 0.982 };
            hVar.material.uniforms['heightCompensation'] = { value: 0 };
            hVar.material.uniforms['pondBounds'] = { value: new THREE.Vector2(width, depth) };
            hVar.material.uniforms['obstacles'] = { value: obstacleVecs };
            hVar.material.uniforms['numObstacles'] = { value: initialObsCount };
            hVar.wrapS = THREE.ClampToEdgeWrapping;
            hVar.wrapT = THREE.ClampToEdgeWrapping;

            const err = comp.init();
            if (err !== null) return null;
            return { comp, hVar };
        };

        const res = tryInitGpgpu(true) || tryInitGpgpu(false);
        if (res) {
            gpuCompute = res.comp;
            heightmapVariable = res.hVar;
        }
    } catch (e) {
        console.warn('GPGPU Water fallback:', e);
        gpuCompute = null;
    }

    if (!gpuCompute) {
        const fallbackMat = new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8, map: poolWaterTex, roughness: 0.08, metalness: 0.25, clearcoat: 1.0, transparent: true, opacity: 0.86
        });
        const fallbackMesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, depth), fallbackMat);
        fallbackMesh.position.set(x, y - 0.06, z);
        fallbackMesh.receiveShadow = true;
        scene.add(fallbackMesh);
        return null;
    }

    // Recessed basin floor underneath the GPGPU water surface for realistic depth
    const basinFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(width, depth),
        new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.85, metalness: 0.1 })
    );
    basinFloor.rotation.x = -Math.PI / 2;
    basinFloor.position.set(x, y - 0.09, z);
    basinFloor.receiveShadow = true;
    scene.add(basinFloor);

    // Real-time displaced GPGPU water mesh (clamped strictly inside basin & depressed under solid obstacles)
    const waterGeo = new THREE.PlaneGeometry(width, depth, resolution - 1, resolution - 1);
    const waterUniforms = {
        heightmap: { value: null },
        waterCellSize: { value: new THREE.Vector2(1.0 / resolution, 1.0 / resolution) },
        waterHeightScale: { value: 0.072 },
        waterNormalScale: { value: 2.2 },
        waterPondBounds: { value: new THREE.Vector2(width, depth) },
        waterObstacles: { value: obstacleVecs },
        waterNumObstacles: { value: initialObsCount }
    };

    const waterMat = new THREE.MeshPhongMaterial({
        color: color,
        specular: specular,
        shininess: 140,
        map: poolWaterTex,
        transparent: true,
        opacity: 0.88
    });

    waterMat.onBeforeCompile = (shader) => {
        shader.uniforms.heightmap = waterUniforms.heightmap;
        shader.uniforms.waterCellSize = waterUniforms.waterCellSize;
        shader.uniforms.waterHeightScale = waterUniforms.waterHeightScale;
        shader.uniforms.waterNormalScale = waterUniforms.waterNormalScale;
        shader.uniforms.waterPondBounds = waterUniforms.waterPondBounds;
        shader.uniforms.waterObstacles = waterUniforms.waterObstacles;
        shader.uniforms.waterNumObstacles = waterUniforms.waterNumObstacles;

        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                `#include <common>
                uniform sampler2D heightmap;
                uniform vec2 waterCellSize;
                uniform float waterHeightScale;
                uniform float waterNormalScale;
                uniform vec2 waterPondBounds;
                uniform vec4 waterObstacles[4];
                uniform int waterNumObstacles;`
            )
            .replace(
                '#include <beginnormal_vertex>',
                `vec3 objectNormal = normalize(vec3(
                    (texture2D(heightmap, uv + vec2(-waterCellSize.x, 0.0)).x - texture2D(heightmap, uv + vec2(waterCellSize.x, 0.0)).x) * waterNormalScale,
                    (texture2D(heightmap, uv + vec2(0.0, -waterCellSize.y)).x - texture2D(heightmap, uv + vec2(0.0, waterCellSize.y)).x) * waterNormalScale,
                    1.0
                ));`
            )
            .replace(
                '#include <begin_vertex>',
                `vec2 wLocal = (uv - vec2(0.5)) * waterPondBounds;
                bool insideObs = false;
                for (int i = 0; i < 4; i++) {
                    if (i >= waterNumObstacles) break;
                    vec4 obs = waterObstacles[i];
                    if (abs(wLocal.x - obs.x) <= obs.z && abs(wLocal.y - obs.y) <= obs.w) {
                        insideObs = true;
                    }
                }
                float gpgpuH = insideObs ? 0.0 : texture2D(heightmap, uv).x;
                float edgeFade = smoothstep(0.0, 0.025, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
                float zDisp = insideObs ? -0.085 : (gpgpuH * waterHeightScale * edgeFade);
                vec3 transformed = vec3(position.x, position.y, position.z + zDisp);`
            );
    };

    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(x, y, z);
    waterMesh.receiveShadow = true;
    waterMesh.userData.isGpgpuWater = true;
    scene.add(waterMesh);

    const pondObj = {
        mesh: waterMesh,
        gpuCompute,
        heightmapVariable,
        waterUniforms,
        width,
        depth,
        cx: x,
        cz: z,
        staticObstacle,
        obstacleVecs,
        numObstacles: initialObsCount,
        nextDropTime: 0.6 + Math.random() * 1.4
    };
    waterMesh.userData.gpgpuPond = pondObj;
    gpgpuWaterPonds.push(pondObj);
    gpgpuWaterMeshes.push(waterMesh);
    return pondObj;
}

// Garden Reflecting Mirror Pond (z = -84) powered by GPGPU Water + solid collision against bridge & stone curbs
createGpgpuWaterPond({
    width: 22,
    depth: 14,
    x: 0,
    y: 0.11,
    z: -84,
    color: 0x26a3e6,
    specular: 0xf0f9ff,
    resolution: 128,
    staticObstacle: { cx: 0, cy: 0, hx: 1.98, hy: 7.4 }
});

const gardenCurbMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.65 });
[
    [0, 0.13, -76.85, 22.6, 0.26, 0.34],
    [0, 0.13, -91.15, 22.6, 0.26, 0.34],
    [-11.15, 0.13, -84, 0.34, 0.26, 14.6],
    [11.15, 0.13, -84, 0.34, 0.26, 14.6]
].forEach(([cx, cy, cz, cw, ch, cd]) => {
    const c = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), gardenCurbMat);
    c.position.set(cx, cy, cz);
    c.receiveShadow = true;
    c.castShadow = true;
    scene.add(c);
});

// Floating stone bridge crossing the reflecting pond (elevated cleanly above max wave crest)
const gardenBridge = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.24, 15.2), stonePathMat);
gardenBridge.position.set(0, 0.14, -84);
gardenBridge.receiveShadow = true;
gardenBridge.castShadow = true;
scene.add(gardenBridge);
placeableSurfaces.push(gardenBridge);

// Serene white minimalist garden arch at the far end of the reflecting pond
const gardenArchMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
[
    [-4.2, 4.2, -106.5, 0.65, 8.4, 0.65],
    [4.2, 4.2, -106.5, 0.65, 8.4, 0.65],
    [0, 8.4, -106.5, 9.2, 0.65, 0.65]
].forEach(([ax, ay, az, aw, ah, ad]) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(aw, ah, ad), gardenArchMat);
    beam.position.set(ax, ay, az);
    beam.castShadow = true;
    beam.receiveShadow = true;
    scene.add(beam);
    if (ah > 2) collidableBoxes.push(new THREE.Box3().setFromObject(beam));
});

// Stylized Minimalist Trees & Botanical Groves (olive sage + cherry-blossom pink accents)
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.9 });
const foliageGreenMat = new THREE.MeshStandardMaterial({ color: 0x7a9a65, roughness: 0.85 });
const foliageLightMat = new THREE.MeshStandardMaterial({ color: 0x9ab882, roughness: 0.85 });
const foliageBlossomMat = new THREE.MeshStandardMaterial({ color: 0xf49bb4, roughness: 0.78 });

function createGardenTree(x, z, scale = 1.0, isBlossom = false) {
    const g = new THREE.Group();
    const trunkH = 3.2 * scale;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, trunkH, 10), trunkMat);
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    const canopyMat = isBlossom ? foliageBlossomMat : (scale > 1.05 ? foliageGreenMat : foliageLightMat);
    const mainCrown = new THREE.Mesh(new THREE.SphereGeometry(1.75 * scale, 20, 16), canopyMat);
    mainCrown.position.set(0, trunkH + 1.15 * scale, 0);
    mainCrown.scale.set(1.15, 0.88, 1.15);
    mainCrown.castShadow = true;
    mainCrown.receiveShadow = true;
    g.add(mainCrown);

    const subA = new THREE.Mesh(new THREE.SphereGeometry(1.25 * scale, 18, 14), canopyMat);
    subA.position.set(1.05 * scale, trunkH + 0.65 * scale, 0.55 * scale);
    subA.castShadow = true;
    g.add(subA);

    const subB = new THREE.Mesh(new THREE.SphereGeometry(1.15 * scale, 18, 14), canopyMat);
    subB.position.set(-0.95 * scale, trunkH + 0.85 * scale, -0.5 * scale);
    subB.castShadow = true;
    g.add(subB);

    g.position.set(x, 0, z);
    scene.add(g);

    // Collidable trunk only so visitors can walk gently under the foliage canopy
    const trunkBox = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(x, trunkH / 2, z),
        new THREE.Vector3(0.65 * scale, trunkH, 0.65 * scale)
    );
    collidableBoxes.push(trunkBox);
}

const gardenTreeLayout = [
    [-16, -58, 1.15, false], [16, -58, 1.1, true],
    [-28, -62, 1.25, false], [28, -62, 1.2, false],
    [-36, -74, 1.35, true], [36, -74, 1.3, false],
    [-20, -76, 1.0, false], [20, -76, 1.05, true],
    [-22, -92, 1.2, true], [22, -92, 1.15, false],
    [-35, -96, 1.4, false], [35, -96, 1.35, true],
    [-16, -106, 1.15, false], [16, -106, 1.2, false],
    [-30, -109, 1.25, true], [30, -109, 1.25, false],
    [-40, -84, 1.1, false], [40, -84, 1.15, true]
];
gardenTreeLayout.forEach(([tx, tz, ts, bl]) => createGardenTree(tx, tz, ts, bl));

// Low minimalist architectural garden perimeter hedge walls (keeping the open sky horizon)
const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x5c7c4e, roughness: 0.95 });
[
    [0, 1.1, -115, 92, 2.2, 1.6],
    [-46, 1.1, -83, 1.6, 2.2, 66],
    [46, 1.1, -83, 1.6, 2.2, 66]
].forEach(([hx, hy, hz, hw, hh, hd]) => {
    const hMesh = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), hedgeMat);
    hMesh.position.set(hx, hy, hz);
    hMesh.castShadow = true;
    hMesh.receiveShadow = true;
    scene.add(hMesh);
    collidableBoxes.push(new THREE.Box3().setFromObject(hMesh));
});

// Subtle night accent lights in the exterior garden
[
    [0, 7, -64, 0xffe4e6, 30],
    [0, 7, -84, 0xbae6fd, 34],
    [0, 7, -105, 0xfef3c7, 28]
].forEach(([lx, ly, lz, lcol, ldist]) => {
    const pt = new THREE.PointLight(lcol, 0, ldist, 1.5);
    pt.position.set(lx, ly, lz);
    scene.add(pt);
    galleryAccentLights.push(pt);
});

// --- Deterministic, 100% Connected Museum Labyrinth ---
function buildMuseumLabyrinth() {
    const rng = mulberry32(4207);
    const mazeSpacing = 15;

    // 6x6 cell grid covering [-45, 45] (indices 0..5 correspond to centers -37.5, -22.5, -7.5, 7.5, 22.5, 37.5)
    // Horizontal walls lie along z = -30, -15, 0, 15, 30 (between row r and r+1 for r = 0..4, col c = 1..4)
    // Vertical walls lie along x = -30, -15, 0, 15, 30 (between col c and c+1 for c = 0..4, row r = 1..4)
    const hWalls = new Set(); // key `${c},${r}` wall between (c, r) and (c, r+1)
    const vWalls = new Set(); // key `${c},${r}` wall between (c, r) and (c+1, r)

    for (let c = 1; c <= 4; c++) {
        for (let r = 0; r <= 4; r++) {
            // Keep central 2x2 atrium open (cols 2..3, rows 2..3 => internal seam at r=2 for c=2,3)
            if ((c === 2 || c === 3) && r === 2) continue;
            if (rng() > 0.52) hWalls.add(`${c},${r}`);
        }
    }
    for (let c = 0; c <= 4; c++) {
        for (let r = 1; r <= 4; r++) {
            // Keep central 2x2 atrium open (internal seam at c=2 for r=2,3)
            if (c === 2 && (r === 2 || r === 3)) continue;
            if (rng() > 0.52) vWalls.add(`${c},${r}`);
        }
    }

    // Ensure at least two open entrances out of the central atrium
    hWalls.delete('2,1');
    hWalls.delete('3,3');
    vWalls.delete('1,2');
    vWalls.delete('3,3');

    // Verify 100% reachability via BFS from atrium cell (2, 2); remove blocking walls if any cell is isolated
    function getReachable() {
        const visited = new Set(['2,2']);
        const queue = [[2, 2]];
        while (queue.length > 0) {
            const [c, r] = queue.shift();
            const neighbors = [
                [c, r - 1, hWalls.has(`${c},${r - 1}`)],
                [c, r + 1, hWalls.has(`${c},${r}`)],
                [c - 1, r, vWalls.has(`${c - 1},${r}`)],
                [c + 1, r, vWalls.has(`${c},${r}`)]
            ];
            for (const [nc, nr, blocked] of neighbors) {
                if (nc < 0 || nc > 5 || nr < 0 || nr > 5) continue;
                const key = `${nc},${nr}`;
                if (!blocked && !visited.has(key)) {
                    visited.add(key);
                    queue.push([nc, nr]);
                }
            }
        }
        return visited;
    }

    let safety = 0;
    while (safety++ < 50) {
        const reached = getReachable();
        if (reached.size === 36) break;
        // Find a wall separating a reached cell and an unreached cell and open it
        let opened = false;
        for (let c = 0; c <= 5 && !opened; c++) {
            for (let r = 0; r <= 5 && !opened; r++) {
                if (!reached.has(`${c},${r}`)) continue;
                if (r < 5 && !reached.has(`${c},${r + 1}`) && hWalls.has(`${c},${r}`)) {
                    hWalls.delete(`${c},${r}`);
                    opened = true;
                } else if (r > 0 && !reached.has(`${c},${r - 1}`) && hWalls.has(`${c},${r - 1}`)) {
                    hWalls.delete(`${c},${r - 1}`);
                    opened = true;
                } else if (c < 5 && !reached.has(`${c + 1},${r}`) && vWalls.has(`${c},${r}`)) {
                    vWalls.delete(`${c},${r}`);
                    opened = true;
                } else if (c > 0 && !reached.has(`${c - 1},${r}`) && vWalls.has(`${c - 1},${r}`)) {
                    vWalls.delete(`${c - 1},${r}`);
                    opened = true;
                }
            }
        }
        if (!opened) break;
    }

    // Instantiate horizontal walls
    hWalls.forEach(key => {
        const [c, r] = key.split(',').map(Number);
        const cx = -37.5 + c * mazeSpacing;
        const wz = -30 + r * mazeSpacing;
        createSurface(cx, 5, wz, mazeSpacing, 10, 1.5, wallMat, false, true);
    });

    // Instantiate vertical walls
    vWalls.forEach(key => {
        const [c, r] = key.split(',').map(Number);
        const wx = -30 + c * mazeSpacing;
        const cz = -37.5 + r * mazeSpacing;
        createSurface(wx, 5, cz, 1.5, 10, mazeSpacing, wallMat, false, true);
    });
}
buildMuseumLabyrinth();

// Living GPGPU Water Pool (SE room at 22.5, 22.5) with solid wave collision against central pedestal & stone curb
createGpgpuWaterPond({
    width: 10,
    depth: 10,
    x: 22.5,
    y: 0.11,
    z: 22.5,
    color: 0x29a8eb,
    specular: 0xffffff,
    resolution: 128,
    staticObstacle: { cx: 0, cy: 0, hx: 1.06, hy: 1.06 }
});

// Minimalist stone curb around pool (elevated above max wave crest so water never overflows)
const curbMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.65 });
[
    [22.5, 0.125, 17.4, 10.4, 0.25, 0.3],
    [22.5, 0.125, 27.6, 10.4, 0.25, 0.3],
    [17.4, 0.125, 22.5, 0.3, 0.25, 10.4],
    [27.6, 0.125, 22.5, 0.3, 0.25, 10.4]
].forEach(([cx, cy, cz, cw, ch, cd]) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), curbMat);
    curb.position.set(cx, cy, cz);
    curb.receiveShadow = true;
    curb.castShadow = true;
    scene.add(curb);
});

// Architectural Contemplation Benches (interactive: click or press E to sit & observe the space)
const benchTopMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f5, roughness: 0.55 });
const benchLegMat = new THREE.MeshStandardMaterial({ color: 0x16161a, roughness: 0.6, metalness: 0.2 });

function createMuseumBench(x, z, rotY = 0, label = 'ESPACIO DE CONTEMPLACIÓN', faceX = 0, faceZ = 0) {
    const group = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 0.9), benchTopMat);
    seat.position.y = 0.48;
    seat.castShadow = true;
    seat.receiveShadow = true;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.72), benchLegMat);
    legL.position.set(-1.35, 0.22, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.72), benchLegMat);
    legR.position.set(1.35, 0.22, 0);
    legR.castShadow = true;
    group.add(seat, legL, legR);
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    scene.add(group);
    collidableBoxes.push(new THREE.Box3().setFromObject(group));

    // Safe stand-up point 1.45m in front of the bench toward the viewpoint
    const dirX = faceX - x;
    const dirZ = faceZ - z;
    const dLen = Math.hypot(dirX, dirZ) || 1;
    const standPos = new THREE.Vector3(x + (dirX / dLen) * 1.45, 1.7, z + (dirZ / dLen) * 1.45);

    seat.userData = {
        isBench: true,
        x,
        z,
        seatY: 1.18,
        faceX,
        faceZ,
        standPos,
        label
    };
    museumBenches.push(seat);
}

// 4 benches framing the Central Atrium
createMuseumBench(-10.8, 0, Math.PI / 2, 'ATRIO CENTRAL · OESTE', 0, 0);
createMuseumBench(10.8, 0, Math.PI / 2, 'ATRIO CENTRAL · ESTE', 0, 0);
createMuseumBench(0, -10.8, 0, 'ATRIO CENTRAL · NORTE', 0, 0);
createMuseumBench(0, 10.8, 0, 'ATRIO CENTRAL · SUR', 0, 0);

// 2 contemplation benches in the wide gallery corridors
createMuseumBench(-39.5, 0, 0, 'PASILLO OESTE', -39.5, -15);
createMuseumBench(39.5, -8, 0, 'PASILLO ESTE', 39.5, 10);

// Permanent Gallery Pedestals + Minimalist Curatorial Plaques (fade in by proximity)
const pedestalMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.8 });
const mainPedestalMat = new THREE.MeshStandardMaterial({ color: 0xe6e6ea, roughness: 0.72 });
const pedestalPlaques = [];

function createPedestalPlaqueTexture(item) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 192;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, 12, 192);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 188);

    ctx.fillStyle = '#000000';
    ctx.font = '600 24px sans-serif';
    ctx.fillText(`${item.code || '00'}  ·  ${item.room || 'GALERÍA'}`, 34, 56);

    ctx.fillStyle = '#000000';
    ctx.font = '700 36px sans-serif';
    ctx.fillText((item.title || 'OBRA').slice(0, 26), 34, 114);

    ctx.fillStyle = '#111111';
    ctx.font = '500 18px sans-serif';
    ctx.fillText('OPEN GALLERY · COLECCIÓN PERMANENTE', 34, 158);

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}

function createPedestal(item) {
    const size = item.size || 2;
    const h = item.isMain ? 0.9 : 1.0;
    const geo = new THREE.BoxGeometry(size, h, size);
    const mesh = new THREE.Mesh(geo, item.isMain ? mainPedestalMat : pedestalMat);
    mesh.position.set(item.x, h / 2, item.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    collidableBoxes.push(new THREE.Box3().setFromObject(mesh));
    placeableSurfaces.push(mesh);

    // Mount sleek museum plaque on ALL 4 SIDES of the pedestal so the title is readable in black from every angle
    const plaqueTex = createPedestalPlaqueTexture(item);
    const plaqueMat = new THREE.MeshBasicMaterial({
        map: plaqueTex,
        transparent: true,
        opacity: 0,
        toneMapped: false
    });
    const plaqueGeo = new THREE.PlaneGeometry(1.3, 0.49);
    const dist = size / 2 + 0.016;
    const sides = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    let firstPlaque = null;
    for (let s = 0; s < sides.length; s++) {
        const ang = sides[s];
        const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
        plaque.position.set(
            item.x + Math.sin(ang) * dist,
            0.54,
            item.z + Math.cos(ang) * dist
        );
        plaque.rotation.y = ang;
        scene.add(plaque);
        if (!firstPlaque) firstPlaque = plaque;
    }
    // Single entry per pedestal updates the shared material opacity for all 4 sides cleanly
    pedestalPlaques.push({ mesh: firstPlaque, x: item.x, z: item.z });
}
PEDESTAL_DATA.forEach(p => createPedestal(p));

// Add 6 serene contemplation benches in the Exterior Garden (4 on promenade + 2 by the reflecting pond)
createMuseumBench(-8.5, -66, Math.PI / 2, 'JARDÍN EXTERIOR · PASEO OESTE', 0, -66);
createMuseumBench(8.5, -66, Math.PI / 2, 'JARDÍN EXTERIOR · PASEO ESTE', 0, -66);
createMuseumBench(-14.5, -84, Math.PI / 2, 'JARDÍN EXTERIOR · ESTANQUE OESTE', 0, -84);
createMuseumBench(14.5, -84, Math.PI / 2, 'JARDÍN EXTERIOR · ESTANQUE ESTE', 0, -84);
createMuseumBench(-8.5, -99, Math.PI / 2, 'JARDÍN EXTERIOR · MIRADOR OESTE', 0, -99);
createMuseumBench(8.5, -99, Math.PI / 2, 'JARDÍN EXTERIOR · MIRADOR ESTE', 0, -99);

// Gallery Frames along outer promenade (high-contrast pure white canvas + click to upload JPG/PNG)
const frameMat = new THREE.MeshPhysicalMaterial({ color: 0x0e0e10, roughness: 0.5, metalness: 0.25, clearcoat: 0.15 });
const frameMatteMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

function createEmptyFrameTexture(frameNumber) {
    const canvas = document.createElement('canvas');
    canvas.width = 500;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');

    // Pure high-contrast gallery white (stands out sharply from shaded grey walls)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 500, 600);

    // Crisp passe-partout inner border
    ctx.strokeStyle = '#d4d4dc';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 452, 552);

    // Center "+" upload icon
    ctx.strokeStyle = '#6c6c78';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(250, 246); ctx.lineTo(250, 304);
    ctx.moveTo(221, 275); ctx.lineTo(279, 275);
    ctx.stroke();

    ctx.fillStyle = '#2a2a32';
    ctx.font = '600 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`CUADRO ${String(frameNumber).padStart(2, '0')}`, 250, 344);
    ctx.font = '500 15px sans-serif';
    ctx.fillStyle = '#6e6e7a';
    ctx.fillText('CLIC PARA SUBIR JPG / PNG', 250, 370);

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}

const FRAME_STORAGE_KEY = 'digital_garden_frames_v1';

function saveFrameLocally(frameId, dataUrl) {
    try {
        const stored = JSON.parse(localStorage.getItem(FRAME_STORAGE_KEY) || '{}');
        if (dataUrl) stored[frameId] = dataUrl;
        else delete stored[frameId];
        localStorage.setItem(FRAME_STORAGE_KEY, JSON.stringify(stored));
    } catch (e) {
        console.warn('No se pudo guardar en localStorage:', e);
    }
}

function applyImageToFrame(frameId, dataUrl, broadcast = false) {
    const frameMesh = galleryFramesById[frameId];
    if (!frameMesh) return;

    if (!dataUrl) {
        const emptyTex = frameMesh.userData.defaultTexture;
        frameMesh.material.map = emptyTex;
        frameMesh.material.needsUpdate = true;
        frameMesh.userData.hasImage = false;
        frameMesh.userData.imageDataUrl = null;
        if (broadcast) {
            saveFrameLocally(frameId, null);
            if (window.socket) window.socket.emit('update_frame', { frameId, dataUrl: null });
        }
        return;
    }

    const loader = new THREE.TextureLoader();
    loader.load(dataUrl, (tex) => {
        tex.encoding = THREE.sRGBEncoding;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        frameMesh.material.map = tex;
        frameMesh.material.opacity = 1;
        frameMesh.material.needsUpdate = true;
        frameMesh.userData.hasImage = true;
        frameMesh.userData.imageDataUrl = dataUrl;
    });

    if (broadcast) {
        saveFrameLocally(frameId, dataUrl);
        if (window.socket) window.socket.emit('update_frame', { frameId, dataUrl });
    }
}
window.applyImageToFrame = applyImageToFrame;

let frameCounterId = 0;
function createFrame(x, y, z, w, h, rotationY) {
    frameCounterId++;
    const frameId = `frame_${frameCounterId}`;

    const outerMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), frameMat);
    const backingMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.22, h - 0.22, 0.16), frameMatteMat);

    const defaultTex = createEmptyFrameTexture(frameCounterId);
    const artMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: defaultTex,
        transparent: true,
        opacity: 0,
        toneMapped: false
    });
    const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.34, h - 0.34), artMat);
    artPlane.position.z = 0.088;
    artPlane.userData = {
        isGalleryFrame: true,
        frameId: frameId,
        frameNumber: frameCounterId,
        defaultTexture: defaultTex,
        hasImage: false,
        imageDataUrl: null,
        worldX: x,
        worldZ: z
    };

    const group = new THREE.Group();
    group.add(outerMesh);
    group.add(backingMesh);
    group.add(artPlane);
    group.position.set(x, y, z);
    group.rotation.y = rotationY;
    scene.add(group);

    galleryFrames.push(artPlane);
    galleryFramesById[frameId] = artPlane;
}

for (let i = -30; i <= 30; i += 20) {
    // Keep the North wall clean on both sides of the Grand Door (skip i = -10 and i = 10)
    if (Math.abs(i) > 15) {
        createFrame(i, 3, -48.8, 5, 6, 0);
    }
    createFrame(i, 3, 48.8, 5, 6, Math.PI);
    createFrame(-48.8, 3, i, 5, 6, Math.PI / 2);
    createFrame(48.8, 3, i, 5, 6, -Math.PI / 2);
}

// Restore locally cached frames immediately on load (server sync will merge/override if available)
try {
    const cachedFrames = JSON.parse(localStorage.getItem(FRAME_STORAGE_KEY) || '{}');
    for (const fid in cachedFrames) {
        if (cachedFrames[fid]) applyImageToFrame(fid, cachedFrames[fid], false);
    }
} catch (e) {}

// Pure White Atmospheric Falling Particles (Two Soft Depth Layers across Museum & Exterior Garden)
function createSoftParticleTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.78, 'rgba(255, 255, 255, 0.25)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
}
const softParticleTex = createSoftParticleTexture();

// Layer 1: Fine luminous white falling motes
const particleCount = 1100;
const particleGeo = new THREE.BufferGeometry();
const particlePos = new Float32Array(particleCount * 3);
const particleSpeeds = new Float32Array(particleCount);
for (let i = 0; i < particleCount; i++) {
    particlePos[i * 3] = (Math.random() - 0.5) * 96;
    particlePos[i * 3 + 1] = Math.random() * 20;
    particlePos[i * 3 + 2] = -114 + Math.random() * 162;
    particleSpeeds[i] = 0.28 + Math.random() * 0.42;
}
particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3));
const particleMat = new THREE.PointsMaterial({
    color: 0xffffff,
    map: softParticleTex,
    size: 0.17,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    alphaTest: 0.01
});
const particles = new THREE.Points(particleGeo, particleMat);
scene.add(particles);

// Layer 2: Larger soft white drifting flakes for atmospheric depth
const accentParticleCount = 420;
const accentParticleGeo = new THREE.BufferGeometry();
const accentParticlePos = new Float32Array(accentParticleCount * 3);
const accentParticleSpeeds = new Float32Array(accentParticleCount);
for (let i = 0; i < accentParticleCount; i++) {
    accentParticlePos[i * 3] = (Math.random() - 0.5) * 94;
    accentParticlePos[i * 3 + 1] = Math.random() * 20;
    accentParticlePos[i * 3 + 2] = -114 + Math.random() * 162;
    accentParticleSpeeds[i] = 0.18 + Math.random() * 0.3;
}
accentParticleGeo.setAttribute('position', new THREE.BufferAttribute(accentParticlePos, 3));
const accentParticleMat = new THREE.PointsMaterial({
    color: 0xffffff,
    map: softParticleTex,
    size: 0.27,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    alphaTest: 0.01
});
const accentParticles = new THREE.Points(accentParticleGeo, accentParticleMat);
scene.add(accentParticles);

// --- Controls & UI References ---
const controls = new THREE.PointerLockControls(camera, document.body);
const pauseMenu = document.getElementById('pause-menu');
const startOverlay = document.getElementById('start-overlay');
const fullmapModal = document.getElementById('fullmap-modal');
const editPanel = document.getElementById('edit-panel');
const crosshairDOM = document.getElementById('center-crosshair');
const targetLabelDOM = document.getElementById('target-label');
const actionHintDOM = document.getElementById('action-hint');
const flyIndicatorDOM = document.getElementById('fly-indicator');

// --- Atmosphere Switcher (L) ---
function setAtmosphere(mode, silent = false) {
    const cfg = ATMOSPHERE_CONFIG[mode];
    if (!cfg) return;
    currentAtmosphere = mode;
    applyEnvironmentAndSky();
    scene.fog.color.setHex(cfg.fogColor);
    scene.fog.density = cfg.fogDensity;

    ambientLight.color.setHex(cfg.ambientColor);
    ambientLight.intensity = cfg.ambientInt;

    hemiLight.color.setHex(cfg.hemiSky);
    hemiLight.groundColor.setHex(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiInt;

    dirLight.color.setHex(cfg.dirColor);
    dirLight.intensity = cfg.dirInt;
    dirLight.position.set(cfg.dirPos[0], cfg.dirPos[1], cfg.dirPos[2]);

    renderer.toneMappingExposure = cfg.exposure;
    galleryAccentLights.forEach(l => { l.intensity = cfg.nightLightsInt; });

    // Enhance falling light particles subtly at night
    particleMat.opacity = mode === 'night' ? 0.92 : 0.78;
    accentParticleMat.opacity = mode === 'night' ? 0.88 : 0.72;

    const lbl = document.getElementById('atmosphere-label');
    if (lbl) lbl.textContent = cfg.label;
    const btn = document.getElementById('btn-atmosphere');
    if (btn) btn.classList.toggle('active-on', mode !== 'day');

    if (typeof syncPostFxUI === 'function') syncPostFxUI();
    updateSoundAtmosphere(mode);
    if (!silent) showToast(`ATMÓSFERA: ${cfg.label}`);
}

function cycleAtmosphere() {
    const idx = ATMOSPHERE_ORDER.indexOf(currentAtmosphere);
    setAtmosphere(ATMOSPHERE_ORDER[(idx + 1) % ATMOSPHERE_ORDER.length]);
}

document.getElementById('btn-atmosphere').addEventListener('click', (e) => {
    e.stopPropagation();
    cycleAtmosphere();
});

// --- Generative Ambient Museum Soundscape (Web Audio API, Tecla V) ---
let audioCtx = null;
let soundEnabled = false;
let ambientMasterGain = null;
let ambientOscs = [];

const ATMOSPHERE_CHORDS = {
    day: [220.0, 277.18, 329.63, 415.3],      // A major 7 (luminous)
    sunset: [196.0, 246.94, 293.66, 369.99],  // G major 7 (warm)
    night: [146.83, 220.0, 261.63, 329.63]    // D minor 9 (deep nocturnal)
};

function startAmbientSound() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) {
        audioCtx = new Ctx();
        ambientMasterGain = audioCtx.createGain();
        ambientMasterGain.gain.value = 0.0001;

        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 540;
        filter.Q.value = 0.7;

        // Gentle breathing LFO modulating filter cutoff
        const lfo = audioCtx.createOscillator();
        const lfoGain = audioCtx.createGain();
        lfo.frequency.value = 0.09;
        lfoGain.gain.value = 180;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();

        filter.connect(ambientMasterGain);
        ambientMasterGain.connect(audioCtx.destination);

        const freqs = ATMOSPHERE_CHORDS[currentAtmosphere] || ATMOSPHERE_CHORDS.day;
        ambientOscs = freqs.map((f, idx) => {
            const osc = audioCtx.createOscillator();
            osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
            osc.frequency.value = f;
            osc.detune.value = (idx - 1.5) * 4;
            const g = audioCtx.createGain();
            g.gain.value = idx === 0 ? 0.35 : 0.2;
            osc.connect(g);
            g.connect(filter);
            osc.start();
            return osc;
        });
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    ambientMasterGain.gain.cancelScheduledValues(audioCtx.currentTime);
    ambientMasterGain.gain.setTargetAtTime(0.065, audioCtx.currentTime, 0.8);
}

function stopAmbientSound() {
    if (audioCtx && ambientMasterGain) {
        ambientMasterGain.gain.cancelScheduledValues(audioCtx.currentTime);
        ambientMasterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.4);
    }
}

function updateSoundAtmosphere(mode) {
    if (!audioCtx || ambientOscs.length === 0) return;
    const freqs = ATMOSPHERE_CHORDS[mode] || ATMOSPHERE_CHORDS.day;
    ambientOscs.forEach((osc, i) => {
        if (freqs[i]) osc.frequency.setTargetAtTime(freqs[i], audioCtx.currentTime, 1.2);
    });
}

function playUiTone(freq = 440, duration = 0.12, vol = 0.06, type = 'sine') {
    if (!soundEnabled || !audioCtx) return;
    try {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        gain.gain.setValueAtTime(vol, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + duration + 0.02);
    } catch (e) {}
}

function toggleSound() {
    soundEnabled = !soundEnabled;
    if (soundEnabled) {
        startAmbientSound();
        playUiTone(523.25, 0.18, 0.05);
    } else {
        stopAmbientSound();
    }
    const lbl = document.getElementById('sound-label');
    if (lbl) lbl.textContent = soundEnabled ? 'AUDIO ON' : 'AUDIO OFF';
    const btn = document.getElementById('btn-sound');
    if (btn) btn.classList.toggle('active-on', soundEnabled);
    showToast(soundEnabled ? 'SONIDO AMBIENTAL ACTIVADO' : 'SONIDO DESACTIVADO');
}

document.getElementById('btn-sound').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleSound();
});

// --- Contemplation Mode (H) & Clean Photo Capture (P) ---
let isHudHidden = false;
const uiLayerDOM = document.getElementById('ui-layer');
const hudHiddenPillDOM = document.getElementById('hud-hidden-pill');
const photoFlashDOM = document.getElementById('photo-flash');

function toggleContemplationMode() {
    isHudHidden = !isHudHidden;
    uiLayerDOM.classList.toggle('hud-hidden', isHudHidden);
    hudHiddenPillDOM.classList.toggle('hidden', !isHudHidden);
}

function renderSceneFrame() {
    if (composer) {
        try {
            composer.render();
            return;
        } catch (e) {
            console.error("Composer fallback:", e);
            composer = null;
        }
    }
    renderer.render(scene, camera);
}

function captureGalleryPhoto() {
    const prevPreview = previewMesh.visible;
    const prevHelperVis = selectionBoxHelper ? selectionBoxHelper.visible : false;
    previewMesh.visible = false;
    if (selectionBoxHelper) selectionBoxHelper.visible = false;

    renderSceneFrame();

    try {
        const dataUrl = renderer.domElement.toDataURL('image/png');
        const link = document.createElement('a');
        const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        link.download = `open-gallery-${ts}.png`;
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        link.remove();

        photoFlashDOM.classList.add('flash');
        requestAnimationFrame(() => {
            setTimeout(() => photoFlashDOM.classList.remove('flash'), 60);
        });
        playUiTone(880, 0.06, 0.05, 'triangle');
        showToast('POSTAL GUARDADA (PNG)');
    } catch (err) {
        console.error('Error capturando foto:', err);
        showToast('NO SE PUDO GUARDAR LA FOTO');
    }

    previewMesh.visible = prevPreview;
    if (selectionBoxHelper) selectionBoxHelper.visible = prevHelperVis;
}

// --- Map Teleportation (Museum + Exterior Garden) ---
const MAP_WORLD_X_MIN = -82;
const MAP_WORLD_Z_MIN = -114;
const MAP_WORLD_SPAN = 164; // covers z = -114..+50 and x = -82..+82 proportionally

function teleportTo(wx, wz, label = '') {
    const inGarden = wz < -50;
    const maxAbsX = inGarden ? 43.0 : 46.5;
    const clampedX = Math.max(-maxAbsX, Math.min(maxAbsX, wx));
    const clampedZ = Math.max(-111.5, Math.min(46.5, wz));
    const offsets = [
        [0, 0], [0, 3.2], [0, -3.2], [3.2, 0], [-3.2, 0],
        [3.2, 3.2], [-3.2, 3.2], [3.2, -3.2], [-3.2, -3.2],
        [0, 5.5], [5.5, 0], [-5.5, 0], [0, -5.5]
    ];
    let safePos = null;
    for (const [ox, oz] of offsets) {
        const cz = Math.max(-112, Math.min(47, clampedZ + oz));
        const limX = cz < -50 ? 43.5 : 47;
        const cx = Math.max(-limX, Math.min(limX, clampedX + ox));
        const candidate = new THREE.Vector3(cx, 1.7, cz);
        if (!collidesAt(candidate)) {
            safePos = candidate;
            break;
        }
    }
    if (!safePos) safePos = new THREE.Vector3(0, 1.7, inGarden ? -62 : 5);

    if (isSitting) standUpFromBench(true);
    controls.getObject().position.copy(safePos);
    velocity.set(0, 0, 0);
    closeFullMap(true);
    playUiTone(330, 0.14, 0.05);
    setTimeout(() => playUiTone(495, 0.16, 0.04), 70);
    const zone = getCurrentZone(safePos.x, safePos.z);
    showToast(`TELETRANSPORTADO A: ${label || zone.name}`);
}

// --- Sit & Contemplate Flow ---
function sitOnBench(benchSeat) {
    if (!benchSeat || !benchSeat.userData || !benchSeat.userData.isBench) return;
    const b = benchSeat.userData;
    isSitting = true;
    sittingBench = b;
    isFlyMode = false;
    isPainting = false;
    flyIndicatorDOM.classList.add('hidden');
    velocity.set(0, 0, 0);
    resetMovementKeys();

    hoveredObject = null;
    hoveredFrame = null;
    hoveredBench = null;
    previewMesh.visible = false;
    setHighlightedObject(null);
    crosshairDOM.classList.remove('active');
    targetLabelDOM.classList.add('hidden');
    document.body.classList.add('sitting-mode');

    // Gently orient initial view toward the contemplation focal point (free 360° look stays active)
    const yaw = Math.atan2(b.x - b.faceX, b.z - b.faceZ);
    controls.getObject().rotation.y = yaw;

    playUiTone(293.66, 0.25, 0.045);
    setTimeout(() => playUiTone(440.0, 0.3, 0.03), 100);
    showToast(`SENTADO · ${b.label}`);
    updateActionHint();
}

function standUpFromBench(silent = false) {
    if (!isSitting) return;
    const b = sittingBench;
    isSitting = false;
    sittingBench = null;
    document.body.classList.remove('sitting-mode');

    if (b && b.standPos && !silent) {
        const dest = b.standPos.clone();
        if (!collidesAt(dest)) {
            controls.getObject().position.copy(dest);
        } else {
            controls.getObject().position.y = 1.7;
        }
        velocity.set(0, 0, 0);
        playUiTone(392.0, 0.12, 0.04);
    }
    updateActionHint();
}

function findNearestBench(maxDist = 3.6) {
    const p = controls.getObject().position;
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < museumBenches.length; i++) {
        const seat = museumBenches[i];
        const d = Math.hypot(p.x - seat.userData.x, p.z - seat.userData.z);
        if (d < bestD) {
            bestD = d;
            best = seat;
        }
    }
    return best;
}

// Populate Full Map Rooms List (Clickable to Teleport)
const fullmapRoomsList = document.getElementById('fullmap-rooms-list');
function renderRoomsList(activeZoneId) {
    if (!fullmapRoomsList) return;
    fullmapRoomsList.innerHTML = '';
    MUSEUM_ZONES.forEach(z => {
        const li = document.createElement('li');
        if (z.id === activeZoneId) li.className = 'current-room';
        li.title = `Clic para teletransportarte a ${z.name}`;
        li.innerHTML = `<span>${z.code} · ${z.name}</span><span>${z.id === activeZoneId ? 'AQUÍ' : 'IR →'}</span>`;
        li.addEventListener('click', (e) => {
            e.stopPropagation();
            teleportTo(z.cx, z.cz, z.name);
        });
        fullmapRoomsList.appendChild(li);
    });
}
renderRoomsList('atrio');

// Click anywhere on Full Map Canvas to Teleport (Museum or Exterior Garden)
document.getElementById('fullmap-canvas').addEventListener('click', (e) => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const clickY = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const pad = 16;
    const inner = canvas.width - pad * 2;
    const wx = ((clickX - pad) / inner) * MAP_WORLD_SPAN + MAP_WORLD_X_MIN;
    const wz = ((clickY - pad) / inner) * MAP_WORLD_SPAN + MAP_WORLD_Z_MIN;
    teleportTo(wx, wz);
});

// --- Start / Pause / Map Modal Handlers ---
document.getElementById('btn-enter-museum').addEventListener('click', () => {
    isStartScreenOpen = false;
    startOverlay.classList.add('hidden');
    controls.lock();
});

document.getElementById('btn-resume').addEventListener('click', () => {
    pauseMenu.classList.add('hidden');
    controls.lock();
});

document.getElementById('btn-open-map-pause').addEventListener('click', () => {
    pauseMenu.classList.add('hidden');
    openFullMap();
});

document.getElementById('btn-close-fullmap').addEventListener('click', () => {
    closeFullMap(true);
});

document.getElementById('minimap-wrapper').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!isStartScreenOpen) openFullMap();
});

function openFullMap() {
    isMapOpen = true;
    fullmapModal.classList.remove('hidden');
    pauseMenu.classList.add('hidden');
    if (controls.isLocked) controls.unlock();
    drawMuseumMap(document.getElementById('fullmap-canvas'), true);
}

function closeFullMap(relock = true) {
    isMapOpen = false;
    fullmapModal.classList.add('hidden');
    if (relock && !isEditMode && !isStartScreenOpen && !isFrameModalOpen) {
        controls.lock();
    }
}

// --- Frame Image Upload Modal Flow ---
const frameUploadModal = document.getElementById('frame-upload-modal');
const frameModalTitle = document.getElementById('frame-modal-title');
const frameDropzone = document.getElementById('frame-dropzone');
const framePreviewImg = document.getElementById('frame-preview-img');
const frameDropzoneEmpty = document.getElementById('frame-dropzone-empty');
const frameFileInput = document.getElementById('frame-file-input');

function updateFrameModalPreview(frameMesh) {
    if (frameMesh && frameMesh.userData.hasImage && frameMesh.userData.imageDataUrl) {
        framePreviewImg.src = frameMesh.userData.imageDataUrl;
        framePreviewImg.classList.remove('hidden');
        frameDropzoneEmpty.classList.add('hidden');
    } else {
        framePreviewImg.src = '';
        framePreviewImg.classList.add('hidden');
        frameDropzoneEmpty.classList.remove('hidden');
    }
}

function openFrameUploadModal(frameMesh) {
    if (!frameMesh) return;
    activeUploadFrame = frameMesh;
    isFrameModalOpen = true;
    isPainting = false;
    previewMesh.visible = false;
    frameModalTitle.textContent = `CUADRO #${String(frameMesh.userData.frameNumber).padStart(2, '0')}`;
    updateFrameModalPreview(frameMesh);
    frameUploadModal.classList.remove('hidden');
    pauseMenu.classList.add('hidden');
    if (controls.isLocked) controls.unlock();
}

function closeFrameUploadModal(relock = true) {
    isFrameModalOpen = false;
    activeUploadFrame = null;
    frameUploadModal.classList.add('hidden');
    frameFileInput.value = '';
    if (relock && !isEditMode && !isMapOpen && !isStartScreenOpen) {
        controls.lock();
    }
}

function processFrameImageFile(file) {
    if (!file || !activeUploadFrame || !activeUploadFrame.userData) return;
    const validTypes = ['image/jpeg', 'image/png'];
    const validExt = /\.(jpe?g|png)$/i.test(file.name || '');
    if (!validTypes.includes(file.type) && !validExt) {
        showToast('FORMATO NO VÁLIDO · SOLO JPG O PNG');
        return;
    }

    // Capture frame metadata synchronously so closing the modal mid-decode never throws
    const targetFrame = activeUploadFrame;
    const fid = targetFrame.userData.frameId;
    const frameNumber = targetFrame.userData.frameNumber;

    const reader = new FileReader();
    reader.onerror = () => showToast('NO SE PUDO LEER LA IMAGEN');
    reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => showToast('IMAGEN NO VÁLIDA O DAÑADA');
        img.onload = () => {
            // Fit image cleanly inside a crisp 5:6 museum canvas with white passe-partout margin
            const targetW = 750;
            const targetH = 900;
            const margin = 28;
            const off = document.createElement('canvas');
            off.width = targetW;
            off.height = targetH;
            const ctx = off.getContext('2d');

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetW, targetH);

            const availW = targetW - margin * 2;
            const availH = targetH - margin * 2;
            const scale = Math.min(availW / img.width, availH / img.height);
            const drawW = img.width * scale;
            const drawH = img.height * scale;
            const drawX = (targetW - drawW) / 2;
            const drawY = (targetH - drawH) / 2;

            ctx.drawImage(img, drawX, drawY, drawW, drawH);

            const compressedUrl = off.toDataURL('image/jpeg', 0.88);
            applyImageToFrame(fid, compressedUrl, true);
            if (activeUploadFrame === targetFrame) {
                framePreviewImg.src = compressedUrl;
                framePreviewImg.classList.remove('hidden');
                frameDropzoneEmpty.classList.add('hidden');
            }
            showToast(`IMAGEN SUBIDA AL CUADRO #${String(frameNumber).padStart(2, '0')}`);
        };
        img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
}

document.getElementById('btn-pick-frame-image').addEventListener('click', (e) => {
    e.stopPropagation();
    frameFileInput.click();
});

frameDropzone.addEventListener('click', (e) => {
    e.stopPropagation();
    frameFileInput.click();
});

frameDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    frameDropzone.classList.add('dragover');
});

frameDropzone.addEventListener('dragleave', () => {
    frameDropzone.classList.remove('dragover');
});

frameDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    frameDropzone.classList.remove('dragover');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        processFrameImageFile(e.dataTransfer.files[0]);
    }
});

frameFileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
        processFrameImageFile(e.target.files[0]);
    }
});

document.getElementById('btn-clear-frame-image').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!activeUploadFrame) return;
    applyImageToFrame(activeUploadFrame.userData.frameId, null, true);
    updateFrameModalPreview(activeUploadFrame);
    showToast('CUADRO LIMPIADO');
});

document.getElementById('btn-close-frame-modal').addEventListener('click', () => closeFrameUploadModal(true));
document.getElementById('btn-done-frame-modal').addEventListener('click', () => closeFrameUploadModal(true));

// --- 3D .OBJ Parser, Registry & Upload Modal ---
const OBJ_STORAGE_KEY = 'digital_garden_obj_models_v1';
const objUploadModal = document.getElementById('obj-upload-modal');
const objDropzone = document.getElementById('obj-dropzone');
const objFileInput = document.getElementById('obj-file-input');
const objLibraryList = document.getElementById('obj-library-list');

function stripObjComments(text) {
    return text
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(line => line.length > 0 && (line.startsWith('v ') || line.startsWith('vt ') || line.startsWith('vn ') || line.startsWith('f ')))
        .join('\n');
}

function parseObjToGeometry(objText) {
    const verts = [];
    const uvs = [];
    const norms = [];
    const outPos = [];
    const outNorm = [];
    const outUv = [];
    let hasAllNormals = true;
    let hasAnyUv = false;

    const lines = objText.split(/\r?\n/);
    for (let li = 0; li < lines.length; li++) {
        const line = lines[li].trim();
        if (!line || line[0] === '#') continue;
        const parts = line.split(/\s+/);
        const tag = parts[0];

        if (tag === 'v' && parts.length >= 4) {
            verts.push(parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3]));
        } else if (tag === 'vt' && parts.length >= 3) {
            uvs.push(parseFloat(parts[1]), parseFloat(parts[2]));
        } else if (tag === 'vn' && parts.length >= 4) {
            norms.push(parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3]));
        } else if (tag === 'f' && parts.length >= 4) {
            const faceVerts = [];
            for (let i = 1; i < parts.length; i++) {
                const seg = parts[i].split('/');
                let vi = parseInt(seg[0], 10);
                if (isNaN(vi)) continue;
                vi = vi < 0 ? (verts.length / 3) + vi : vi - 1;

                let ti = seg[1] ? parseInt(seg[1], 10) : NaN;
                if (!isNaN(ti)) ti = ti < 0 ? (uvs.length / 2) + ti : ti - 1;

                let ni = seg[2] ? parseInt(seg[2], 10) : NaN;
                if (!isNaN(ni)) ni = ni < 0 ? (norms.length / 3) + ni : ni - 1;

                faceVerts.push({ vi, ti, ni });
            }

            // Fan triangulation for triangles, quads, and N-gons
            for (let i = 1; i < faceVerts.length - 1; i++) {
                const tri = [faceVerts[0], faceVerts[i], faceVerts[i + 1]];
                for (let k = 0; k < 3; k++) {
                    const fv = tri[k];
                    const vBase = fv.vi * 3;
                    if (vBase < 0 || vBase + 2 >= verts.length) {
                        outPos.push(0, 0, 0);
                    } else {
                        outPos.push(verts[vBase], verts[vBase + 1], verts[vBase + 2]);
                    }

                    if (!isNaN(fv.ti) && fv.ti * 2 + 1 < uvs.length && fv.ti >= 0) {
                        outUv.push(uvs[fv.ti * 2], uvs[fv.ti * 2 + 1]);
                        hasAnyUv = true;
                    } else {
                        outUv.push(0, 0);
                    }

                    if (!isNaN(fv.ni) && fv.ni * 3 + 2 < norms.length && fv.ni >= 0) {
                        outNorm.push(norms[fv.ni * 3], norms[fv.ni * 3 + 1], norms[fv.ni * 3 + 2]);
                    } else {
                        hasAllNormals = false;
                    }
                }
            }
        }
    }

    if (outPos.length < 9) {
        throw new Error('El archivo .OBJ no contiene caras/geometría válida.');
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));

    // Center & normalize max dimension to ~1.2m so any .OBJ scales cleanly in the museum
    geo.computeBoundingBox();
    const box = geo.boundingBox;
    const size = new THREE.Vector3();
    const centerVec = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(centerVec);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const normScale = 1.2 / maxDim;

    geo.translate(-centerVec.x, -centerVec.y, -centerVec.z);
    geo.scale(normScale, normScale, normScale);
    geo.computeBoundingBox();

    if (hasAnyUv) {
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
    } else {
        // Generate clean planar UVs from normalized positions so gradient color works smoothly
        const posAttr = geo.attributes.position;
        const autoUv = new Float32Array(posAttr.count * 2);
        for (let i = 0; i < posAttr.count; i++) {
            autoUv[i * 2] = (posAttr.getX(i) + 0.6) / 1.2;
            autoUv[i * 2 + 1] = (posAttr.getY(i) + 0.6) / 1.2;
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(autoUv, 2));
    }

    if (hasAllNormals && outNorm.length === outPos.length) {
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
    } else {
        geo.computeVertexNormals();
    }

    return {
        geometry: geo,
        triangles: outPos.length / 9
    };
}

function saveCustomModelsLocally() {
    try {
        const payload = {};
        for (const id in customModels) {
            if (customModels[id].isBuiltin) continue;
            payload[id] = { id: customModels[id].id, name: customModels[id].name, text: customModels[id].text };
        }
        localStorage.setItem(OBJ_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
        console.warn('No se pudo cachear .OBJ en localStorage (tamaño excedido):', e);
    }
}

function renderObjLibraryList() {
    if (!objLibraryList) return;
    const ids = Object.keys(customModels);
    if (ids.length === 0) {
        objLibraryList.innerHTML = '<div class="obj-library-empty">Todavía no subiste modelos .OBJ.</div>';
        return;
    }
    objLibraryList.innerHTML = '';
    ids.forEach(id => {
        const model = customModels[id];
        const row = document.createElement('div');
        row.className = 'obj-library-item' + (id === activeCustomModelId ? ' active' : '');

        const meta = document.createElement('div');
        meta.className = 'obj-item-meta';

        const nameEl = document.createElement('span');
        nameEl.className = 'obj-item-name';
        nameEl.textContent = model.name;

        const statsEl = document.createElement('span');
        statsEl.className = 'obj-item-stats';
        statsEl.textContent = `${Math.round(model.triangles).toLocaleString()} triángulos`;

        meta.appendChild(nameEl);
        meta.appendChild(statsEl);
        row.appendChild(meta);

        if (id === activeCustomModelId) {
            const badge = document.createElement('span');
            badge.className = 'obj-item-badge';
            badge.textContent = 'ACTIVO (8)';
            row.appendChild(badge);
        }

        row.addEventListener('click', (e) => {
            e.stopPropagation();
            selectCustomObjModel(id);
            closeObjUploadModal(true);
        });

        objLibraryList.appendChild(row);
    });
}

function selectCustomObjModel(modelId) {
    if (!customModels[modelId]) return;
    activeCustomModelId = modelId;
    const shortName = customModels[modelId].name.replace(/\.obj$/i, '').slice(0, 8).toUpperCase();
    const labelEl = document.getElementById('hotbar-obj-label');
    if (labelEl) labelEl.textContent = shortName || '.OBJ';
    renderObjLibraryList();
    setShapeByIndex(SHAPE_ORDER.indexOf('custom_obj'), false);
    showToast(`MODELO ACTIVO: ${customModels[modelId].name}`);
}

function registerCustomObjModel(id, name, rawText, broadcast = false, autoSelect = false) {
    try {
        const compactText = stripObjComments(rawText);
        const { geometry, triangles } = parseObjToGeometry(compactText);
        customModels[id] = { id, name, text: compactText, triangles, geometry };
        geometries[id] = geometry;
        SHAPE_LABELS[id] = name.replace(/\.obj$/i, '').toUpperCase();

        renderObjLibraryList();

        if (autoSelect) {
            selectCustomObjModel(id);
        } else if (!activeCustomModelId) {
            activeCustomModelId = id;
            const labelEl = document.getElementById('hotbar-obj-label');
            if (labelEl) labelEl.textContent = name.replace(/\.obj$/i, '').slice(0, 8).toUpperCase() || '.OBJ';
            renderObjLibraryList();
        }

        if (broadcast) {
            saveCustomModelsLocally();
            if (window.socket) {
                window.socket.emit('register_model', { id, name, text: compactText });
            }
        }
        return true;
    } catch (err) {
        console.error('Error parseando .OBJ:', err);
        if (broadcast) showToast('ERROR AL LEER .OBJ · REVISA EL ARCHIVO');
        return false;
    }
}
window.registerCustomObjModel = registerCustomObjModel;

function openObjUploadModal() {
    isObjModalOpen = true;
    isPainting = false;
    previewMesh.visible = false;
    renderObjLibraryList();
    objUploadModal.classList.remove('hidden');
    pauseMenu.classList.add('hidden');
    if (controls.isLocked) controls.unlock();
}

function closeObjUploadModal(relock = true) {
    isObjModalOpen = false;
    objUploadModal.classList.add('hidden');
    objFileInput.value = '';
    if (relock && !isEditMode && !isMapOpen && !isFrameModalOpen && !isStartScreenOpen) {
        controls.lock();
    }
}

function processObjFile(file) {
    if (!file) return;
    if (!/\.obj$/i.test(file.name || '')) {
        showToast('FORMATO NO VÁLIDO · SOLO ARCHIVOS .OBJ');
        return;
    }
    if (file.size > 6 * 1024 * 1024) {
        showToast('ARCHIVO MUY GRANDE (MÁX. 6 MB)');
        return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
        const modelId = `obj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const ok = registerCustomObjModel(modelId, file.name, ev.target.result, true, true);
        if (ok) {
            closeObjUploadModal(true);
        }
    };
    reader.readAsText(file);
}

document.getElementById('btn-open-obj-dock').addEventListener('click', (e) => {
    e.stopPropagation();
    openObjUploadModal();
});

document.getElementById('btn-open-obj-pause').addEventListener('click', () => {
    pauseMenu.classList.add('hidden');
    openObjUploadModal();
});

document.getElementById('btn-pick-obj-file').addEventListener('click', (e) => {
    e.stopPropagation();
    objFileInput.click();
});

objDropzone.addEventListener('click', (e) => {
    e.stopPropagation();
    objFileInput.click();
});

objDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    objDropzone.classList.add('dragover');
});

objDropzone.addEventListener('dragleave', () => {
    objDropzone.classList.remove('dragover');
});

objDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    objDropzone.classList.remove('dragover');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        processObjFile(e.dataTransfer.files[0]);
    }
});

objFileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
        processObjFile(e.target.files[0]);
    }
});

document.getElementById('btn-close-obj-modal').addEventListener('click', () => closeObjUploadModal(true));
document.getElementById('btn-done-obj-modal').addEventListener('click', () => closeObjUploadModal(true));

// --- General Lighting Control Drawer (Tecla G) — Post-Processing / SAO locked (intensity = 0.00) ---
const postFxPanel = document.getElementById('postfx-panel');
const btnPostFx = document.getElementById('btn-postfx');
const pfxExposure = document.getElementById('pfx-exposure');
const pfxAmbient = document.getElementById('pfx-ambient');
const pfxHemi = document.getElementById('pfx-hemi');
const pfxDir = document.getElementById('pfx-dir');
const pfxAccent = document.getElementById('pfx-accent');
const pfxFog = document.getElementById('pfx-fog');

function applyPostFxSettings() {
    // Keep SAO Ambient Occlusion permanently disabled & locked at 0.00 intensity
    postFxState.saoEnabled = false;
    postFxState.saoIntensity = LOCKED_SAO_INTENSITY;
    if (saoPass && typeof THREE.SAOPass !== 'undefined') {
        saoPass.enabled = false;
        saoPass.params.output = THREE.SAOPass.OUTPUT.Default;
        saoPass.params.saoIntensity = LOCKED_SAO_INTENSITY;
    }
    applyEnvironmentAndSky();
}

function syncPostFxUI() {
    if (!postFxPanel) return;
    postFxPanel.querySelectorAll('.postfx-atmo-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.atmo === currentAtmosphere);
    });

    pfxExposure.value = renderer.toneMappingExposure;
    pfxAmbient.value = ambientLight.intensity;
    pfxHemi.value = hemiLight.intensity;
    pfxDir.value = dirLight.intensity;
    const accentInt = galleryAccentLights.length > 0 ? galleryAccentLights[0].intensity : 0;
    pfxAccent.value = accentInt;
    pfxFog.value = scene.fog ? scene.fog.density : 0;

    document.getElementById('val-exposure').textContent = renderer.toneMappingExposure.toFixed(2);
    document.getElementById('val-ambient').textContent = ambientLight.intensity.toFixed(2);
    document.getElementById('val-hemi').textContent = hemiLight.intensity.toFixed(2);
    document.getElementById('val-dir').textContent = dirLight.intensity.toFixed(2);
    document.getElementById('val-accent').textContent = accentInt.toFixed(2);
    document.getElementById('val-fog').textContent = (scene.fog ? scene.fog.density : 0).toFixed(4);
}

function openPostFxPanel() {
    if (isStartScreenOpen) return;
    isPostFxOpen = true;
    isPainting = false;
    previewMesh.visible = false;
    pauseMenu.classList.add('hidden');
    syncPostFxUI();
    postFxPanel.classList.remove('hidden');
    if (btnPostFx) btnPostFx.classList.add('active-on');
    if (controls.isLocked) controls.unlock();
}

function closePostFxPanel(relock = true) {
    isPostFxOpen = false;
    postFxPanel.classList.add('hidden');
    if (btnPostFx) btnPostFx.classList.remove('active-on');
    if (relock && !isEditMode && !isMapOpen && !isFrameModalOpen && !isObjModalOpen && !isStartScreenOpen) {
        controls.lock();
    }
}

if (postFxPanel) {
    postFxPanel.addEventListener('click', (e) => e.stopPropagation());
    postFxPanel.addEventListener('mousedown', (e) => e.stopPropagation());
    postFxPanel.addEventListener('wheel', (e) => e.stopPropagation());

    if (btnPostFx) {
        btnPostFx.addEventListener('click', (e) => {
            e.stopPropagation();
            if (isPostFxOpen) closePostFxPanel(true);
            else openPostFxPanel();
        });
    }

    const btnOpenPostFxPause = document.getElementById('btn-open-postfx-pause');
    if (btnOpenPostFxPause) {
        btnOpenPostFxPause.addEventListener('click', (e) => {
            e.stopPropagation();
            openPostFxPanel();
        });
    }

    document.getElementById('btn-close-postfx').addEventListener('click', () => closePostFxPanel(true));
    document.getElementById('btn-done-postfx').addEventListener('click', () => closePostFxPanel(true));

    document.getElementById('btn-reset-postfx').addEventListener('click', () => {
        Object.assign(postFxState, POSTFX_DEFAULTS);
        applyPostFxSettings();
        setAtmosphere(currentAtmosphere, true);
        syncPostFxUI();
        showToast('ILUMINACIÓN RESTABLECIDA');
    });

    postFxPanel.querySelectorAll('.postfx-atmo-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            setAtmosphere(btn.dataset.atmo, false);
        });
    });

    pfxExposure.addEventListener('input', () => {
        const v = parseFloat(pfxExposure.value);
        renderer.toneMappingExposure = v;
        document.getElementById('val-exposure').textContent = v.toFixed(2);
    });
    pfxAmbient.addEventListener('input', () => {
        const v = parseFloat(pfxAmbient.value);
        ambientLight.intensity = v;
        document.getElementById('val-ambient').textContent = v.toFixed(2);
    });
    pfxHemi.addEventListener('input', () => {
        const v = parseFloat(pfxHemi.value);
        hemiLight.intensity = v;
        document.getElementById('val-hemi').textContent = v.toFixed(2);
    });
    pfxDir.addEventListener('input', () => {
        const v = parseFloat(pfxDir.value);
        dirLight.intensity = v;
        document.getElementById('val-dir').textContent = v.toFixed(2);
    });
    pfxAccent.addEventListener('input', () => {
        const v = parseFloat(pfxAccent.value);
        galleryAccentLights.forEach(l => { l.intensity = v; });
        document.getElementById('val-accent').textContent = v.toFixed(2);
    });
    pfxFog.addEventListener('input', () => {
        const v = parseFloat(pfxFog.value);
        if (scene.fog) scene.fog.density = v;
        document.getElementById('val-fog').textContent = v.toFixed(4);
    });

    applyPostFxSettings();
    syncPostFxUI();
}

controls.addEventListener('lock', () => {
    pauseMenu.classList.add('hidden');
    startOverlay.classList.add('hidden');
    fullmapModal.classList.add('hidden');
    frameUploadModal.classList.add('hidden');
    objUploadModal.classList.add('hidden');
    if (postFxPanel) postFxPanel.classList.add('hidden');
    if (btnPostFx) btnPostFx.classList.remove('active-on');
    isStartScreenOpen = false;
    isMapOpen = false;
    isFrameModalOpen = false;
    isObjModalOpen = false;
    isPostFxOpen = false;
});

controls.addEventListener('unlock', () => {
    if (!isEditMode && !isMapOpen && !isFrameModalOpen && !isObjModalOpen && !isPostFxOpen && !isStartScreenOpen && !window.isChatting) {
        pauseMenu.classList.remove('hidden');
    }
});

document.addEventListener('click', (e) => {
    if (isPostFxOpen && (e.target.tagName === 'CANVAS' || e.target.id === 'gradient-overlay')) {
        closePostFxPanel(true);
        return;
    }
    if (!isEditMode && !isMapOpen && !isFrameModalOpen && !isObjModalOpen && !isPostFxOpen && !isStartScreenOpen && !window.isChatting && !controls.isLocked &&
        (e.target.tagName === 'CANVAS' || e.target.id === 'gradient-overlay')) {
        controls.lock();
    }
});

// Prevent browser right-click context menu on canvas
document.addEventListener('contextmenu', (e) => {
    if (e.target.tagName === 'CANVAS' || controls.isLocked) {
        e.preventDefault();
    }
});

// --- High-Resolution Sculptural 3D Organic Geometries ---
function normalizePlanarUVs(geo) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const spanX = Math.max(1e-5, bb.max.x - bb.min.x);
    const spanY = Math.max(1e-5, bb.max.y - bb.min.y);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    if (uv) {
        for (let i = 0; i < pos.count; i++) {
            const u = (pos.getX(i) - bb.min.x) / spanX;
            const v = (pos.getY(i) - bb.min.y) / spanY;
            uv.setXY(i, u, v);
        }
        uv.needsUpdate = true;
    }
    return geo;
}

// 1. FLOR: Volumetric 3D 5-petal sculpted organic blossom with soft cupping & petal ribs
function createSculptedFlowerGeometry() {
    const geo = new THREE.SphereGeometry(1, 128, 64);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const rho = Math.hypot(x, y);
        const theta = Math.atan2(y, x);
        const petalWave = 0.5 + 0.5 * Math.cos(5 * theta);
        const petalR = 0.52 + 0.48 * Math.pow(petalWave, 0.72);
        const rib = 1.0 + 0.2 * Math.pow(petalWave, 1.35) * Math.sin(Math.min(1, rho) * Math.PI);
        const centerDimple = 1.0 - 0.16 * Math.exp(-rho * rho * 9.0);
        const cup = 0.022 * Math.pow(rho, 2.1) * petalWave;

        const nx = x * petalR * 0.315;
        const ny = y * petalR * 0.315;
        const nz = z * 0.125 * rib * centerDimple + cup;
        pos.setXYZ(i, nx, ny, nz);
    }
    pos.needsUpdate = true;
    geo.center();
    geo.computeVertexNormals();
    return normalizePlanarUVs(geo);
}

// 2. HOJA / NUDO: Sculpted (2, 5) torus knot with organic variable thickness & subtle fluting
function createSculptedLeafKnotGeometry() {
    const radius = 0.2;
    const tube = 0.078;
    const tubularSegments = 220;
    const radialSegments = 40;
    const p = 2;
    const q = 5;
    const geo = new THREE.TorusKnotGeometry(radius, tube, tubularSegments, radialSegments, p, q);
    const pos = geo.attributes.position;
    const stride = radialSegments + 1;

    for (let i = 0; i <= tubularSegments; i++) {
        const u = (i / tubularSegments) * p * Math.PI * 2;
        const cu = Math.cos(u);
        const su = Math.sin(u);
        const quOverP = (q / p) * u;
        const cs = Math.cos(quOverP);
        const cx = radius * (2 + cs) * 0.5 * cu;
        const cy = radius * (2 + cs) * 0.5 * su;
        const cz = radius * Math.sin(quOverP) * 0.5;

        // C-infinity periodic breathing thickness around the closed knot
        const breath = 0.82 + 0.28 * Math.pow(0.5 + 0.5 * Math.cos(quOverP), 1.25);

        for (let j = 0; j <= radialSegments; j++) {
            const idx = i * stride + j;
            const v = (j / radialSegments) * Math.PI * 2;
            const flute = 1.0 + 0.075 * Math.cos(3 * v);
            const scale = breath * flute;

            const dx = pos.getX(idx) - cx;
            const dy = pos.getY(idx) - cy;
            const dz = pos.getZ(idx) - cz;
            pos.setXYZ(idx, cx + dx * scale, cy + dy * scale, cz + dz * scale);
        }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    return geo;
}

// 3. CORAZÓN: Smooth 3D inflated pillow-sculpted heart with soft cleft & tapered tip
function createSculptedHeartGeometry() {
    const geo = new THREE.SphereGeometry(1, 112, 64);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const rho = Math.hypot(x, y);
        const t = Math.atan2(x, y); // 0 at top cleft, +-PI at bottom tip

        const sinT = Math.sin(t);
        const hx = 15.2 * sinT * sinT * sinT + 1.1 * sinT;
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.2;

        const cleftSoften = 1.0 - 0.2 * Math.exp(-t * t * 3.8) * rho;
        const tipTaper = 1.0 - 0.14 * Math.exp(-Math.pow(Math.abs(t) - Math.PI, 2) * 3.0) * rho;

        const nx = rho * (hx / 51.0);
        const ny = rho * (hy / 51.0);
        const nz = z * 0.14 * cleftSoften * tipTaper;
        pos.setXYZ(i, nx, ny, nz);
    }
    pos.needsUpdate = true;
    geo.center();
    geo.computeVertexNormals();
    return normalizePlanarUVs(geo);
}

// 4. ESTRELLA: Biconvex 6-pointed sculptural 3D star with smooth axial ridges along each arm
function createSculptedStarGeometry() {
    const geo = new THREE.SphereGeometry(1, 144, 64);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const rho = Math.hypot(x, y);
        const theta = Math.atan2(y, x);
        const spike = Math.pow(0.5 + 0.5 * Math.cos(6 * theta), 1.85);
        const rStar = 0.13 + 0.215 * spike;
        const ridge = 1.0 + 0.3 * spike * Math.sin(Math.min(1, rho) * Math.PI);

        const nx = x * rStar;
        const ny = y * rStar;
        const nz = z * 0.125 * ridge;
        pos.setXYZ(i, nx, ny, nz);
    }
    pos.needsUpdate = true;
    geo.center();
    geo.computeVertexNormals();
    return normalizePlanarUVs(geo);
}

// 5. BARRA: Architectural sculpted capsule with smooth hemispherical caps & subtle entasis
function createSculptedStickGeometry() {
    const pts = [];
    const capR = 0.046;
    const midR = 0.056;
    const halfLen = 0.5;
    const bodyHalf = halfLen - capR;
    const capSteps = 10;
    const bodySteps = 14;

    // Lower hemisphere (-halfLen .. -bodyHalf)
    for (let i = 0; i <= capSteps; i++) {
        const a = -Math.PI / 2 + (i / capSteps) * (Math.PI / 2);
        const r = Math.max(0.0001, Math.cos(a) * capR);
        const y = -bodyHalf + Math.sin(a) * capR;
        pts.push(new THREE.Vector2(r, y));
    }
    // Gently swelling entasis shaft (-bodyHalf .. +bodyHalf)
    for (let i = 1; i < bodySteps; i++) {
        const t = i / bodySteps;
        const y = -bodyHalf + t * (bodyHalf * 2);
        const entasis = Math.sin(t * Math.PI);
        const r = capR + (midR - capR) * Math.pow(entasis, 0.85);
        pts.push(new THREE.Vector2(r, y));
    }
    // Upper hemisphere (+bodyHalf .. +halfLen)
    for (let i = 0; i <= capSteps; i++) {
        const a = (i / capSteps) * (Math.PI / 2);
        const r = Math.max(0.0001, Math.cos(a) * capR);
        const y = bodyHalf + Math.sin(a) * capR;
        pts.push(new THREE.Vector2(r, y));
    }

    const geo = new THREE.LatheGeometry(pts, 36);
    geo.rotateZ(Math.PI / 2);
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    return geo;
}

const flowerGeo = createSculptedFlowerGeometry();
const leafGeo = createSculptedLeafKnotGeometry();
const sphereGeo = new THREE.SphereGeometry(0.3, 72, 56);
sphereGeo.computeBoundingBox();
const heartGeo = createSculptedHeartGeometry();
const starGeo = createSculptedStarGeometry();
const stickGeo = createSculptedStickGeometry();

const sprayGeo = new THREE.PlaneGeometry(1, 1);
sprayGeo.rotateX(-Math.PI / 2);
sprayGeo.computeBoundingBox();

const BUILTIN_HEAD_ID = 'builtin_giant_head';

const geometries = {
    flower: flowerGeo,
    leaf: leafGeo,
    sphere: sphereGeo,
    heart: heartGeo,
    star: starGeo,
    stick: stickGeo,
    spray: sprayGeo,
    [BUILTIN_HEAD_ID]: sphereGeo
};
SHAPE_LABELS[BUILTIN_HEAD_ID] = 'CABEZA GIGANTE';

// --- Procedural Textures ---
// Horizontally Mirrored Seamless Gradient Texture (zero seam at u=0/1 and u=0.5 on spheres & 3D sculptures)
function getGradientTexture() {
    const w = 512, h = 512, halfW = 256;
    const halfCanvas = document.createElement('canvas');
    halfCanvas.width = halfW;
    halfCanvas.height = h;
    const hctx = halfCanvas.getContext('2d');
    const grad = hctx.createLinearGradient(0, 0, halfW, h);
    grad.addColorStop(0, '#e62e5c');
    grad.addColorStop(0.36, '#ff4d79');
    grad.addColorStop(0.7, '#ff7e5f');
    grad.addColorStop(1, '#ffc371');
    hctx.fillStyle = grad;
    hctx.fillRect(0, 0, halfW, h);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    // Left half normal
    ctx.drawImage(halfCanvas, 0, 0);
    // Right half horizontally mirrored so left/right edges meet seamlessly with zero cut
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(halfCanvas, 0, 0);
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
}
const gradientTexture = getGradientTexture();

function getBrushTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, 128, 128);
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'white');
    grad.addColorStop(0.3, 'rgba(255, 255, 255, 0.5)');
    grad.addColorStop(1, 'black');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
}
const brushTexture = getBrushTexture();

// --- Global Brush State ---
let brushSize = 1.0;
let brushOpacity = 1.0;
let isPainting = false;
let hasLastPaintPos = false;
let lastPaintPos = new THREE.Vector3();

function paintObjectWithSpray(obj) {
    if (!obj || obj.userData.type === 'spray') return;
    if (obj.userData.color === currentColor) return;
    const before = serializeMesh(obj);
    obj.userData.color = currentColor;
    applyColorToMaterial(obj.material, currentColor);
    emitObjectEdit(obj);
    pushUndo({ kind: 'edit', snapshot: before });
    const colorObj = COLOR_OPTIONS.find(c => c.value === currentColor);
    const label = SHAPE_LABELS[obj.userData.type] || obj.userData.type;
    playUiTone(587.33, 0.09, 0.045, 'sine');
    showToast(`${label} PINTADA: ${colorObj ? colorObj.name : currentColor}`);
}

// --- Materials ---
function getArtMaterial(colorHex, isSpray = false, opacity = 1.0) {
    const isGradient = colorHex === 'gradient';
    if (isSpray) {
        return new THREE.MeshBasicMaterial({
            color: isGradient ? 0xffffff : colorHex,
            map: isGradient ? gradientTexture : null,
            alphaMap: brushTexture,
            transparent: true,
            opacity: opacity,
            depthWrite: false,
            alphaTest: 0.01
        });
    }
    return new THREE.MeshPhysicalMaterial({
        color: isGradient ? 0xffffff : colorHex,
        map: isGradient ? gradientTexture : null,
        metalness: 0.08,
        roughness: 0.36,
        clearcoat: 0.45,
        clearcoatRoughness: 0.24,
        envMapIntensity: 0.85
    });
}

// Placement Ghost Preview
const previewMaterial = getArtMaterial(currentColor);
previewMaterial.transparent = true;
previewMaterial.opacity = 0.55;
const previewMesh = new THREE.Mesh(geometries[currentShapeType], previewMaterial);
scene.add(previewMesh);
previewMesh.visible = false;

// 3D Selection / Hover Highlight BoxHelper
let selectionBoxHelper = null;
function setHighlightedObject(mesh, colorHex = 0xe62e5c) {
    if (selectionBoxHelper) {
        scene.remove(selectionBoxHelper);
        if (selectionBoxHelper.geometry) selectionBoxHelper.geometry.dispose();
        if (selectionBoxHelper.material) selectionBoxHelper.material.dispose();
        selectionBoxHelper = null;
    }
    if (mesh) {
        selectionBoxHelper = new THREE.BoxHelper(mesh, colorHex);
        scene.add(selectionBoxHelper);
    }
}

// --- Network Serialization Helper (Top-level, fixed scope) ---
function serializeMesh(mesh) {
    return {
        id: mesh.userData.id,
        type: mesh.userData.type,
        color: mesh.userData.color,
        scale: mesh.userData.targetScale,
        px: mesh.userData.basePosition.x,
        py: mesh.userData.basePosition.y,
        pz: mesh.userData.basePosition.z,
        rx: mesh.userData.baseRotation.x,
        ry: mesh.userData.baseRotation.y,
        rz: mesh.userData.baseRotation.z,
        nx: mesh.userData.normal.x,
        ny: mesh.userData.normal.y,
        nz: mesh.userData.normal.z,
        ox: mesh.userData.posOffset.x,
        oy: mesh.userData.posOffset.y,
        oz: mesh.userData.posOffset.z,
        op: mesh.userData.opacity
    };
}

function emitObjectEdit(mesh) {
    if (window.socket && window.isGameInitialized && mesh && mesh.userData && mesh.userData.id) {
        window.socket.emit('edit_object', serializeMesh(mesh));
    }
}

// --- Raycaster ---
const raycaster = new THREE.Raycaster();
const center = new THREE.Vector2(0, 0);
const mouse = new THREE.Vector2();

function placeShape(point, normal, type = currentShapeType, color = currentColor, scale = 1, rotation = null, initialOffset = null, opacity = 1.0, isRemote = false, remoteId = null) {
    const geo = geometries[type] || geometries.flower;
    const isSpray = type === 'spray';
    const mat = getArtMaterial(color, isSpray, isSpray ? opacity : 1.0);
    if (type === BUILTIN_HEAD_ID) {
        mat.side = THREE.DoubleSide;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(point);

    if (initialOffset) mesh.position.add(initialOffset);

    const up = new THREE.Vector3(0, 1, 0);
    const safeNormal = normal ? normal.clone().normalize() : up.clone();
    mesh.quaternion.setFromUnitVectors(up, safeNormal);

    if (rotation) {
        mesh.rotation.copy(rotation);
    } else if (isSpray) {
        mesh.rotateY(Math.random() * Math.PI * 2);
    } else {
        mesh.rotateY(previewYawOffset);
    }

    mesh.castShadow = !isSpray;
    mesh.receiveShadow = !isSpray;
    mesh.scale.set(isSpray ? scale : 0.01, isSpray ? scale : 0.01, isSpray ? scale : 0.01);

    const bb = geo.boundingBox;
    const offsetDist = isSpray ? 0.02 : (-bb.min.y * scale);
    mesh.position.addScaledVector(safeNormal, offsetDist);

    const id = remoteId || Math.random().toString(36).substr(2, 9);

    mesh.userData = {
        id: id,
        type: type,
        color: color,
        targetScale: scale,
        animOffset: Math.random() * Math.PI * 2,
        basePosition: mesh.position.clone(),
        baseRotation: mesh.rotation.clone(),
        normal: safeNormal.clone(),
        posOffset: new THREE.Vector3(0, 0, 0),
        opacity: opacity
    };

    scene.add(mesh);
    placedObjects.push(mesh);
    updateObjectCount();

    if (!isRemote && window.socket && window.isGameInitialized) {
        window.socket.emit('add_object', serializeMesh(mesh));
    }

    return mesh;
}

function removeShape(mesh, isRemote = false) {
    if (!mesh) return;
    scene.remove(mesh);
    const idx = placedObjects.indexOf(mesh);
    if (idx !== -1) placedObjects.splice(idx, 1);
    updateObjectCount();

    if (hoveredObject === mesh) {
        hoveredObject = null;
        crosshairDOM.classList.remove('active');
        targetLabelDOM.classList.add('hidden');
        if (!isEditMode) setHighlightedObject(null);
    }
    if (editingObject === mesh) {
        closeEditMode(false);
    }

    if (!isRemote && window.socket && mesh.userData && mesh.userData.id && window.isGameInitialized) {
        window.socket.emit('remove_object', mesh.userData.id);
    }
}

function updateObjectCount() {
    const el = document.getElementById('object-count');
    if (el) el.innerText = placedObjects.length.toString().padStart(3, '0');
}

// --- Undo System (Ctrl+Z) ---
function pushUndo(entry) {
    undoStack.push(entry);
    if (undoStack.length > 40) undoStack.shift();
}

function performUndo() {
    const action = undoStack.pop();
    if (!action) {
        showToast('NADA QUE DESHACER');
        return;
    }

    if (action.kind === 'place') {
        const mesh = placedObjects.find(m => m.userData.id === action.id);
        if (mesh) removeShape(mesh, false);
        showToast('DESHACER: OBJETO RETIRADO');
    } else if (action.kind === 'delete') {
        const s = action.snapshot;
        const restored = placeShape(
            new THREE.Vector3(s.px, s.py, s.pz),
            new THREE.Vector3(s.nx, s.ny, s.nz),
            s.type, s.color, s.scale,
            new THREE.Euler(s.rx, s.ry, s.rz),
            null, s.op, false, s.id
        );
        // Restore exact basePosition without double normal offset
        restored.userData.basePosition.set(s.px, s.py, s.pz);
        restored.userData.posOffset.set(s.ox, s.oy, s.oz);
        restored.position.set(s.px + s.ox, s.py + s.oy, s.pz + s.oz);
        emitObjectEdit(restored);
        showToast('DESHACER: OBJETO RESTAURADO');
    } else if (action.kind === 'edit') {
        const s = action.snapshot;
        const mesh = placedObjects.find(m => m.userData.id === s.id);
        if (mesh) {
            applySnapshotToMesh(mesh, s);
            emitObjectEdit(mesh);
            if (editingObject === mesh) syncEditPanelFromObject(mesh);
            showToast('DESHACER: EDICIÓN REVERTIDA');
        }
    }
}

function applySnapshotToMesh(mesh, s) {
    mesh.userData.color = s.color;
    mesh.userData.targetScale = s.scale;
    mesh.userData.basePosition.set(s.px, s.py, s.pz);
    mesh.userData.baseRotation.set(s.rx, s.ry, s.rz);
    mesh.rotation.set(s.rx, s.ry, s.rz);
    mesh.userData.normal.set(s.nx, s.ny, s.nz);
    mesh.userData.posOffset.set(s.ox, s.oy, s.oz);
    mesh.userData.opacity = s.op;
    applyColorToMaterial(mesh.material, s.color);
}

function applyColorToMaterial(mat, colorHex) {
    if (!mat) return;
    const isGrad = colorHex === 'gradient';
    const colorVal = isGrad ? 0xffffff : parseInt(colorHex.replace('#', '0x'), 16);
    mat.color.setHex(colorVal);
    mat.map = isGrad ? gradientTexture : null;
    mat.needsUpdate = true;
}

// --- Edit Mode Flow ---
function radToDegLabel(rad) {
    const deg = Math.round((((rad * 180) / Math.PI) % 360 + 360) % 360);
    return `${deg}°`;
}

function syncEditPanelFromObject(obj) {
    if (!obj) return;
    const label = SHAPE_LABELS[obj.userData.type] || obj.userData.type.toUpperCase();
    document.getElementById('edit-object-title').textContent = `EDITAR: ${label}`;

    const scale = obj.userData.targetScale;
    document.getElementById('scale-slider').value = scale;
    document.getElementById('scale-val').textContent = `${scale.toFixed(1)}x`;

    ['x', 'y', 'z'].forEach(axis => {
        const rot = ((obj.userData.baseRotation[axis] % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        document.getElementById(`rot-${axis}-slider`).value = rot;
        document.getElementById(`rot-${axis}-val`).textContent = radToDegLabel(rot);

        const pos = obj.userData.posOffset[axis];
        document.getElementById(`pos-${axis}-slider`).value = pos;
        document.getElementById(`pos-${axis}-val`).textContent = pos.toFixed(1);
    });

    syncActiveColorSwatches(obj.userData.color, '#edit-color-palette');
}

function openEditMode(obj) {
    if (!obj) return;
    editingObject = obj;
    editStartSnapshot = serializeMesh(obj);
    isEditMode = true;
    isPainting = false;
    previewMesh.visible = false;
    targetLabelDOM.classList.add('hidden');
    crosshairDOM.classList.remove('active');

    editPanel.classList.remove('hidden');
    syncEditPanelFromObject(obj);
    setHighlightedObject(obj, 0xe62e5c);

    if (controls.isLocked) controls.unlock();
    updateActionHint();
}

function closeEditMode(relock = true) {
    if (editingObject && editStartSnapshot) {
        const now = serializeMesh(editingObject);
        if (JSON.stringify(now) !== JSON.stringify(editStartSnapshot)) {
            pushUndo({ kind: 'edit', snapshot: editStartSnapshot });
        }
    }
    editingObject = null;
    editStartSnapshot = null;
    isEditMode = false;
    isDragging = false;
    editPanel.classList.add('hidden');
    setHighlightedObject(null);
    updateActionHint();
    if (relock && !isMapOpen && !isStartScreenOpen) {
        controls.lock();
    }
}

// --- Color Sync Helper ---
function syncActiveColorSwatches(colorValue, containerSelector = '.color-palette') {
    document.querySelectorAll(`${containerSelector} .color-swatch`).forEach(sw => {
        sw.classList.toggle('active', sw.getAttribute('data-color') === colorValue);
    });
}

function selectColor(colorValue, notify = false) {
    currentColor = colorValue;
    syncActiveColorSwatches(colorValue, '#hud-color-palette');
    applyColorToMaterial(previewMesh.material, colorValue);

    if (editingObject) {
        applyColorToMaterial(editingObject.material, colorValue);
        editingObject.userData.color = colorValue;
        syncActiveColorSwatches(colorValue, '#edit-color-palette');
        emitObjectEdit(editingObject);
    }

    if (notify) {
        const found = COLOR_OPTIONS.find(c => c.value === colorValue);
        if (found) showToast(`COLOR: ${found.name}`);
    }
}

function cycleColor() {
    const idx = COLOR_OPTIONS.findIndex(c => c.value === currentColor);
    const next = COLOR_OPTIONS[(idx + 1) % COLOR_OPTIONS.length];
    selectColor(next.value, true);
}

// --- Hotbar Shape Selection ---
const SHAPE_ORDER = ['flower', 'leaf', 'sphere', 'heart', 'star', 'stick', 'spray', 'custom_obj'];

function setShapeByIndex(index, openModalIfEmpty = false) {
    const wrapped = ((index % SHAPE_ORDER.length) + SHAPE_ORDER.length) % SHAPE_ORDER.length;
    const items = document.querySelectorAll('.hotbar-item');
    if (items[wrapped]) {
        items.forEach(el => el.classList.remove('active'));
        items[wrapped].classList.add('active');
        const slotShape = items[wrapped].getAttribute('data-shape');

        if (slotShape === 'custom_obj') {
            if (activeCustomModelId && geometries[activeCustomModelId]) {
                currentShapeType = activeCustomModelId;
                previewMesh.geometry = geometries[currentShapeType];
            } else {
                currentShapeType = 'custom_obj';
                previewMesh.visible = false;
                if (openModalIfEmpty) {
                    openObjUploadModal();
                } else {
                    showToast('SIN MODELO .OBJ · PULSA [U] PARA SUBIR UNO');
                }
            }
        } else {
            currentShapeType = slotShape;
            previewMesh.geometry = geometries[currentShapeType];
        }

        const isSpray = currentShapeType === 'spray';
        const newMat = getArtMaterial(currentColor, isSpray, isSpray ? brushOpacity * 0.55 : 0.55);
        newMat.transparent = true;
        if (!isSpray) newMat.opacity = 0.55;
        previewMesh.material = newMat;

        document.getElementById('brush-hud').classList.toggle('hidden', !isSpray);
        if (hoveredObject) {
            const label = SHAPE_LABELS[hoveredObject.userData.type] || hoveredObject.userData.type;
            targetLabelDOM.textContent = isSpray
                ? `${label} · [CLIC IZQ] PINTAR · [E] EDITAR · [CLIC DER] BORRAR`
                : `${label} · [CLIC IZQ] EDITAR · [CLIC DER] BORRAR`;
        }
        updateActionHint();
    }
}

document.querySelectorAll('.hotbar-item').forEach((item, index) => {
    item.addEventListener('click', (e) => {
        e.stopPropagation();
        setShapeByIndex(index, true);
    });
});

document.querySelectorAll('.color-swatch').forEach(swatch => {
    swatch.addEventListener('click', (e) => {
        e.stopPropagation();
        const colorVal = e.currentTarget.getAttribute('data-color');
        selectColor(colorVal, true);
    });
});

// --- Edit Panel Listeners ---
document.getElementById('btn-close-edit').addEventListener('click', (e) => {
    e.stopPropagation();
    closeEditMode(true);
});

document.getElementById('btn-delete').addEventListener('click', (e) => {
    e.stopPropagation();
    if (editingObject) {
        const snapshot = serializeMesh(editingObject);
        const objToDelete = editingObject;
        closeEditMode(true);
        removeShape(objToDelete, false);
        pushUndo({ kind: 'delete', snapshot });
        showToast('OBJETO ELIMINADO · CTRL+Z PARA DESHACER');
    }
});

document.getElementById('btn-reset-transform').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!editingObject) return;
    editingObject.userData.targetScale = 1.0;
    editingObject.userData.baseRotation.set(0, 0, 0);
    editingObject.rotation.set(0, 0, 0);
    editingObject.userData.posOffset.set(0, 0, 0);
    syncEditPanelFromObject(editingObject);
    emitObjectEdit(editingObject);
    showToast('TRANSFORMACIÓN RESTAURADA');
});

document.getElementById('btn-duplicate').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!editingObject) return;
    const newObj = placeShape(
        editingObject.userData.basePosition,
        editingObject.userData.normal,
        editingObject.userData.type,
        editingObject.userData.color,
        editingObject.userData.targetScale,
        editingObject.rotation,
        new THREE.Vector3(0.6, 0, 0.6),
        editingObject.userData.opacity
    );
    pushUndo({ kind: 'place', id: newObj.userData.id });
    openEditMode(newObj);
    showToast('OBJETO DUPLICADO');
});

document.getElementById('scale-slider').addEventListener('input', (e) => {
    if (!editingObject) return;
    const val = parseFloat(e.target.value);
    editingObject.userData.targetScale = val;
    document.getElementById('scale-val').textContent = `${val.toFixed(1)}x`;
    emitObjectEdit(editingObject);
});

['x', 'y', 'z'].forEach(axis => {
    document.getElementById(`rot-${axis}-slider`).addEventListener('input', (e) => {
        if (!editingObject) return;
        const val = parseFloat(e.target.value);
        editingObject.rotation[axis] = val;
        editingObject.userData.baseRotation[axis] = val;
        document.getElementById(`rot-${axis}-val`).textContent = radToDegLabel(val);
        emitObjectEdit(editingObject);
    });
    document.getElementById(`pos-${axis}-slider`).addEventListener('input', (e) => {
        if (!editingObject) return;
        const val = parseFloat(e.target.value);
        editingObject.userData.posOffset[axis] = val;
        document.getElementById(`pos-${axis}-val`).textContent = val.toFixed(1);
        emitObjectEdit(editingObject);
    });
});

// --- Mouse Interaction (Drag in Edit Mode, Vertical Drag, Switch Selection, Place, Paint, Delete) ---
let isVerticalDragging = false;
let lastDragClientY = 0;

document.addEventListener('mousemove', (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

    if (isEditMode && isDragging && editingObject) {
        if (isVerticalDragging || e.shiftKey) {
            const dy = (lastDragClientY - e.clientY) * 0.025;
            lastDragClientY = e.clientY;
            editingObject.userData.basePosition.y = Math.max(0.2, Math.min(18, editingObject.userData.basePosition.y + dy));
            syncEditPanelFromObject(editingObject);
            return;
        }
        lastDragClientY = e.clientY;

        raycaster.far = 60;
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(placeableSurfaces, false);
        if (intersects.length > 0) {
            const hit = intersects[0];
            const bb = editingObject.geometry.boundingBox;
            const isSpray = editingObject.userData.type === 'spray';
            const offsetDist = isSpray ? 0.02 : (-bb.min.y * editingObject.userData.targetScale);
            const newPos = hit.point.clone().addScaledVector(hit.face.normal, offsetDist);

            editingObject.userData.basePosition.copy(newPos);
            editingObject.userData.posOffset.set(0, 0, 0);
            editingObject.userData.normal.copy(hit.face.normal);

            const up = new THREE.Vector3(0, 1, 0);
            editingObject.quaternion.setFromUnitVectors(up, hit.face.normal);
            editingObject.userData.baseRotation.copy(editingObject.rotation);

            syncEditPanelFromObject(editingObject);
        }
    }
});

document.addEventListener('mousedown', (e) => {
    if (isEditMode) {
        if (e.target.tagName === 'CANVAS' || e.target.id === 'gradient-overlay') {
            mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
            mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
            lastDragClientY = e.clientY;
            // Right-button drag anywhere on canvas smoothly lifts/lowers the selected object
            if (e.button === 2 && editingObject) {
                isDragging = true;
                isVerticalDragging = true;
                return;
            }
            if (e.button !== 0) return;

            raycaster.far = 60;
            raycaster.setFromCamera(mouse, camera);
            if (editingObject) {
                const hitCurrent = raycaster.intersectObject(editingObject);
                if (hitCurrent.length > 0) {
                    isDragging = true;
                    isVerticalDragging = e.shiftKey;
                    return;
                }
            }
            // Allow clicking any other object to switch selection smoothly
            const hitOthers = raycaster.intersectObjects(placedObjects, false);
            if (hitOthers.length > 0) {
                const picked = hitOthers[0].object;
                if (picked !== editingObject) {
                    // Save previous edit undo snapshot before switching
                    if (editingObject && editStartSnapshot) {
                        const prevNow = serializeMesh(editingObject);
                        if (JSON.stringify(prevNow) !== JSON.stringify(editStartSnapshot)) {
                            pushUndo({ kind: 'edit', snapshot: editStartSnapshot });
                        }
                    }
                    openEditMode(picked);
                    showToast(`SELECCIONADO: ${SHAPE_LABELS[picked.userData.type] || picked.userData.type}`);
                }
                return;
            }
            // Clicking outside any object deselects cleanly
            closeEditMode(true);
        }
        return;
    }

    if (!controls.isLocked) return;

    if (isSitting) return;

    if (e.button === 0) {
        if (hoveredBench && !hoveredObject) {
            sitOnBench(hoveredBench);
            return;
        }
        if (hoveredFrame && !hoveredObject) {
            openFrameUploadModal(hoveredFrame);
            return;
        }
        if (currentShapeType === 'spray') {
            isPainting = true;
            if (hoveredObject) {
                hasLastPaintPos = false;
                paintObjectWithSpray(hoveredObject);
            } else if (previewMesh.visible) {
                const splat = placeShape(previewMesh.position, previewMesh.userData.normal, 'spray', currentColor, brushSize, null, null, brushOpacity);
                pushUndo({ kind: 'place', id: splat.userData.id });
                lastPaintPos.copy(previewMesh.position);
                hasLastPaintPos = true;
            }
        } else if (hoveredObject) {
            openEditMode(hoveredObject);
        } else if (previewMesh.visible) {
            const placed = placeShape(previewMesh.position, previewMesh.userData.normal);
            pushUndo({ kind: 'place', id: placed.userData.id });
            playUiTone(440, 0.1, 0.05, 'triangle');
        }
    } else if (e.button === 2) {
        if (hoveredObject) {
            const snapshot = serializeMesh(hoveredObject);
            removeShape(hoveredObject, false);
            pushUndo({ kind: 'delete', snapshot });
            showToast('OBJETO ELIMINADO · CTRL+Z PARA DESHACER');
        } else if (hoveredFrame && hoveredFrame.userData.hasImage) {
            applyImageToFrame(hoveredFrame.userData.frameId, null, true);
            showToast('IMAGEN DEL CUADRO ELIMINADA');
        }
    }
});

document.addEventListener('mouseup', () => {
    if (isDragging && editingObject) {
        emitObjectEdit(editingObject);
    }
    isDragging = false;
    isVerticalDragging = false;
    isPainting = false;
    hasLastPaintPos = false;
});

// --- System Menu Buttons ---
const saveStatus = document.getElementById('save-status');
function showSaveStatus(msg) {
    saveStatus.innerText = msg;
    setTimeout(() => { saveStatus.innerText = ''; }, 2200);
}

document.getElementById('btn-save').addEventListener('click', () => {
    const data = placedObjects.map(serializeMesh);
    if (window.socket) window.socket.emit('save_preset', data);
    showSaveStatus("GUARDANDO EN EL SERVIDOR...");
    showToast("INSTALACIÓN GUARDADA");
});

document.getElementById('btn-load').addEventListener('click', () => {
    showSaveStatus("CARGADO DEL SERVIDOR");
    controls.lock();
});

document.getElementById('btn-reset').addEventListener('click', () => {
    [...placedObjects].forEach(obj => removeShape(obj, true));
    initPreplacedArt();
    if (window.socket) {
        window.socket.emit('reset_space', placedObjects.map(serializeMesh));
    }
    showSaveStatus("GALERÍA RESTAURADA");
    showToast("ESCULTURAS RESTAURADAS");
    controls.lock();
});

// --- Contextual Action Hint ---
function updateActionHint() {
    if (!actionHintDOM) return;
    if (isSitting && sittingBench) {
        actionHintDOM.innerHTML = `<span>CONTEMPLANDO: ${sittingBench.label}</span><span><kbd>WASD / ESPACIO / E</kbd> LEVANTARSE</span><span><kbd>H</kbd> OCULTAR HUD</span><span><kbd>P</kbd> FOTO</span>`;
        return;
    }
    if (isEditMode) {
        actionHintDOM.innerHTML = '<span><kbd>ARRASTRAR / WASD</kbd> MOVER</span><span><kbd>RUEDA / + −</kbd> ESCALAR</span><span><kbd>ESPACIO / CTRL</kbd> ALTURA</span><span><kbd>Q / R</kbd> ROTAR</span><span><kbd>CLIC AFUERA / ESC</kbd> DESELECCIONAR</span>';
        return;
    }
    if (isFlyMode && !hoveredObject && !hoveredFrame && !hoveredBench) {
        actionHintDOM.innerHTML = '<span><kbd>WASD</kbd> VOLAR HACIA DONDE MIRAS</span><span><kbd>ESPACIO</kbd> SUBIR</span><span><kbd>CTRL / Q</kbd> BAJAR</span><span><kbd>SHIFT</kbd> RÁPIDO</span><span><kbd>F / 2×ESPACIO</kbd> SALIR</span>';
        return;
    }
    if (hoveredBench) {
        actionHintDOM.innerHTML = `<span><kbd>CLIC IZQ / E</kbd> SENTARSE A OBSERVAR (${hoveredBench.userData.label})</span>`;
        return;
    }
    if (hoveredObject) {
        const name = SHAPE_LABELS[hoveredObject.userData.type] || hoveredObject.userData.type;
        if (currentShapeType === 'spray') {
            actionHintDOM.innerHTML = `<span><kbd>CLIC IZQ</kbd> PINTAR ${name}</span><span><kbd>E</kbd> EDITAR</span><span><kbd>CLIC DER</kbd> ELIMINAR</span><span><kbd>RUEDA</kbd> FORMA</span>`;
        } else {
            actionHintDOM.innerHTML = `<span><kbd>CLIC IZQ / E</kbd> EDITAR ${name}</span><span><kbd>CLIC DER</kbd> ELIMINAR</span><span><kbd>CTRL+Z</kbd> DESHACER</span>`;
        }
    } else if (hoveredFrame) {
        const num = String(hoveredFrame.userData.frameNumber).padStart(2, '0');
        actionHintDOM.innerHTML = hoveredFrame.userData.hasImage
            ? `<span><kbd>CLIC IZQ</kbd> CAMBIAR IMAGEN CUADRO #${num}</span><span><kbd>CLIC DER</kbd> QUITAR IMAGEN</span>`
            : `<span><kbd>CLIC IZQ</kbd> SUBIR IMAGEN JPG / PNG AL CUADRO #${num}</span>`;
    } else if (currentShapeType === 'custom_obj') {
        actionHintDOM.innerHTML = '<span><kbd>U</kbd> SUBIR MODELO 3D (.OBJ)</span><span><kbd>1–7 / RUEDA</kbd> OTRAS FORMAS</span>';
    } else if (currentShapeType === 'spray') {
        actionHintDOM.innerHTML = '<span><kbd>MANTENER CLIC</kbd> PINTAR</span><span><kbd>C</kbd> COLOR</span><span><kbd>RUEDA</kbd> CAMBIAR FORMA</span><span><kbd>M</kbd> MAPA</span>';
    } else if (previewMesh.visible) {
        const name = SHAPE_LABELS[currentShapeType] || currentShapeType;
        actionHintDOM.innerHTML = `<span><kbd>CLIC IZQ</kbd> COLOCAR ${name}</span><span><kbd>R</kbd> ROTAR</span><span><kbd>C</kbd> COLOR</span><span><kbd>M</kbd> MAPA</span>`;
    } else {
        actionHintDOM.innerHTML = '<span>ACÉRCATE A UNA SUPERFICIE</span><span><kbd>SHIFT</kbd> CORRER</span><span><kbd>F</kbd> VOLAR</span><span><kbd>M</kbd> MAPA</span>';
    }
}

// --- Movement & Keyboard Shortcuts ---
const velocity = new THREE.Vector3();
const flyVelocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const _flyForward = new THREE.Vector3();
const _flyRight = new THREE.Vector3();
const _flyDesired = new THREE.Vector3();
let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false;
let isSprinting = false, isRunToggle = false, moveUp = false, moveDown = false;
let lastSpaceTapTime = 0;

const btnRun = document.getElementById('btn-run');
const runLabelDOM = document.getElementById('run-label');

function updateRunHUD() {
    const active = isSprinting || isRunToggle;
    if (btnRun) btnRun.classList.toggle('active-on', active);
    if (runLabelDOM) runLabelDOM.textContent = isRunToggle ? 'CORRER ON' : (isSprinting ? 'CORRIENDO' : 'CORRER');
}

function toggleRunMode() {
    isRunToggle = !isRunToggle;
    updateRunHUD();
    showToast(isRunToggle ? 'MODO CORRER ACTIVADO (SHIFT / CAPSLOCK)' : 'MODO CAMINAR ACTIVADO');
    playUiTone(isRunToggle ? 587.33 : 440.0, 0.1, 0.035, 'sine');
}

if (btnRun) {
    btnRun.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleRunMode();
    });
}

function resetMovementKeys() {
    moveForward = moveBackward = moveLeft = moveRight = isSprinting = moveUp = moveDown = false;
    updateRunHUD();
}

function setFlyMode(enabled) {
    if (isFlyMode === enabled) return;
    if (enabled && isSitting) standUpFromBench(true);
    isFlyMode = enabled;
    velocity.set(0, 0, 0);
    flyVelocity.set(0, 0, 0);
    if (enabled) {
        const playerObj = controls.getObject();
        if (playerObj.position.y < 2.35) {
            flyVelocity.y = 5.4; // Gentle immediate liftoff feel
        }
        playUiTone(523.25, 0.14, 0.04, 'sine');
    } else {
        moveUp = false;
        moveDown = false;
        playUiTone(392.0, 0.12, 0.04, 'sine');
    }
    if (flyIndicatorDOM) flyIndicatorDOM.classList.toggle('hidden', !isFlyMode);
    updateActionHint();
    showToast(isFlyMode ? 'MODO VUELO · MIRA Y AVANZA · ESPACIO ↑ · CTRL/Q ↓ · SHIFT RÁPIDO' : 'MODO CAMINAR ACTIVADO');
}

document.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'text') return;
    const key = e.key.toLowerCase();

    // Undo (Ctrl+Z)
    if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        performUndo();
        return;
    }

    // Close Post-FX Drawer, Full Map, Frame Upload Modal, OBJ Modal, or Edit Mode with Escape
    if (e.key === 'Escape') {
        if (isPostFxOpen) {
            e.preventDefault();
            closePostFxPanel(true);
            return;
        }
        if (isObjModalOpen) {
            e.preventDefault();
            closeObjUploadModal(true);
            return;
        }
        if (isFrameModalOpen) {
            e.preventDefault();
            closeFrameUploadModal(true);
            return;
        }
        if (isMapOpen) {
            e.preventDefault();
            closeFullMap(true);
            return;
        }
        if (isEditMode) {
            e.preventDefault();
            closeEditMode(true);
            return;
        }
    }

    if (isFrameModalOpen || isObjModalOpen) return;

    // Toggle Post-Processing & Lighting Drawer (G)
    if (key === 'g' && !isStartScreenOpen && !isMapOpen && !isEditMode) {
        e.preventDefault();
        if (isPostFxOpen) closePostFxPanel(true);
        else openPostFxPanel();
        return;
    }

    if (isPostFxOpen) return;

    // Toggle Atmosphere (L)
    if (key === 'l' && !isStartScreenOpen && !isMapOpen && !isEditMode) {
        e.preventDefault();
        cycleAtmosphere();
        return;
    }

    // Toggle Ambient Soundscape (V)
    if (key === 'v' && !isStartScreenOpen && !isMapOpen) {
        e.preventDefault();
        toggleSound();
        return;
    }

    // Toggle Contemplation / Hide HUD Mode (H)
    if (key === 'h' && !isStartScreenOpen && !isMapOpen && !isEditMode) {
        e.preventDefault();
        toggleContemplationMode();
        return;
    }

    // Capture Clean Photo Postcard (P)
    if (key === 'p' && !isStartScreenOpen && !isMapOpen && !isEditMode) {
        e.preventDefault();
        captureGalleryPhoto();
        return;
    }

    // Open 3D .OBJ Uploader (U)
    if (key === 'u' && !isStartScreenOpen && !isMapOpen && !isEditMode) {
        e.preventDefault();
        openObjUploadModal();
        return;
    }

    // Toggle Museum Full Map (M)
    if (key === 'm' && !isStartScreenOpen && !isEditMode) {
        e.preventDefault();
        if (isMapOpen) closeFullMap(true);
        else openFullMap();
        return;
    }

    // Toggle Edit Mode on Hovered Object OR Sit / Stand on Contemplation Bench (E)
    if (key === 'e' && !isStartScreenOpen && !isMapOpen) {
        e.preventDefault();
        if (isSitting) {
            standUpFromBench();
            return;
        }
        if (isEditMode) {
            closeEditMode(true);
        } else if (controls.isLocked && hoveredObject) {
            openEditMode(hoveredObject);
        } else if (controls.isLocked && hoveredBench) {
            sitOnBench(hoveredBench);
        } else if (controls.isLocked) {
            const nearBench = findNearestBench(3.6);
            if (nearBench) {
                sitOnBench(nearBench);
            } else {
                showToast('APUNTA A UN OBJETO O ACÉRCATE A UNA BANCA Y PULSA [E]');
            }
        }
        return;
    }

    // Quick Color Cycle (C)
    if (key === 'c' && !isStartScreenOpen && !isMapOpen) {
        e.preventDefault();
        cycleColor();
        return;
    }

    // Intuitive Keyboard Editing while in Edit Mode (Move camera-relative, Height, Scale, Rotate, Delete)
    if (isEditMode && editingObject) {
        const moveStep = e.shiftKey ? 0.08 : 0.35;
        const fwd = new THREE.Vector3();
        camera.getWorldDirection(fwd);
        fwd.y = 0;
        if (fwd.lengthSq() > 0.0001) fwd.normalize();
        else fwd.set(0, 0, -1);
        const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

        let edited = false;
        if (key === 'w' || e.code === 'ArrowUp') {
            editingObject.userData.basePosition.addScaledVector(fwd, moveStep);
            edited = true;
        } else if (key === 's' || e.code === 'ArrowDown') {
            editingObject.userData.basePosition.addScaledVector(fwd, -moveStep);
            edited = true;
        } else if (key === 'd' || e.code === 'ArrowRight') {
            editingObject.userData.basePosition.addScaledVector(right, moveStep);
            edited = true;
        } else if (key === 'a' || e.code === 'ArrowLeft') {
            editingObject.userData.basePosition.addScaledVector(right, -moveStep);
            edited = true;
        } else if (e.code === 'Space' || e.code === 'PageUp') {
            editingObject.userData.basePosition.y = Math.min(18, editingObject.userData.basePosition.y + moveStep);
            edited = true;
        } else if (e.key === 'Control' || e.code === 'PageDown' || key === 'x') {
            editingObject.userData.basePosition.y = Math.max(0.2, editingObject.userData.basePosition.y - moveStep);
            edited = true;
        } else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
            editingObject.userData.targetScale = Math.min(15, +(editingObject.userData.targetScale * 1.12).toFixed(2));
            edited = true;
        } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
            editingObject.userData.targetScale = Math.max(0.2, +(editingObject.userData.targetScale / 1.12).toFixed(2));
            edited = true;
        } else if (key === 'r' || key === 'q') {
            const rotStep = (key === 'r' ? 1 : -1) * (Math.PI / 12); // ±15 deg
            editingObject.rotation.y += rotStep;
            editingObject.userData.baseRotation.y = editingObject.rotation.y;
            edited = true;
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            document.getElementById('btn-delete').click();
            return;
        }

        if (edited) {
            e.preventDefault();
            syncEditPanelFromObject(editingObject);
            emitObjectEdit(editingObject);
            return;
        }
    }

    // Quick Rotate Preview (R)
    if (key === 'r' && controls.isLocked && !isEditMode) {
        e.preventDefault();
        previewYawOffset = (previewYawOffset + Math.PI / 4) % (Math.PI * 2);
        showToast(`ROTACIÓN PREVIA: ${radToDegLabel(previewYawOffset)}`);
        return;
    }

    // Toggle Fly Mode (F)
    if (key === 'f' && controls.isLocked && !isEditMode) {
        e.preventDefault();
        setFlyMode(!isFlyMode);
        return;
    }

    // Stand up smoothly if user presses movement or Space while seated
    if (isSitting && (key === 'w' || key === 'a' || key === 's' || key === 'd' || e.code === 'Space' || e.code.startsWith('Arrow'))) {
        e.preventDefault();
        standUpFromBench();
        return;
    }

    if (key === 'w' || e.code === 'ArrowUp') moveForward = true;
    if (key === 'a' || e.code === 'ArrowLeft') moveLeft = true;
    if (key === 's' || e.code === 'ArrowDown') moveBackward = true;
    if (key === 'd' || e.code === 'ArrowRight') moveRight = true;
    if (e.key === 'Shift') {
        isSprinting = true;
        updateRunHUD();
    }
    if (e.code === 'CapsLock' && !e.repeat && controls.isLocked && !isEditMode) {
        e.preventDefault();
        toggleRunMode();
    }
    if ((e.key === 'Control' || key === 'q') && controls.isLocked && !isEditMode) {
        if (isFlyMode) e.preventDefault();
        moveDown = true;
    }
    if (e.code === 'Space') {
        if (controls.isLocked && !isEditMode) {
            e.preventDefault();
            if (!e.repeat) {
                const now = performance.now();
                if (now - lastSpaceTapTime < 320) {
                    lastSpaceTapTime = 0;
                    setFlyMode(!isFlyMode);
                    return;
                }
                lastSpaceTapTime = now;
            }
            if (isFlyMode) {
                moveUp = true;
            } else if (controls.getObject().position.y <= 1.72) {
                velocity.y = 9.5;
            }
        }
    }

    if (e.key >= '1' && e.key <= '8') {
        setShapeByIndex(parseInt(e.key, 10) - 1, true);
    }
});

document.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    if (key === 'w' || e.code === 'ArrowUp') moveForward = false;
    if (key === 'a' || e.code === 'ArrowLeft') moveLeft = false;
    if (key === 's' || e.code === 'ArrowDown') moveBackward = false;
    if (key === 'd' || e.code === 'ArrowRight') moveRight = false;
    if (e.key === 'Shift') {
        isSprinting = false;
        updateRunHUD();
    }
    if (e.key === 'Control' || key === 'q') moveDown = false;
    if (e.code === 'Space') moveUp = false;
});

window.addEventListener('blur', resetMovementKeys);

document.addEventListener('wheel', (e) => {
    if (isMapOpen || isFrameModalOpen || isObjModalOpen || isPostFxOpen) return;
    const delta = e.deltaY < 0 ? 1 : -1;

    // Intuitive Mouse Wheel in Edit Mode: Wheel = Scale, Shift+Wheel = Rotate Y, Alt+Wheel = Height
    if (isEditMode && editingObject && e.target.tagName === 'CANVAS') {
        if (e.shiftKey) {
            editingObject.rotation.y += delta * (Math.PI / 12);
            editingObject.userData.baseRotation.y = editingObject.rotation.y;
        } else if (e.altKey) {
            editingObject.userData.basePosition.y = Math.max(0.2, Math.min(18, editingObject.userData.basePosition.y + delta * 0.25));
        } else {
            const factor = delta > 0 ? 1.1 : 1 / 1.1;
            editingObject.userData.targetScale = Math.max(0.2, Math.min(15, +(editingObject.userData.targetScale * factor).toFixed(2)));
        }
        syncEditPanelFromObject(editingObject);
        emitObjectEdit(editingObject);
        return;
    }

    if (!controls.isLocked || isEditMode) return;
    if (currentShapeType === 'spray' && (e.shiftKey || e.altKey)) {
        if (e.altKey) {
            brushOpacity = Math.max(0.1, Math.min(1.0, brushOpacity + delta * 0.1));
            document.getElementById('brush-op-val').innerText = brushOpacity.toFixed(1);
        } else {
            brushSize = Math.max(0.2, Math.min(10.0, brushSize + delta * 0.25));
            document.getElementById('brush-size-val').innerText = brushSize.toFixed(1);
        }
    } else {
        const orderKey = customModels[currentShapeType] ? 'custom_obj' : currentShapeType;
        const curIdx = SHAPE_ORDER.indexOf(orderKey);
        setShapeByIndex((curIdx === -1 ? 0 : curIdx) + (e.deltaY > 0 ? 1 : -1), false);
    }
}, { passive: true });

// --- Museum Zone & 2D Map Renderer ---
let lastZoneId = '';
const _lookDir = new THREE.Vector3();

function getCurrentZone(x, z) {
    for (const zDef of MUSEUM_ZONES) {
        if (zDef.test(x, z)) return zDef;
    }
    return MUSEUM_ZONES[0];
}

function updateZoneHUD(x, z) {
    const zone = getCurrentZone(x, z);
    const coordsEl = document.getElementById('player-coords');
    if (coordsEl) coordsEl.textContent = `X ${Math.round(x)} · Z ${Math.round(z)}`;

    if (zone.id !== lastZoneId) {
        lastZoneId = zone.id;
        const inPromenade = zone.id !== 'jardin' && (Math.abs(x) > 33 || Math.abs(z) > 33);
        const displayName = inPromenade ? `${zone.name} · PASILLO` : zone.name;
        document.getElementById('zone-code').textContent = zone.code;
        document.getElementById('zone-name').textContent = displayName;
        document.getElementById('large-number-bg').textContent = zone.code;
        document.getElementById('vertical-room-label').textContent = zone.name;
        document.getElementById('fullmap-zone-name').textContent = `${zone.code} · ${zone.name}`;
        renderRoomsList(zone.id);
    }
}

function drawMuseumMap(canvas, isFull = false) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const pad = isFull ? 16 : 6;
    const inner = size - pad * 2;
    const toMapX = (x) => pad + ((x - MAP_WORLD_X_MIN) / MAP_WORLD_SPAN) * inner;
    const toMapZ = (z) => pad + ((z - MAP_WORLD_Z_MIN) / MAP_WORLD_SPAN) * inner;
    const scaleLen = (len) => (len / MAP_WORLD_SPAN) * inner;

    ctx.clearRect(0, 0, size, size);

    // Exterior Garden ground (North of museum: z = -115..-50, x = -46..+46)
    ctx.fillStyle = 'rgba(134, 178, 114, 0.32)';
    ctx.fillRect(toMapX(-46), toMapZ(-114), scaleLen(92), scaleLen(64));
    ctx.strokeStyle = 'rgba(92, 124, 78, 0.65)';
    ctx.lineWidth = isFull ? 2 : 1.2;
    ctx.strokeRect(toMapX(-46), toMapZ(-114), scaleLen(92), scaleLen(64));

    // Garden stone path & reflecting pond
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(toMapX(-2.2), toMapZ(-105), scaleLen(4.4), scaleLen(55));
    ctx.fillStyle = 'rgba(14, 165, 233, 0.42)';
    ctx.fillRect(toMapX(-11), toMapZ(-91), scaleLen(22), scaleLen(14));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillRect(toMapX(-1.9), toMapZ(-91.5), scaleLen(3.8), scaleLen(15));

    // Garden tree canopy dots
    ctx.fillStyle = 'rgba(95, 135, 78, 0.55)';
    gardenTreeLayout.forEach(([tx, tz, ts, bl]) => {
        ctx.fillStyle = bl ? 'rgba(244, 155, 180, 0.7)' : 'rgba(95, 135, 78, 0.52)';
        ctx.beginPath();
        ctx.arc(toMapX(tx), toMapZ(tz), isFull ? 4.5 * ts : 2 * ts, 0, Math.PI * 2);
        ctx.fill();
    });

    // Main Museum floor (-50..50 x -50..50)
    ctx.fillStyle = '#f4f4f6';
    ctx.fillRect(toMapX(-50), toMapZ(-50), scaleLen(100), scaleLen(100));

    // Subtle 15m architectural grid inside museum
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.06)';
    ctx.lineWidth = 1;
    for (let g = -30; g <= 30; g += 15) {
        ctx.beginPath();
        ctx.moveTo(toMapX(g), toMapZ(-50)); ctx.lineTo(toMapX(g), toMapZ(50));
        ctx.moveTo(toMapX(-50), toMapZ(g)); ctx.lineTo(toMapX(50), toMapZ(g));
        ctx.stroke();
    }

    // Highlight Central Atrium subtly
    ctx.fillStyle = 'rgba(230, 46, 92, 0.05)';
    ctx.fillRect(toMapX(-15), toMapZ(-15), scaleLen(30), scaleLen(30));

    // Interior Pool (22.5, 22.5, 10x10)
    ctx.fillStyle = 'rgba(14, 165, 233, 0.42)';
    ctx.fillRect(toMapX(17.5), toMapZ(17.5), scaleLen(10), scaleLen(10));
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(toMapX(17.5), toMapZ(17.5), scaleLen(10), scaleLen(10));

    // Walls
    ctx.fillStyle = '#222228';
    for (const w of museumWalls) {
        const rx = toMapX(w.x - w.w / 2);
        const rz = toMapZ(w.z - w.d / 2);
        const rw = Math.max(isFull ? 2.5 : 1.5, scaleLen(w.w));
        const rd = Math.max(isFull ? 2.5 : 1.5, scaleLen(w.d));
        ctx.fillRect(rx, rz, rw, rd);
    }

    // Highlight Grand Door threshold (0, -50)
    ctx.fillStyle = doorOpenAmount > 0.35 ? '#10b981' : '#e62e5c';
    ctx.fillRect(toMapX(-5), toMapZ(-50.8), scaleLen(10), Math.max(2, scaleLen(1.6)));

    // Pedestals
    for (const p of PEDESTAL_DATA) {
        const px = toMapX(p.x);
        const pz = toMapZ(p.z);
        const pedSize = isFull ? 5.5 : 3;
        ctx.fillStyle = '#18181b';
        ctx.fillRect(px - pedSize / 2, pz - pedSize / 2, pedSize, pedSize);
    }

    // Placed objects (excluding spray splats for clarity)
    ctx.fillStyle = 'rgba(245, 158, 11, 0.75)';
    const dotR = isFull ? 2.2 : 1.3;
    for (const obj of placedObjects) {
        if (obj.userData.type === 'spray') continue;
        const ox = toMapX(obj.position.x);
        const oz = toMapZ(obj.position.z);
        ctx.beginPath();
        ctx.arc(ox, oz, dotR, 0, Math.PI * 2);
        ctx.fill();
    }

    // Room labels on full map
    if (isFull) {
        ctx.font = '500 9.5px Oswald, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        MUSEUM_ZONES.forEach(z => {
            const zx = toMapX(z.cx);
            const zz = toMapZ(z.cz) - (z.id === 'jardin' ? 28 : 11);
            ctx.fillStyle = z.id === lastZoneId ? '#e62e5c' : 'rgba(20, 20, 26, 0.62)';
            ctx.fillText(`${z.code} ${z.short}`, zx, zz);
        });
    }

    // Other Multiplayer Visitors
    if (window.otherPlayers) {
        ctx.fillStyle = '#10b981';
        for (const id in window.otherPlayers) {
            const av = window.otherPlayers[id];
            if (!av) continue;
            const ax = toMapX(av.position.x);
            const az = toMapZ(av.position.z);
            ctx.beginPath();
            ctx.arc(ax, az, isFull ? 4.5 : 2.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }
    }

    // Current Player + Directional View Cone
    const pPos = controls.getObject().position;
    const px = toMapX(pPos.x);
    const pz = toMapZ(pPos.z);
    camera.getWorldDirection(_lookDir);
    const angle = Math.atan2(_lookDir.z, _lookDir.x);

    const coneLen = isFull ? 28 : 16;
    const fovHalf = 0.55;
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.arc(px, pz, coneLen, angle - fovHalf, angle + fovHalf);
    ctx.closePath();
    ctx.fillStyle = 'rgba(230, 46, 92, 0.28)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(px, pz, isFull ? 5.5 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#e62e5c';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
}

// --- Wall-Sliding Collision Helper (Museum + Open Grand Doorway + Exterior Garden) ---
const _playerBox = new THREE.Box3();
const _playerSize = new THREE.Vector3(0.6, 1.6, 0.6);

function collidesAt(pos) {
    // South boundary & outer West/East museum boundaries
    if (pos.z > 48.2 || pos.z < -113.2) return true;
    if (pos.z > -49.0 && Math.abs(pos.x) > 48.2) return true;
    if (pos.z <= -51.0 && Math.abs(pos.x) > 44.5) return true;

    // Grand Double Door threshold (z = -51..-49, x = -5..+5): blocks below the 12m wall top so you can fly freely over it
    if (pos.y < 12.6 && pos.z < -48.6 && pos.z > -51.4) {
        if (Math.abs(pos.x) > 4.4 || doorOpenAmount < 0.35) return true;
    }

    _playerBox.setFromCenterAndSize(pos, _playerSize);
    for (let i = 0; i < collidableBoxes.length; i++) {
        if (_playerBox.intersectsBox(collidableBoxes[i])) return true;
    }
    return false;
}

// --- Main Loop ---
const clock = new THREE.Clock();
const minimapCanvas = document.getElementById('minimap-canvas');
const fullmapCanvas = document.getElementById('fullmap-canvas');
let frameCounter = 0;

// --- Proximity Curatorial Artwork Plaque ---
const artworkPlaqueDOM = document.getElementById('artwork-plaque');
let activePlaqueCode = '';

function updateArtworkPlaque(px, pz) {
    if (!artworkPlaqueDOM) return;
    if (isEditMode || isHudHidden) {
        if (activePlaqueCode !== '') {
            activePlaqueCode = '';
            artworkPlaqueDOM.classList.add('hidden');
        }
        return;
    }

    let nearest = null;
    let minDistSq = 8.2 * 8.2;
    for (let i = 0; i < PEDESTAL_DATA.length; i++) {
        const p = PEDESTAL_DATA[i];
        const dx = px - p.x;
        const dz = pz - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) {
            minDistSq = dSq;
            nearest = p;
        }
    }

    if (nearest) {
        if (activePlaqueCode !== nearest.code) {
            activePlaqueCode = nearest.code;
            document.getElementById('plaque-code').textContent = nearest.code;
            document.getElementById('plaque-room').textContent = nearest.room;
            document.getElementById('plaque-title').textContent = nearest.title;
            document.getElementById('plaque-desc').textContent = nearest.desc;
            artworkPlaqueDOM.classList.remove('hidden');
        }
    } else if (activePlaqueCode !== '') {
        activePlaqueCode = '';
        artworkPlaqueDOM.classList.add('hidden');
    }
}

function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05);
    const time = clock.getElapsedTime();
    frameCounter++;

    // Layer 1: Fine white falling dust motes (Museum + Exterior Garden)
    const posArr = particleGeo.attributes.position.array;
    for (let i = 0; i < particleCount; i++) {
        const idx = i * 3;
        posArr[idx + 1] -= particleSpeeds[i] * delta;
        posArr[idx] += Math.sin(time * 0.65 + i) * 0.12 * delta;
        posArr[idx + 2] += Math.cos(time * 0.5 + i * 0.7) * 0.08 * delta;
        if (posArr[idx + 1] < 0.05) {
            posArr[idx + 1] = 20;
            posArr[idx] = (Math.random() - 0.5) * 96;
            posArr[idx + 2] = -114 + Math.random() * 162;
        }
    }
    particleGeo.attributes.position.needsUpdate = true;

    // Layer 2: Soft white larger falling flakes (Museum + Exterior Garden)
    const accArr = accentParticleGeo.attributes.position.array;
    for (let i = 0; i < accentParticleCount; i++) {
        const idx = i * 3;
        accArr[idx + 1] -= accentParticleSpeeds[i] * delta;
        accArr[idx] += Math.sin(time * 0.8 + i * 1.3) * 0.2 * delta;
        accArr[idx + 2] += Math.cos(time * 0.65 + i) * 0.14 * delta;
        if (accArr[idx + 1] < 0.05) {
            accArr[idx + 1] = 20;
            accArr[idx] = (Math.random() - 0.5) * 94;
            accArr[idx + 2] = -114 + Math.random() * 162;
        }
    }
    accentParticleGeo.attributes.position.needsUpdate = true;

    // Subtle living water shimmer & real-time GPGPU Water Simulation (Interior Pool + Exterior Garden Pond)
    poolWaterTex.offset.x += 0.012 * delta;
    poolWaterTex.offset.y += 0.008 * delta;

    const playerPosNow = controls.getObject().position;

    if (gpgpuWaterPonds.length > 0) {
        // Raycast player gaze onto any GPGPU pond to stir interactive ripples when looking at the water
        let aimedPond = null;
        let aimedLocalX = 10000;
        let aimedLocalY = 10000;
        if (controls.isLocked && !isEditMode && !isMapOpen && !isPostFxOpen) {
            raycaster.setFromCamera(center, camera);
            const waterHits = raycaster.intersectObjects(gpgpuWaterMeshes, false);
            if (waterHits.length > 0 && waterHits[0].distance < 26) {
                const hit = waterHits[0];
                aimedPond = hit.object.userData.gpgpuPond;
                if (aimedPond) {
                    aimedLocalX = hit.point.x - aimedPond.cx;
                    // PlaneGeometry rotated -PI/2 around X maps local +Y to world -Z
                    aimedLocalY = -(hit.point.z - aimedPond.cz);
                }
            }
        }

        for (let pi = 0; pi < gpgpuWaterPonds.length; pi++) {
            const pond = gpgpuWaterPonds[pi];

            // Sync solid obstacles inside pond: slot 0 = static pedestal/bridge, slots 1..3 = placed sculptures touching water
            let obsCount = pond.staticObstacle ? 1 : 0;
            if (frameCounter % 6 === 0) {
                for (let oi = 0; oi < placedObjects.length && obsCount < 4; oi++) {
                    const obj = placedObjects[oi];
                    if (!obj || !obj.userData || obj.userData.type === 'spray') continue;
                    const lx = obj.position.x - pond.cx;
                    const ly = -(obj.position.z - pond.cz);
                    if (Math.abs(lx) > pond.width * 0.49 || Math.abs(ly) > pond.depth * 0.49) continue;
                    const bb = obj.geometry && obj.geometry.boundingBox;
                    const sc = obj.scale.x || 1;
                    const minWorldY = bb ? (obj.position.y + bb.min.y * sc) : (obj.position.y - 0.3 * sc);
                    const maxWorldY = bb ? (obj.position.y + bb.max.y * sc) : (obj.position.y + 0.3 * sc);
                    if (minWorldY > 0.32 || maxWorldY < -0.1) continue;
                    const hx = bb ? Math.max(0.28, (bb.max.x - bb.min.x) * 0.5 * sc) : 0.35 * sc;
                    const hy = bb ? Math.max(0.28, (bb.max.z - bb.min.z) * 0.5 * sc) : 0.35 * sc;
                    pond.obstacleVecs[obsCount].set(lx, ly, hx, hy);
                    obsCount++;
                }
                for (let k = obsCount; k < 4; k++) {
                    pond.obstacleVecs[k].set(9999, 9999, 0, 0);
                }
                pond.numObstacles = obsCount;
                pond.heightmapVariable.material.uniforms['numObstacles'].value = obsCount;
                pond.waterUniforms.waterNumObstacles.value = obsCount;
            }

            const isBlockedLocal = (lx, ly) => {
                if (Math.abs(lx) >= pond.width * 0.485 || Math.abs(ly) >= pond.depth * 0.485) return true;
                for (let k = 0; k < pond.numObstacles; k++) {
                    const o = pond.obstacleVecs[k];
                    if (Math.abs(lx - o.x) <= o.z + 0.12 && Math.abs(ly - o.y) <= o.w + 0.12) return true;
                }
                return false;
            };

            const mp = pond.heightmapVariable.material.uniforms['mousePos'].value;
            let disturbed = false;

            // 1. Visitor looking directly at open water surface (never through obstacles)
            if (aimedPond === pond && !isBlockedLocal(aimedLocalX, aimedLocalY)) {
                mp.set(aimedLocalX, aimedLocalY);
                disturbed = true;
            }

            // 2. Visitor wading directly in open water (ignores walking on the stone bridge or pedestal)
            if (!disturbed && playerPosNow.y < 3.0) {
                const plx = playerPosNow.x - pond.cx;
                const ply = -(playerPosNow.z - pond.cz);
                if (!isBlockedLocal(plx, ply)) {
                    mp.set(plx, ply);
                    disturbed = true;
                }
            }

            // 3. Gentle living water droplets strictly in open water so waves collide with pedestal, bridge & curbs
            if (!disturbed) {
                if (time >= pond.nextDropTime) {
                    let rx = 10000, ry = 10000;
                    for (let attempt = 0; attempt < 6; attempt++) {
                        const tx = (Math.random() - 0.5) * pond.width * 0.82;
                        const ty = (Math.random() - 0.5) * pond.depth * 0.82;
                        if (!isBlockedLocal(tx, ty)) {
                            rx = tx;
                            ry = ty;
                            break;
                        }
                    }
                    mp.set(rx, ry);
                    pond.nextDropTime = time + 0.85 + Math.random() * 1.25;
                } else {
                    mp.set(10000, 10000);
                }
            }

            pond.gpuCompute.compute();
            pond.waterUniforms.heightmap.value = pond.gpuCompute.getCurrentRenderTarget(pond.heightmapVariable).texture;
        }
    }

    // Grand Double Door automatic proximity opening (z = -50, x = 0)
    const doorDist = Math.hypot(playerPosNow.x, playerPosNow.z + 50);
    const shouldDoorOpen = doorDist < 13.5 || playerPosNow.z < -50;
    const doorTarget = shouldDoorOpen ? 1 : 0;
    doorOpenAmount += (doorTarget - doorOpenAmount) * Math.min(1, delta * 2.6);
    const maxSwing = Math.PI * 0.58; // ~105 deg outward into garden
    doorPivotL.rotation.y = doorOpenAmount * maxSwing;
    doorPivotR.rotation.y = -doorOpenAmount * maxSwing;

    if (shouldDoorOpen && !doorWasOpen) {
        doorWasOpen = true;
        playUiTone(261.63, 0.28, 0.045);
        setTimeout(() => playUiTone(392.0, 0.35, 0.035), 110);
        if (playerPosNow.z > -50) showToast('PUERTA AL JARDÍN EXTERIOR ABIERTA');
    } else if (!shouldDoorOpen && doorWasOpen && doorDist > 18) {
        doorWasOpen = false;
    }

    // Proximity fade-in for 3D Sculpture Plaques (appear smoothly as you approach)
    for (let i = 0; i < pedestalPlaques.length; i++) {
        const pl = pedestalPlaques[i];
        const d = Math.hypot(playerPosNow.x - pl.x, playerPosNow.z - pl.z);
        const targetOp = Math.max(0, Math.min(1, (11.5 - d) / 5.0));
        pl.mesh.material.opacity += (targetOp - pl.mesh.material.opacity) * Math.min(1, delta * 6);
    }

    // Gallery Frames: uploaded user JPG/PNG artworks are ALWAYS 100% visible;
    // empty frame upload prompts fade in gently only when approaching
    for (let i = 0; i < galleryFrames.length; i++) {
        const fr = galleryFrames[i];
        if (fr.userData.hasImage) {
            if (fr.material.opacity !== 1) fr.material.opacity = 1;
        } else {
            const d = Math.hypot(playerPosNow.x - fr.userData.worldX, playerPosNow.z - fr.userData.worldZ);
            const targetOp = Math.max(0, Math.min(1, (13.5 - d) / 6.0));
            fr.material.opacity += (targetOp - fr.material.opacity) * Math.min(1, delta * 5.5);
        }
    }

    // Raycast Hover & Placement Preview (disabled while seated so you contemplate cleanly)
    if (controls.isLocked && !isEditMode && !isSitting) {
        raycaster.far = MAX_REACH;
        raycaster.setFromCamera(center, camera);

        const isSpray = currentShapeType === 'spray';
        const prevHovered = hoveredObject;
        const prevHoveredFrame = hoveredFrame;
        const prevHoveredBench = hoveredBench;
        const prevPreviewVisible = previewMesh.visible;

        // When using spray, ignore spray splats so player can layer paint smoothly,
        // while still allowing selection/hovering & spray-painting of 3D shapes
        const hoverTargets = isSpray
            ? placedObjects.filter(o => o.userData.type !== 'spray')
            : placedObjects;

        const objHits = raycaster.intersectObjects(hoverTargets, false);
        const frameHits = raycaster.intersectObjects(galleryFrames, false);
        const benchHits = raycaster.intersectObjects(museumBenches, false);
        const objDist = objHits.length > 0 ? objHits[0].distance : Infinity;
        const frameDist = frameHits.length > 0 ? frameHits[0].distance : Infinity;
        const benchDist = (benchHits.length > 0 && benchHits[0].distance <= 8.5) ? benchHits[0].distance : Infinity;

        if (objHits.length > 0 && objDist <= frameDist && objDist <= benchDist) {
            hoveredFrame = null;
            hoveredBench = null;
            previewMesh.visible = false;
            const hitObj = objHits[0].object;
            if (hoveredObject !== hitObj) {
                hoveredObject = hitObj;
                setHighlightedObject(hoveredObject, 0xe62e5c);
                crosshairDOM.classList.add('active');
                const label = SHAPE_LABELS[hitObj.userData.type] || hitObj.userData.type;
                targetLabelDOM.textContent = isSpray
                    ? `${label} · [CLIC IZQ] PINTAR · [E] EDITAR · [CLIC DER] BORRAR`
                    : `${label} · [CLIC IZQ] EDITAR · [CLIC DER] BORRAR`;
                targetLabelDOM.classList.remove('hidden');
            }
            if (isSpray && isPainting) {
                hasLastPaintPos = false;
                paintObjectWithSpray(hoveredObject);
            }
        } else if (benchDist < frameDist && benchDist < Infinity) {
            hoveredObject = null;
            hoveredFrame = null;
            previewMesh.visible = false;
            const hitBench = benchHits[0].object;
            if (hoveredBench !== hitBench) {
                hoveredBench = hitBench;
                setHighlightedObject(hoveredBench, 0xe62e5c);
                crosshairDOM.classList.add('active');
                targetLabelDOM.textContent = `${hitBench.userData.label} · [CLIC IZQ / E] SENTARSE`;
                targetLabelDOM.classList.remove('hidden');
            }
        } else if (frameHits.length > 0) {
            if (hoveredObject) hoveredObject = null;
            hoveredBench = null;
            previewMesh.visible = false;
            const hitFrame = frameHits[0].object;
            if (hoveredFrame !== hitFrame) {
                hoveredFrame = hitFrame;
                setHighlightedObject(hoveredFrame, 0xe62e5c);
                crosshairDOM.classList.add('active');
                const num = String(hitFrame.userData.frameNumber).padStart(2, '0');
                targetLabelDOM.textContent = hitFrame.userData.hasImage
                    ? `CUADRO #${num} · [CLIC IZQ] CAMBIAR IMAGEN · [CLIC DER] QUITAR`
                    : `CUADRO #${num} · [CLIC IZQ] SUBIR IMAGEN (JPG / PNG)`;
                targetLabelDOM.classList.remove('hidden');
            }
        } else {
            if (hoveredObject || hoveredFrame || hoveredBench) {
                hoveredObject = null;
                hoveredFrame = null;
                hoveredBench = null;
                setHighlightedObject(null);
                crosshairDOM.classList.remove('active');
                targetLabelDOM.classList.add('hidden');
            }

            const surfHits = raycaster.intersectObjects(placeableSurfaces, false);
            const geo = geometries[currentShapeType];
            if (surfHits.length > 0 && geo) {
                const hit = surfHits[0];
                const normal = hit.face.normal.clone();
                const offsetDist = isSpray ? 0.025 : (-geo.boundingBox.min.y);

                previewMesh.visible = true;
                previewMesh.position.copy(hit.point).addScaledVector(normal, offsetDist);
                const up = new THREE.Vector3(0, 1, 0);
                previewMesh.quaternion.setFromUnitVectors(up, normal);
                if (!isSpray) previewMesh.rotateY(previewYawOffset);
                previewMesh.userData.normal = normal;

                if (isSpray) {
                    previewMesh.scale.setScalar(brushSize);
                    if (isPainting) {
                        if (!hasLastPaintPos) {
                            const splat = placeShape(previewMesh.position, normal, 'spray', currentColor, brushSize, null, null, brushOpacity);
                            pushUndo({ kind: 'place', id: splat.userData.id });
                            lastPaintPos.copy(previewMesh.position);
                            hasLastPaintPos = true;
                        } else {
                            const dist = previewMesh.position.distanceTo(lastPaintPos);
                            const spacing = brushSize * 0.16;
                            if (dist > spacing) {
                                const steps = Math.max(1, Math.min(20, Math.floor(dist / spacing)));
                                for (let i = 1; i <= steps; i++) {
                                    const lerpPos = lastPaintPos.clone().lerp(previewMesh.position, i / steps);
                                    placeShape(lerpPos, normal, 'spray', currentColor, brushSize, null, null, brushOpacity);
                                }
                                lastPaintPos.copy(previewMesh.position);
                            }
                        }
                    }
                } else {
                    previewMesh.scale.setScalar(1);
                }
            } else {
                previewMesh.visible = false;
            }
        }

        if (prevHovered !== hoveredObject || prevHoveredFrame !== hoveredFrame || prevHoveredBench !== hoveredBench || prevPreviewVisible !== previewMesh.visible) {
            updateActionHint();
        }
    }

    // Animate placed objects
    placedObjects.forEach(obj => {
        const target = obj.userData.targetScale;
        if (Math.abs(obj.scale.x - target) > 0.005) {
            obj.scale.lerp(new THREE.Vector3(target, target, target), 0.14);
        }

        const isMonumentalOrb = obj.userData.type === 'sphere' && target >= 9.0;
        const isFloating = ['flower', 'leaf', 'star', 'heart'].includes(obj.userData.type);
        const floatY = isMonumentalOrb
            ? Math.sin(time * 1.15 + obj.userData.animOffset) * 0.36
            : (isFloating ? Math.sin(time * 2 + obj.userData.animOffset) * Math.min(0.08, 0.025 * target) : 0);

        obj.position.x = obj.userData.basePosition.x + obj.userData.posOffset.x;
        obj.position.y = obj.userData.basePosition.y + obj.userData.posOffset.y + floatY;
        obj.position.z = obj.userData.basePosition.z + obj.userData.posOffset.z;

        if (isMonumentalOrb && obj !== editingObject) {
            obj.rotation.y = obj.userData.baseRotation.y + time * 0.18;
        } else if (isFloating && obj !== editingObject) {
            obj.rotation.y = obj.userData.baseRotation.y + Math.sin(time * 0.5 + obj.userData.animOffset) * 0.07;
        }
    });

    if (selectionBoxHelper) {
        selectionBoxHelper.update();
    }

    // Seated Contemplation Smooth Camera Glide OR Walking/Fly Movement
    if (controls.isLocked && !isEditMode) {
        if (isSitting && sittingBench) {
            const pObj = controls.getObject();
            const targetSeatPos = new THREE.Vector3(sittingBench.x, sittingBench.seatY, sittingBench.z);
            pObj.position.lerp(targetSeatPos, Math.min(1, delta * 6.5));
        } else if (isFlyMode) {
            const playerObj = controls.getObject();

            // Intuitive 3D Camera-Directed Flight: WASD glides where you look, Space rises, Ctrl/Q descends, Shift boosts speed
            camera.getWorldDirection(_flyForward).normalize();
            _flyRight.crossVectors(_flyForward, camera.up);
            if (_flyRight.lengthSq() < 1e-6) {
                _flyRight.set(1, 0, 0);
            } else {
                _flyRight.normalize();
            }

            const fInput = Number(moveForward) - Number(moveBackward);
            const rInput = Number(moveRight) - Number(moveLeft);
            const vInput = Number(moveUp) - Number(moveDown);

            _flyDesired.set(0, 0, 0);
            if (fInput !== 0) _flyDesired.addScaledVector(_flyForward, fInput);
            if (rInput !== 0) _flyDesired.addScaledVector(_flyRight, rInput);
            if (vInput !== 0) _flyDesired.y += vInput;

            if (_flyDesired.lengthSq() > 1e-6) {
                _flyDesired.normalize();
                const flySpeed = (isSprinting || isRunToggle) ? 24.0 : 12.0;
                _flyDesired.multiplyScalar(flySpeed);
            }

            const smooth = 1 - Math.exp(-8.5 * delta);
            flyVelocity.lerp(_flyDesired, smooth);
            if (flyVelocity.lengthSq() < 0.0004) flyVelocity.set(0, 0, 0);

            const prevX = playerObj.position.x;
            const prevY = playerObj.position.y;
            const prevZ = playerObj.position.z;

            // Smooth X / Z / Y sliding collision
            playerObj.position.set(prevX + flyVelocity.x * delta, prevY, prevZ);
            if (collidesAt(playerObj.position)) {
                playerObj.position.x = prevX;
                flyVelocity.x = 0;
            }

            const validX = playerObj.position.x;
            playerObj.position.set(validX, prevY, prevZ + flyVelocity.z * delta);
            if (collidesAt(playerObj.position)) {
                playerObj.position.z = prevZ;
                flyVelocity.z = 0;
            }

            const validZ = playerObj.position.z;
            const nextY = Math.max(1.5, Math.min(28.0, prevY + flyVelocity.y * delta));
            playerObj.position.set(validX, nextY, validZ);
            if (collidesAt(playerObj.position)) {
                playerObj.position.y = prevY;
                flyVelocity.y = 0;
            }
        } else {
            velocity.x -= velocity.x * 10.0 * delta;
            velocity.z -= velocity.z * 10.0 * delta;

            direction.z = Number(moveForward) - Number(moveBackward);
            direction.x = Number(moveRight) - Number(moveLeft);
            direction.normalize();

            const isRunningNow = isSprinting || isRunToggle;
            const speed = isRunningNow ? 132.0 : 62.0;
            if (moveForward || moveBackward) velocity.z -= direction.z * speed * delta;
            if (moveLeft || moveRight) velocity.x -= direction.x * speed * delta;

            const playerObj = controls.getObject();
            const prevX = playerObj.position.x;
            const prevZ = playerObj.position.z;

            // Compute world XZ displacement from PointerLockControls
            controls.moveRight(-velocity.x * delta);
            controls.moveForward(-velocity.z * delta);
            const targetX = playerObj.position.x;
            const targetZ = playerObj.position.z;

            // Slide along X independently
            playerObj.position.set(targetX, playerObj.position.y, prevZ);
            if (collidesAt(playerObj.position)) {
                playerObj.position.x = prevX;
                velocity.x = 0;
            }

            // Slide along Z independently
            const validX = playerObj.position.x;
            playerObj.position.set(validX, playerObj.position.y, targetZ);
            if (collidesAt(playerObj.position)) {
                playerObj.position.z = prevZ;
                velocity.z = 0;
            }

            // Gravity + Jump
            velocity.y -= 25.0 * delta;
            playerObj.position.y += velocity.y * delta;
            if (playerObj.position.y < 1.7) {
                velocity.y = 0;
                playerObj.position.y = 1.7;
            }
        }
    }

    // Smooth dynamic FOV feedback when running
    const isMovingAny = moveForward || moveBackward || moveLeft || moveRight;
    const targetFov = (controls.isLocked && !isEditMode && !isSitting && isMovingAny && (isSprinting || isRunToggle)) ? 76.5 : 70.0;
    if (Math.abs(camera.fov - targetFov) > 0.03) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, delta * 9.0);
        camera.updateProjectionMatrix();
    }

    // Smoothly animate other multiplayer visitors in 3D
    if (typeof window.updateOtherPlayers === 'function') {
        window.updateOtherPlayers(delta, time);
    }

    // Update Zone Indicator, Curatorial Plaque & 2D Museum Map (every 2 frames)
    if (frameCounter % 2 === 0) {
        const p = controls.getObject().position;
        updateZoneHUD(p.x, p.z);
        updateArtworkPlaque(p.x, p.z);
        drawMuseumMap(minimapCanvas, false);
        if (isMapOpen) drawMuseumMap(fullmapCanvas, true);
    }

    if (scene.background && scene.background.isTexture) {
        scene.background.offset.x += 0.0004;
    }

    renderSceneFrame();
}

window.addEventListener('resize', () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (composer) {
        try {
            composer.setPixelRatio(dpr);
            composer.setSize(window.innerWidth, window.innerHeight);
        } catch (e) {}
    }
    if (fxaaPass && fxaaPass.material && fxaaPass.material.uniforms['resolution']) {
        fxaaPass.material.uniforms['resolution'].value.set(
            1 / (window.innerWidth * dpr),
            1 / (window.innerHeight * dpr)
        );
    }
});

// --- Curated Contemporary Exhibition: 1 Monumental Centerpiece + 8 High-Contrast Scale Sculptures ---
function initPreplacedArt() {
    const wasInitialized = window.isGameInitialized;
    window.isGameInitialized = false;
    const up = new THREE.Vector3(0, 1, 0);
    const xAxis = new THREE.Vector3(1, 0, 0);

    let partSeq = 0;
    function part(x, y, z, type, color, scale, rx = 0, ry = 0, rz = 0) {
        const id = `museo_v23_${++partSeq}`;
        const rot = new THREE.Euler(rx, ry, rz);
        const mesh = placeShape(new THREE.Vector3(x, y, z), up, type, color, scale, rot, null, 1.0, true, id);
        mesh.userData.basePosition.set(x, y, z);
        mesh.userData.baseRotation.set(rx, ry, rz);
        mesh.position.set(x, y, z);
        mesh.rotation.set(rx, ry, rz);
        mesh.scale.setScalar(scale);
        return mesh;
    }

    // Sleek 3D connector rod (strictly short/medium <= 2.6m for crisp proportions)
    function bond(p1, p2, color = '#111111') {
        const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
        const v2 = new THREE.Vector3(p2[0], p2[1], p2[2]);
        const dir = new THREE.Vector3().subVectors(v2, v1);
        const len = dir.length();
        if (len < 0.05) return null;
        dir.normalize();
        const mid = new THREE.Vector3().addVectors(v1, v2).multiplyScalar(0.5);
        const quat = new THREE.Quaternion();
        if (dir.x < -0.9999 && Math.abs(dir.y) < 0.001 && Math.abs(dir.z) < 0.001) {
            quat.setFromAxisAngle(up, Math.PI);
        } else {
            quat.setFromUnitVectors(xAxis, dir);
        }
        const euler = new THREE.Euler().setFromQuaternion(quat, 'XYZ');
        return part(mid.x, mid.y, mid.z, 'stick', color, len, euler.x, euler.y, euler.z);
    }

    const PI = Math.PI;

    // Color-Theory Distribution (60% Dominant Gradient/Rose/Crimson · 25-30% Complementary Olive Green · 10-15% Structural Black/White)

    // 1. ONDA PERPETUA — Sala del Estanque (22.5, 22.5) [Pure repetition of 1 single element: spheres in a flowing 3D wave]
    {
        const cx = 22.5, cz = 22.5;
        const count = 13;
        // 60% dominant gradient/rose/crimson · 25% complementary olive · 15% structural obsidian
        const waveColors = [
            '#111111', '#ff3366', '#88aa55', '#cc0033', '#ff3366',
            'gradient', 'gradient', 'gradient',
            '#ff3366', '#88aa55', '#cc0033', '#88aa55', '#111111'
        ];
        for (let i = 0; i < count; i++) {
            const t = i / (count - 1);
            const x = cx + (t - 0.5) * 7.6;
            const y = 3.45 + Math.sin(t * PI * 2.0) * 1.65;
            const z = cz + Math.cos(t * PI * 2.0) * 1.15;
            const bell = Math.pow(Math.sin(t * PI), 1.55);
            const sc = 0.42 + bell * 3.85;
            part(x, y, z, 'sphere', waveColors[i], sc);
        }
    }

    // 2. NÚCLEO EN ÓRBITA — Sala Noroeste (-22.5, -22.5) [Olive green sculptural knot, completely hollow center, no crossing rod]
    {
        const cx = -22.5, cz = -22.5;
        part(cx, 4.75, cz, 'leaf', '#88aa55', 7.4, 0.38, 0.45, 0);
        part(cx, 1.5, cz, 'flower', '#88aa55', 2.45, PI / 2, 0, 0);
        const orbitNodes = [
            [cx + 2.7, 3.0, cz + 1.3, 'heart', '#ff3366', 1.2, 0.2, 0.8],
            [cx - 2.6, 5.9, cz - 1.2, 'flower', '#88aa55', 1.5, -0.3, -0.6],
            [cx + 1.6, 7.6, cz - 0.9, 'star', '#cc0033', 1.15, 0.4, 0.5],
            [cx - 1.7, 2.5, cz + 1.5, 'sphere', '#88aa55', 0.85, 0, 0],
            [cx, 8.45, cz, 'sphere', '#111111', 0.68, 0, 0]
        ];
        orbitNodes.forEach(([ox, oy, oz, shp, col, sc, rx, ry]) => {
            part(ox, oy, oz, shp, col, sc, rx, ry, 0);
        });
    }

    // 3. ESFERA MONUMENTAL — Ala Oeste (-22.5, 7.5) [Gran pelota escultórica en degradado espejado flotando sobre el pedestal]
    {
        const cx = -22.5, cz = 7.5;
        part(cx, 5.55, cz, 'sphere', 'gradient', 10.5);
    }

    // 4. FAUNA ESCULTÓRICA — Ala Este (22.5, -7.5) [Contemporary stylized geometric animal sculpture facing the atrium]
    {
        const cx = 22.5, cz = -7.5;

        // 4 standing legs + rounded paws resting on the pedestal top (y = 1.0)
        const legs = [
            [[cx - 1.05, 1.18, cz + 0.56], [cx - 0.88, 2.82, cz + 0.48], '#ff3366'],
            [[cx - 1.05, 1.18, cz - 0.56], [cx - 0.88, 2.82, cz - 0.48], '#ff3366'],
            [[cx + 1.12, 1.18, cz + 0.56], [cx + 0.95, 2.82, cz + 0.48], '#cc0033'],
            [[cx + 1.12, 1.18, cz - 0.56], [cx + 0.95, 2.82, cz - 0.48], '#cc0033']
        ];
        legs.forEach(([paw, hip, legCol]) => {
            // Paw
            part(paw[0], paw[1], paw[2], 'sphere', '#111111', 0.92);
            // Sculpted plump balloon-style leg segments + core strut
            bond(paw, hip, legCol);
            part((paw[0] + hip[0]) * 0.5, (paw[1] + hip[1]) * 0.5, (paw[2] + hip[2]) * 0.5, 'sphere', legCol, 1.32);
            part(hip[0], hip[1] - 0.25, hip[2], 'sphere', legCol, 1.48);
        });

        // Sculpted horizontal animal torso (chest -> waist -> haunches) in seamless mirrored gradient
        part(cx - 0.88, 3.2, cz, 'sphere', 'gradient', 3.25);
        part(cx + 0.05, 3.08, cz, 'sphere', 'gradient', 2.65);
        part(cx + 0.98, 3.18, cz, 'sphere', 'gradient', 3.05);

        // Rising neck + olive botanical collar
        part(cx - 1.28, 3.85, cz, 'sphere', '#ff3366', 2.05);
        part(cx - 1.56, 4.48, cz, 'sphere', '#ff3366', 1.75);
        part(cx - 1.38, 4.08, cz, 'flower', '#88aa55', 2.35, PI / 2 - 0.35, 0, 0);

        // Expressive animal head (facing -X toward atrium): cranium, snout, black nose, 2 eyes, 2 upright pointed ears
        part(cx - 1.76, 5.18, cz, 'sphere', 'gradient', 2.55);
        part(cx - 2.42, 4.94, cz, 'sphere', '#ff3366', 1.62);
        part(cx - 2.88, 4.88, cz, 'sphere', '#cc0033', 1.05);
        part(cx - 3.22, 4.96, cz, 'sphere', '#111111', 0.55); // Nose tip
        part(cx - 2.22, 5.4, cz + 0.5, 'sphere', '#111111', 0.42); // Left eye
        part(cx - 2.22, 5.4, cz - 0.5, 'sphere', '#111111', 0.42); // Right eye
        // Upright sculpted olive ears (inverted 3D heart forms tapering gracefully upward)
        part(cx - 1.58, 6.22, cz + 0.46, 'heart', '#88aa55', 2.15, 0, PI / 2, PI - 0.16);
        part(cx - 1.58, 6.22, cz - 0.46, 'heart', '#88aa55', 2.15, 0, PI / 2, PI + 0.16);

        // Sweeping upturned tail behind haunches (+X)
        part(cx + 1.82, 3.68, cz, 'sphere', '#cc0033', 1.48);
        part(cx + 2.32, 4.38, cz, 'sphere', '#ff3366', 1.75);
        part(cx + 2.64, 5.18, cz, 'flower', '#88aa55', 2.25, 0.25, PI / 2, 0.15);
    }

    // 5. CABEZA MONUMENTAL — Pasillo Sur (0, 39.5) [Giant 3D head loaded from public/models/index.obj facing North toward atrium]
    {
        const cx = 0, cz = 39.5;
        // Normalized index.obj height is 1.2m (min.y = -0.60); at scale 5.4 total height = 6.48m, resting cleanly on pedestal top (y = 1.0)
        part(cx, 4.24, cz, BUILTIN_HEAD_ID, 'gradient', 5.4, 0, PI, 0);
    }

    // 6. COLUMNA INFINITA — Pasillo Oeste (-39.5, -15) [7 strictly non-overlapping suspended vertical strata]
    {
        const cx = -39.5, cz = -15;
        const layers = [
            { y: 1.78, type: 'star', col: '#111111', sc: 3.4, rx: PI / 2, ry: 0 },
            { y: 2.95, type: 'sphere', col: '#cc0033', sc: 1.1, rx: 0, ry: 0 },
            { y: 4.08, type: 'leaf', col: '#88aa55', sc: 2.5, rx: PI / 2, ry: PI / 4 },
            { y: 5.30, type: 'flower', col: '#ff3366', sc: 2.65, rx: PI / 2, ry: PI / 5 },
            { y: 6.65, type: 'star', col: 'gradient', sc: 3.8, rx: PI / 2, ry: PI / 6 },
            { y: 7.86, type: 'sphere', col: '#88aa55', sc: 0.95, rx: 0, ry: 0 },
            { y: 9.02, type: 'heart', col: 'gradient', sc: 1.85, rx: 0, ry: PI / 4 }
        ];
        layers.forEach(l => part(cx, l.y, cz, l.type, l.col, l.sc, l.rx, l.ry, 0));
    }

    // 7. CASCADA DE PÉTALOS — Pasillo Este (39.5, 10) [Ultra-fine minimalist contemporary composition: 1 monumental hero heart + 8 high-contrast delicate hearts, zero overlap]
    {
        const cx = 39.5, cz = 10;
        const heartCascade = [
            { sc: 0.95, col: '#111111',  y: 1.72, rXY: 1.55, ang: -0.95 },
            { sc: 0.44, col: '#ffffff',  y: 2.55, rXY: 2.05, ang: -0.25 },
            { sc: 1.38, col: '#ff3366',  y: 3.10, rXY: 2.35, ang:  0.65 },
            { sc: 4.35, col: 'gradient', y: 4.45, rXY: 0.22, ang:  1.45, isHero: true },
            { sc: 0.52, col: '#88aa55',  y: 5.55, rXY: 2.25, ang:  2.40 },
            { sc: 1.28, col: '#cc0033',  y: 6.75, rXY: 1.85, ang:  3.35 },
            { sc: 0.38, col: '#ffffff',  y: 7.45, rXY: 1.15, ang:  4.25 },
            { sc: 0.88, col: '#ff3366',  y: 8.35, rXY: 1.05, ang:  5.10 },
            { sc: 0.34, col: '#111111',  y: 9.20, rXY: 0.35, ang:  5.85 }
        ];
        heartCascade.forEach((h) => {
            const x = cx + Math.sin(h.ang) * h.rXY;
            const z = cz + Math.cos(h.ang) * h.rXY * 1.12;
            const rx = h.isHero ? 0.06 : 0.16 * Math.sin(h.ang);
            const ry = h.isHero ? PI / 2 - 0.18 : h.ang + PI / 2;
            const rz = h.isHero ? -0.06 : 0.24 * Math.cos(h.ang);
            part(x, h.y, z, 'heart', h.col, h.sc, rx, ry, rz);
        });
    }

    // 8. ECLIPSE — Pasillo Norte (-18, -39.5) [Chromatic portal bridging gallery rose/gradient to exterior garden green]
    {
        const cx = -18, cy = 4.45, cz = -39.5;
        const haloR = 3.1;
        const haloPalette = ['#ff3366', 'gradient', '#cc0033', '#88aa55', '#ff3366', '#111111', '#88aa55'];
        for (let i = 0; i < 14; i++) {
            const a = (i * 2 * PI) / 14;
            const px = cx + Math.cos(a) * haloR;
            const py = cy + Math.sin(a) * haloR;
            const phase = (Math.cos(a - PI / 4) + 1) / 2;
            const sc = 0.36 + Math.pow(phase, 1.9) * 1.55;
            const shp = i % 4 === 0 ? 'star' : 'sphere';
            part(px, py, cz, shp, haloPalette[i % haloPalette.length], sc, 0, 0, a);
        }
        part(cx - 0.38, cy, cz + 0.25, 'sphere', '#111111', 4.15);
        part(cx + 0.58, cy + 0.24, cz - 0.42, 'flower', 'gradient', 5.4, 0, 0, PI / 8);
    }

    // 9. CABEZA ENTERRADA — Jardín Exterior (-25.5, -84) [Colossal half-buried Land Art head emerging from the meadow]
    {
        part(-25.5, 1.05, -84, BUILTIN_HEAD_ID, '#ffffff', 7.8, -0.46, 0.68, -0.34);
    }

    window.isGameInitialized = wasInitialized;
}

// Restore locally cached .OBJ models on load
try {
    const cachedModels = JSON.parse(localStorage.getItem(OBJ_STORAGE_KEY) || '{}');
    for (const mid in cachedModels) {
        const m = cachedModels[mid];
        if (m && m.id && m.text) {
            registerCustomObjModel(m.id, m.name || 'modelo.obj', m.text, false, false);
        }
    }
} catch (e) {}

function applyUrlDeepLink() {
    try {
        const params = new URLSearchParams(window.location.search);
        const atmo = params.get('atmo');
        if (atmo && ATMOSPHERE_CONFIG[atmo]) {
            setAtmosphere(atmo, true);
        }

        const rawX = params.get('x');
        const rawZ = params.get('z');
        if (rawX !== null && rawZ !== null) {
            const wx = parseFloat(rawX);
            const wz = parseFloat(rawZ);
            if (isFinite(wx) && isFinite(wz)) {
                const inGarden = wz < -50;
                const maxAbsX = inGarden ? 43.0 : 46.5;
                const clampedX = Math.max(-maxAbsX, Math.min(maxAbsX, wx));
                const clampedZ = Math.max(-111.5, Math.min(46.5, wz));

                // Prefer a slight viewing distance when targeting a sculpture/pedestal
                const nearPedestal = PEDESTAL_DATA.some(p => Math.hypot(p.x - clampedX, p.z - clampedZ) < 4.5);
                const offsets = nearPedestal
                    ? [[0, 6.2], [0, -6.2], [6.2, 0], [-6.2, 0], [4.5, 4.5], [-4.5, 4.5], [4.5, -4.5], [-4.5, -4.5]]
                    : [[0, 0], [0, 3.5], [0, -3.5], [3.5, 0], [-3.5, 0], [3.5, 3.5], [-3.5, 3.5]];

                let safePos = null;
                for (const [ox, oz] of offsets) {
                    const cz = Math.max(-112, Math.min(47, clampedZ + oz));
                    const limX = cz < -50 ? 43.5 : 47;
                    const cx = Math.max(-limX, Math.min(limX, clampedX + ox));
                    const candidate = new THREE.Vector3(cx, 1.7, cz);
                    const clearsPedestals = !PEDESTAL_DATA.some(p => Math.hypot(p.x - cx, p.z - cz) < 3.0);
                    if (!collidesAt(candidate) && clearsPedestals) {
                        safePos = candidate;
                        break;
                    }
                }
                if (!safePos) safePos = new THREE.Vector3(0, 1.7, inGarden ? -62 : 5);
                controls.getObject().position.copy(safePos);

                // Face the chosen target point (or northward into the garden/door)
                if (nearPedestal && (Math.abs(clampedX - safePos.x) > 0.2 || Math.abs(clampedZ - safePos.z) > 0.2)) {
                    const yaw = Math.atan2(-(clampedX - safePos.x), -(clampedZ - safePos.z));
                    controls.getObject().rotation.y = yaw;
                } else if (clampedZ <= -40) {
                    controls.getObject().rotation.y = 0; // look north toward door/garden
                }
            }
        }
    } catch (e) {}
}

function loadBuiltinHeadModel() {
    fetch('models/giant_head.obj?v=20261214u')
        .then(res => {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.text();
        })
        .then(objText => {
            const { geometry, triangles } = parseObjToGeometry(objText);
            geometry.computeBoundingBox();
            geometry.computeBoundingSphere();
            geometries[BUILTIN_HEAD_ID] = geometry;
            SHAPE_LABELS[BUILTIN_HEAD_ID] = 'CABEZA GIGANTE';
            placedObjects.forEach(mesh => {
                if (mesh.userData && mesh.userData.type === BUILTIN_HEAD_ID) {
                    mesh.geometry = geometry;
                    if (mesh.material) {
                        mesh.material.side = THREE.DoubleSide;
                        mesh.material.needsUpdate = true;
                    }
                }
            });
            customModels[BUILTIN_HEAD_ID] = {
                id: BUILTIN_HEAD_ID,
                name: 'Cabeza Gigante (.obj)',
                text: '',
                triangles,
                geometry,
                isBuiltin: true
            };
            renderObjLibraryList();
        })
        .catch(err => {
            console.warn('No se pudo cargar models/giant_head.obj:', err);
        });
}

loadBuiltinHeadModel();
initPreplacedArt();
applyUrlDeepLink();
updateActionHint();
animate();
window.isGameInitialized = true;
