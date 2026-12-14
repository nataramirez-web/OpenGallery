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
    }
    updatePlayerCount();
});

socket.on('player_moved', (data) => {
    if (otherPlayers[data.id]) {
        otherPlayers[data.id].position.set(data.state.x, data.state.y, data.state.z);
        otherPlayers[data.id].rotation.set(0, data.state.ry || 0, 0);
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
        delete otherPlayers[id];
    }
    updatePlayerCount();
});

// Track other players only for the Museum Map & visitor counter (no 3D capsule avatars in the gallery)
function addPlayerAvatar(id, state) {
    if (typeof THREE === 'undefined') return;
    otherPlayers[id] = {
        position: new THREE.Vector3(state.x || 0, state.y || 1.7, state.z || 5),
        rotation: new THREE.Euler(0, state.ry || 0, 0)
    };
}

// Broadcast player movement periodically (only when multiplayer server is active)
if (isMultiplayerAvailable) {
    setInterval(() => {
        if (typeof camera !== 'undefined' && typeof controls !== 'undefined') {
            const pos = controls.getObject().position;
            const rot = camera.rotation;
            socket.emit('player_move', {
                x: pos.x, y: pos.y, z: pos.z,
                rx: rot.x, ry: rot.y, rz: rot.z
            });
        }
    }, 50);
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
