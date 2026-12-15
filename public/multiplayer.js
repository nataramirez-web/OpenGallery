const isMultiplayerAvailable = typeof io === 'function';
const customServerUrl = new URLSearchParams(window.location.search).get('server');
const socket = isMultiplayerAvailable
    ? (customServerUrl ? io(customServerUrl) : io())
    : {
          id: 'local',
          connected: false,
          on() {},
          off() {},
          emit() {}
      };
window.socket = socket;
window.isMultiplayerAvailable = isMultiplayerAvailable;

let allPresets = [];
const otherPlayers = {};
window.otherPlayers = otherPlayers;

// UI setup for Presets List
const presetsMenuHtml = `
<div id="presets-menu" class="hidden" style="position:fixed; inset:0; background:rgba(0,0,0,0.78); display:flex; justify-content:center; align-items:center; z-index:9999; backdrop-filter:blur(6px);">
    <div class="pause-content" style="background: #141418; border: 1px solid rgba(255,255,255,0.18); padding: 24px; text-align: center; width: 400px; border-radius: 6px;">
        <h2>PRESETS GUARDADOS</h2>
        <div id="presets-list" style="max-height:300px; overflow-y:auto; margin-bottom:16px; text-align:left; border: 1px solid rgba(255,255,255,0.1); padding: 10px; border-radius:4px;"></div>
        <button id="btn-close-presets" style="width: 100%; padding: 10px; background: #fff; color: #111; border: none; cursor: pointer; font-weight: bold;">VOLVER</button>
    </div>
</div>
`;
document.body.insertAdjacentHTML('beforeend', presetsMenuHtml);

const presetsMenu = document.getElementById('presets-menu');
const presetsList = document.getElementById('presets-list');

// Hijack the LOAD button
const btnLoad = document.getElementById('btn-load');
if (btnLoad) {
    btnLoad.innerText = "VER PRESETS";
    const newBtnLoad = btnLoad.cloneNode(true);
    btnLoad.parentNode.replaceChild(newBtnLoad, btnLoad);

    newBtnLoad.addEventListener('click', (e) => {
        e.stopPropagation();
        document.getElementById('pause-menu').classList.add('hidden');
        presetsMenu.classList.remove('hidden');
    });
}

document.getElementById('btn-close-presets').addEventListener('click', () => {
    presetsMenu.classList.add('hidden');
    document.getElementById('pause-menu').classList.remove('hidden');
});

function createPresetItem(preset, index) {
    const div = document.createElement('div');
    div.style.padding = '10px';
    div.style.borderBottom = '1px solid rgba(255,255,255,0.1)';
    div.style.display = 'flex';
    div.style.justifyContent = 'space-between';
    div.style.alignItems = 'center';

    const text = document.createElement('span');
    text.innerText = `Preset ${index + 1} (${preset.length} objetos)`;
    text.style.color = '#fff';
    text.style.fontSize = '13px';

    const btn = document.createElement('button');
    btn.innerText = 'CARGAR';
    btn.style.padding = '5px 12px';
    btn.style.fontSize = '11px';
    btn.style.background = '#e62e5c';
    btn.style.color = '#fff';
    btn.style.border = 'none';
    btn.style.borderRadius = '3px';
    btn.style.cursor = 'pointer';

    btn.addEventListener('click', () => {
        if (typeof placedObjects !== 'undefined' && typeof removeShape === 'function') {
            [...placedObjects].forEach(obj => removeShape(obj, true));
        }
        loadPresetToScene(preset);
        presetsMenu.classList.add('hidden');
        if (typeof controls !== 'undefined') controls.lock();
    });

    div.appendChild(text);
    div.appendChild(btn);
    return div;
}

function updatePresetsList(presets) {
    presetsList.innerHTML = '';
    if (presets.length === 0) {
        presetsList.innerHTML = '<div style="color:#888; text-align:center; padding:12px;">Aún no hay presets guardados.</div>';
    } else {
        presets.forEach((p, i) => {
            presetsList.appendChild(createPresetItem(p, i));
        });
    }
}

function loadPresetToScene(presetData, isRemote = true) {
    const seenIds = new Set(typeof placedObjects !== 'undefined' ? placedObjects.map(m => m.userData && m.userData.id) : []);
    const seenSignatures = new Set();

    presetData.forEach(obj => {
        if (!obj) return;
        if (obj.id && seenIds.has(obj.id)) return;

        // Prevent duplicated non-spray elements occupying the exact same position & scale
        if (obj.type !== 'spray') {
            const sig = `${obj.type}|${obj.color}|${Number(obj.scale || 1).toFixed(2)}|${Number(obj.px).toFixed(2)}|${Number(obj.py).toFixed(2)}|${Number(obj.pz).toFixed(2)}`;
            if (seenSignatures.has(sig)) return;
            seenSignatures.add(sig);
        }
        if (obj.id) seenIds.add(obj.id);

        const basePos = new THREE.Vector3(obj.px, obj.py, obj.pz);
        const normal = new THREE.Vector3(obj.nx || 0, obj.ny || 1, obj.nz || 0);
        const rot = new THREE.Euler(obj.rx || 0, obj.ry || 0, obj.rz || 0);
        const posOffset = new THREE.Vector3(obj.ox || 0, obj.oy || 0, obj.oz || 0);

        if (typeof placeShape === 'function') {
            const mesh = placeShape(basePos, normal, obj.type, obj.color, obj.scale || 1, rot, null, obj.op ?? 1.0, isRemote, obj.id);
            if (mesh) {
                // Keep exact saved basePosition & posOffset without double-adding normal offset
                mesh.userData.basePosition.copy(basePos);
                mesh.userData.posOffset.copy(posOffset);
                mesh.position.set(basePos.x + posOffset.x, basePos.y + posOffset.y, basePos.z + posOffset.z);
                mesh.scale.setScalar(obj.scale || 1);
            }
        }
    });
}

function isOutdatedGalleryPreset(preset) {
    if (!Array.isArray(preset) || preset.length === 0) return true;
    const hasMuseoV23 = preset.some(o => o && typeof o.id === 'string' && o.id.startsWith('museo_v23_'));
    if (hasMuseoV23) return false;
    // Upgrade previous gallery versions (v1..v22) or corrupted legacy duplicated presets automatically
    const hasPreviousVersion = preset.some(o => o && typeof o.id === 'string' && (
        o.id.startsWith('exhibit_') || o.id.startsWith('bio_v2_') || o.id.startsWith('curated_v3_') || o.id.startsWith('gallery_v4_') || o.id.startsWith('museo_v5_') || o.id.startsWith('museo_v6_') || o.id.startsWith('museo_v7_') || o.id.startsWith('museo_v8_') || o.id.startsWith('museo_v9_') || o.id.startsWith('museo_v10_') || o.id.startsWith('museo_v11_') || o.id.startsWith('museo_v12_') || o.id.startsWith('museo_v13_') || o.id.startsWith('museo_v14_') || o.id.startsWith('museo_v15_') || o.id.startsWith('museo_v16_') || o.id.startsWith('museo_v17_') || o.id.startsWith('museo_v18_') || o.id.startsWith('museo_v19_') || o.id.startsWith('museo_v20_') || o.id.startsWith('museo_v21_') || o.id.startsWith('museo_v22_')
    ));
    if (hasPreviousVersion) return true;
    const seen = new Set();
    let dupCount = 0;
    for (const o of preset) {
        if (!o || o.type === 'spray') continue;
        const k = `${o.type}|${Math.round(o.px)}|${Math.round(o.py)}|${Math.round(o.pz)}`;
        if (seen.has(k)) dupCount++;
        else seen.add(k);
    }
    return dupCount >= 10;
}

// Socket events
socket.on('init_data', (data) => {
    allPresets = data.presets || [];

    // Register all uploaded 3D .OBJ models BEFORE loading presets/live objects
    if (data.models && typeof window.registerCustomObjModel === 'function') {
        for (const mid in data.models) {
            const m = data.models[mid];
            if (m && m.id && m.text) {
                window.registerCustomObjModel(m.id, m.name || 'modelo.obj', m.text, false, false);
            }
        }
    }

    if (typeof placedObjects !== 'undefined' && typeof removeShape === 'function') {
        [...placedObjects].forEach(obj => removeShape(obj, true));
    }

    const latestPreset = allPresets.length > 0 ? allPresets[allPresets.length - 1] : null;

    if (latestPreset && !isOutdatedGalleryPreset(latestPreset)) {
        loadPresetToScene(latestPreset, true);
    } else {
        if (typeof initPreplacedArt === 'function') initPreplacedArt();
        if (typeof serializeMesh === 'function') {
            const freshData = placedObjects.map(serializeMesh);
            socket.emit('save_preset', freshData);
            allPresets = [freshData];
        }
    }

    updatePresetsList(allPresets);

    if (data.liveObjects && data.liveObjects.length > 0) {
        loadPresetToScene(data.liveObjects, true);
    }

    if (data.frames && typeof window.applyImageToFrame === 'function') {
        for (const frameId in data.frames) {
            if (data.frames[frameId]) {
                window.applyImageToFrame(frameId, data.frames[frameId], false);
            }
        }
    }

    // Clean up any stale avatars on reconnect
    for (const existingId in otherPlayers) {
        if (!data.players || !data.players[existingId]) {
            if (typeof scene !== 'undefined' && otherPlayers[existingId] && otherPlayers[existingId].isObject3D) {
                scene.remove(otherPlayers[existingId]);
            }
            delete otherPlayers[existingId];
        }
    }

    for (const id in data.players) {
        if (id !== socket.id && !otherPlayers[id]) {
            addPlayerAvatar(id, data.players[id]);
        }
    }
    updatePlayerCount();
});

socket.on('object_added', (obj) => {
    loadPresetToScene([obj], true);
});

socket.on('object_edited', (objData) => {
    if (typeof placedObjects !== 'undefined' && objData && objData.id) {
        const mesh = placedObjects.find(m => m.userData && m.userData.id === objData.id);
        if (mesh) {
            mesh.userData.color = objData.color;
            mesh.userData.targetScale = objData.scale;
            mesh.userData.basePosition.set(objData.px, objData.py, objData.pz);
            mesh.userData.baseRotation.set(objData.rx, objData.ry, objData.rz);
            mesh.rotation.set(objData.rx, objData.ry, objData.rz);
            mesh.userData.normal.set(objData.nx, objData.ny, objData.nz);
            mesh.userData.posOffset.set(objData.ox, objData.oy, objData.oz);
            mesh.userData.opacity = objData.op;
            mesh.position.set(objData.px + objData.ox, objData.py + objData.oy, objData.pz + objData.oz);

            if (typeof applyColorToMaterial === 'function') {
                applyColorToMaterial(mesh.material, objData.color);
            }
            if (mesh.material && typeof objData.op === 'number' && mesh.material.transparent) {
                mesh.material.opacity = objData.op;
            }
        }
    }
});

socket.on('object_removed', (objId) => {
    if (typeof placedObjects !== 'undefined' && typeof removeShape === 'function') {
        const mesh = placedObjects.find(m => m.userData && m.userData.id === objId);
        if (mesh) removeShape(mesh, true);
    }
});

socket.on('frame_updated', (data) => {
    if (data && data.frameId && typeof window.applyImageToFrame === 'function') {
        window.applyImageToFrame(data.frameId, data.dataUrl || null, false);
    }
});

socket.on('model_registered', (model) => {
    if (model && model.id && model.text && typeof window.registerCustomObjModel === 'function') {
        window.registerCustomObjModel(model.id, model.name || 'modelo.obj', model.text, false, false);
    }
});

socket.on('player_joined', (data) => {
    if (data.id !== socket.id && !otherPlayers[data.id]) {
        addPlayerAvatar(data.id, data.state);
        if (typeof showToast === 'function') {
            showToast(`VISITANTE ${data.id.substring(0, 4).toUpperCase()} ENTRÓ AL MUSEO`);
        }
    }
    updatePlayerCount();
});

socket.on('player_moved', (data) => {
    if (!data || data.id === socket.id) return;
    if (!otherPlayers[data.id]) {
        addPlayerAvatar(data.id, data.state || {});
        updatePlayerCount();
    }
    const avatar = otherPlayers[data.id];
    if (avatar && avatar.userData) {
        avatar.userData.targetPos.set(data.state.x, data.state.y, data.state.z);
        avatar.userData.targetYaw = data.state.ry || 0;
        avatar.userData.lastUpdate = performance.now();
    }
});

socket.on('preset_saved', (presetData) => {
    allPresets = [presetData];
    updatePresetsList(allPresets);
});

socket.on('space_reset', (presetData) => {
    if (typeof placedObjects !== 'undefined' && typeof removeShape === 'function') {
        [...placedObjects].forEach(obj => removeShape(obj, true));
    }
    if (Array.isArray(presetData)) {
        loadPresetToScene(presetData, true);
    }
    if (typeof showToast === 'function') {
        showToast('ESPACIO REINICIADO POR OTRO VISITANTE');
    }
});

socket.on('player_left', (id) => {
    if (otherPlayers[id]) {
        if (typeof scene !== 'undefined' && otherPlayers[id].isObject3D) {
            scene.remove(otherPlayers[id]);
        }
        delete otherPlayers[id];
    }
    updatePlayerCount();
});

// Sleek minimalist 3D Visitor Avatars visible throughout the museum & garden
const VISITOR_ACCENT_COLORS = ['#ff3366', '#88aa55', '#ff7e5f', '#cc0033', '#111111', '#e62e5c'];

function pickVisitorColor(id) {
    let hash = 0;
    const str = String(id || 'vis');
    for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) - hash) + str.charCodeAt(i);
        hash |= 0;
    }
    return VISITOR_ACCENT_COLORS[Math.abs(hash) % VISITOR_ACCENT_COLORS.length];
}

function createVisitorNameSprite(label, accentHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(18, 18, 22, 0.86)';
    ctx.beginPath();
    ctx.moveTo(22, 10);
    ctx.lineTo(234, 10);
    ctx.quadraticCurveTo(246, 10, 246, 22);
    ctx.lineTo(246, 42);
    ctx.quadraticCurveTo(246, 54, 234, 54);
    ctx.lineTo(22, 54);
    ctx.quadraticCurveTo(10, 54, 10, 42);
    ctx.lineTo(10, 22);
    ctx.quadraticCurveTo(10, 10, 22, 10);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Accent dot
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(34, 32, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 52, 33);

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false, toneMapped: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.45, 0.36, 1);
    return sprite;
}

function addPlayerAvatar(id, state) {
    if (typeof THREE === 'undefined') return;
    const accentHex = pickVisitorColor(id);
    const accentInt = parseInt(accentHex.replace('#', '0x'), 16);

    const group = new THREE.Group();
    const startX = (state && typeof state.x === 'number') ? state.x : 0;
    const startY = (state && typeof state.y === 'number') ? state.y : 1.7;
    const startZ = (state && typeof state.z === 'number') ? state.z : 5;
    const startYaw = (state && typeof state.ry === 'number') ? state.ry : 0;

    // Group origin sits at visitor eye height (y = 1.7 when standing) so feet touch y = 0 cleanly
    const bodyGroup = new THREE.Group();

    const ceramicWhiteMat = new THREE.MeshPhysicalMaterial({
        color: 0xfafafb,
        roughness: 0.32,
        metalness: 0.06,
        clearcoat: 0.5
    });
    const accentMat = new THREE.MeshPhysicalMaterial({
        color: accentInt,
        roughness: 0.28,
        metalness: 0.12,
        clearcoat: 0.6,
        emissive: accentInt,
        emissiveIntensity: 0.16
    });

    // Tapered sculptural gallery figure torso (local y from -1.58 to -0.52)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.28, 1.02, 24), ceramicWhiteMat);
    torso.position.y = -1.07;
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    // Rounded shoulders dome
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.195, 22, 16), ceramicWhiteMat);
    shoulders.position.y = -0.56;
    shoulders.scale.set(1.12, 0.78, 0.92);
    shoulders.castShadow = true;
    bodyGroup.add(shoulders);

    // Accent collar ring
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 12, 28), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = -0.46;
    bodyGroup.add(collar);

    // Floating sculptural head (eye level ~ -0.18 -> world 1.52..1.72)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 24, 20), ceramicWhiteMat);
    head.position.y = -0.16;
    head.castShadow = true;
    bodyGroup.add(head);

    // Directional gaze visor on front (-Z) so you clearly see where the visitor is looking
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.08), accentMat);
    visor.position.set(0, -0.14, -0.185);
    bodyGroup.add(visor);

    // Ground presence ring right beneath feet (local y = -1.66)
    const footRing = new THREE.Mesh(
        new THREE.RingGeometry(0.30, 0.39, 32),
        new THREE.MeshBasicMaterial({ color: accentInt, side: THREE.DoubleSide, transparent: true, opacity: 0.72, toneMapped: false })
    );
    footRing.rotation.x = -Math.PI / 2;
    footRing.position.y = -1.66;
    bodyGroup.add(footRing);

    group.add(bodyGroup);

    // Floating crisp nametag above the visitor's head
    const tag = createVisitorNameSprite(`VISITANTE ${String(id).substring(0, 4).toUpperCase()}`, accentHex);
    tag.position.set(0, 0.38, 0);
    group.add(tag);

    group.position.set(startX, startY, startZ);
    group.rotation.set(0, startYaw, 0);
    group.userData = {
        id,
        bodyGroup,
        footRing,
        targetPos: new THREE.Vector3(startX, startY, startZ),
        targetYaw: startYaw,
        bobPhase: Math.random() * Math.PI * 2,
        lastUpdate: performance.now()
    };

    if (typeof scene !== 'undefined') {
        scene.add(group);
    }
    otherPlayers[id] = group;
}

// Smooth 60fps avatar interpolation & walk/fly animation called from main.js animate()
window.updateOtherPlayers = function(delta, time) {
    const smoothPos = 1 - Math.exp(-12.0 * delta);
    const smoothRot = 1 - Math.exp(-14.0 * delta);
    for (const id in otherPlayers) {
        const av = otherPlayers[id];
        if (!av || !av.userData || !av.userData.targetPos) continue;

        const dist = av.position.distanceTo(av.userData.targetPos);
        av.position.lerp(av.userData.targetPos, smoothPos);

        // Shortest-angle yaw interpolation
        let diff = av.userData.targetYaw - av.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        av.rotation.y += diff * smoothRot;

        // Subtle natural stride bob when walking, gentle hover when flying
        const isMoving = dist > 0.04;
        const isFlying = av.position.y > 2.25;
        if (av.userData.bodyGroup) {
            if (isFlying) {
                av.userData.bodyGroup.position.y = Math.sin(time * 2.4 + av.userData.bobPhase) * 0.08;
            } else if (isMoving) {
                av.userData.bodyGroup.position.y = Math.abs(Math.sin(time * 9.0 + av.userData.bobPhase)) * 0.065;
            } else {
                av.userData.bodyGroup.position.y *= Math.max(0, 1 - delta * 8);
            }
        }
        if (av.userData.footRing) {
            av.userData.footRing.visible = !isFlying;
        }
    }
};

// Broadcast player movement periodically (only when multiplayer server is active)
const _mpLookDir = (typeof THREE !== 'undefined') ? new THREE.Vector3() : null;

function emitCurrentPlayerState() {
    if (!isMultiplayerAvailable || typeof camera === 'undefined' || typeof controls === 'undefined') return;
    const pos = controls.getObject().position;
    let yaw = controls.getObject().rotation.y || 0;
    if (_mpLookDir) {
        camera.getWorldDirection(_mpLookDir);
        if (Math.hypot(_mpLookDir.x, _mpLookDir.z) > 0.001) {
            yaw = Math.atan2(-_mpLookDir.x, -_mpLookDir.z);
        }
    }
    socket.emit('player_move', {
        x: pos.x,
        y: pos.y,
        z: pos.z,
        rx: camera.rotation.x || 0,
        ry: yaw,
        rz: 0
    });
}

if (isMultiplayerAvailable) {
    socket.on('connect', () => {
        emitCurrentPlayerState();
    });
    setInterval(emitCurrentPlayerState, 50);
} else {
    updatePlayerCount();
}

function updatePlayerCount() {
    const count = Object.keys(otherPlayers).length + 1;
    const el = document.getElementById('player-count');
    if (el) {
        const label = count.toString().padStart(2, '0');
        el.innerText = isMultiplayerAvailable ? label : `${label} · LOCAL`;
    }
}

// --- Chat Logic (Integrated cleanly with PointerLock) ---
const chatContainer = document.getElementById('chat-container');
const chatInput = document.getElementById('chat-input');
const chatMessages = document.getElementById('chat-messages');

let wasLockedBeforeChat = false;

function openChat() {
    window.isChatting = true;
    wasLockedBeforeChat = typeof controls !== 'undefined' && controls.isLocked;
    if (wasLockedBeforeChat) controls.unlock();
    if (typeof resetMovementKeys === 'function') resetMovementKeys();
    chatContainer.classList.add('chat-active');
    chatInput.focus();
}

function closeChat(relock = true) {
    window.isChatting = false;
    chatContainer.classList.remove('chat-active');
    chatInput.blur();
    if (relock && wasLockedBeforeChat && typeof controls !== 'undefined' && !isEditMode && !isMapOpen && !isStartScreenOpen) {
        controls.lock();
    }
    wasLockedBeforeChat = false;
}

document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 't' && document.activeElement !== chatInput && !isStartScreenOpen && !isMapOpen && !isFrameModalOpen && !isObjModalOpen && !isPostFxOpen) {
        e.preventDefault();
        openChat();
    }
});

chatInput.addEventListener('focus', () => {
    window.isChatting = true;
    chatContainer.classList.add('chat-active');
});

chatInput.addEventListener('blur', () => {
    window.isChatting = false;
    chatContainer.classList.remove('chat-active');
});

function appendChatMessage(author, msg, isMe) {
    const msgEl = document.createElement('div');
    const strong = document.createElement('strong');
    strong.style.color = isMe ? '#ffaa00' : '#88aa55';
    strong.textContent = `[${author}] `;
    msgEl.appendChild(strong);
    msgEl.appendChild(document.createTextNode(msg));
    chatMessages.appendChild(msgEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

chatInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
        const msg = chatInput.value.trim();
        if (msg.length > 0) {
            if (isMultiplayerAvailable) {
                socket.emit('chat_message', msg);
            } else {
                appendChatMessage('Tú', msg, true);
            }
            chatInput.value = '';
        }
        closeChat(true);
    } else if (e.key === 'Escape') {
        closeChat(true);
    }
});

socket.on('chat_message', (data) => {
    const isMe = data.id === socket.id;
    const author = isMe ? 'Tú' : 'Visitante ' + data.id.substring(0, 4);
    appendChatMessage(author, data.msg, isMe);
});
