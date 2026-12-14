const express = require('express');
const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require("socket.io");
const io = new Server(server, {
    maxHttpBufferSize: 10e6,
    cors: { origin: "*", methods: ["GET", "POST"] }
});
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.static('public', {
    etag: false,
    lastModified: false,
    setHeaders: (res) => {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    }
}));

// Almacenamiento de presets en memoria (y en archivo)
const PRESETS_FILE = path.join(__dirname, 'presets.json');
let presets = [];
if (fs.existsSync(PRESETS_FILE)) {
    presets = JSON.parse(fs.readFileSync(PRESETS_FILE, 'utf-8'));
}

// Almacenamiento persistente de imágenes subidas a los cuadros
const FRAMES_FILE = path.join(__dirname, 'frames.json');
let frames = {};
if (fs.existsSync(FRAMES_FILE)) {
    try {
        frames = JSON.parse(fs.readFileSync(FRAMES_FILE, 'utf-8'));
    } catch (e) {
        frames = {};
    }
}

// Almacenamiento persistente de modelos 3D .OBJ subidos
const MODELS_FILE = path.join(__dirname, 'models.json');
let models = {};
if (fs.existsSync(MODELS_FILE)) {
    try {
        models = JSON.parse(fs.readFileSync(MODELS_FILE, 'utf-8'));
    } catch (e) {
        models = {};
    }
}

let players = {};
let liveObjects = [];

io.on('connection', (socket) => {
    console.log('Un usuario se ha conectado:', socket.id);
    players[socket.id] = { x: 0, y: 1.7, z: 5, rx: 0, ry: 0, rz: 0 };

    // Enviar estado actual al nuevo jugador
    socket.emit('init_data', { presets, players, liveObjects, frames, models });
    
    // Avisar a todos que alguien entró
    socket.broadcast.emit('player_joined', { id: socket.id, state: players[socket.id] });

    socket.on('player_move', (state) => {
        players[socket.id] = state;
        socket.broadcast.emit('player_moved', { id: socket.id, state });
    });

    socket.on('save_preset', (presetData) => {
        if (!Array.isArray(presetData)) return;
        presets = [presetData]; // Keep only the latest state
        try {
            fs.writeFileSync(PRESETS_FILE, JSON.stringify(presets));
        } catch (e) {
            console.error('Error guardando presets.json:', e);
        }
        liveObjects = []; // Clear live objects once saved as a preset
        io.emit('preset_saved', presetData); // Notificar a todos
    });

    socket.on('reset_space', (presetData) => {
        if (!Array.isArray(presetData)) return;
        presets = [presetData];
        try {
            fs.writeFileSync(PRESETS_FILE, JSON.stringify(presets));
        } catch (e) {
            console.error('Error guardando presets.json:', e);
        }
        liveObjects = [];
        io.emit('preset_saved', presetData);
        socket.broadcast.emit('space_reset', presetData);
    });

    socket.on('add_object', (objData) => {
        if (objData && objData.id && !liveObjects.some(o => o.id === objData.id)) {
            liveObjects.push(objData);
            socket.broadcast.emit('object_added', objData);
        }
    });

    socket.on('edit_object', (objData) => {
        if (!objData || !objData.id) return;
        let updated = false;
        const liveIdx = liveObjects.findIndex(obj => obj.id === objData.id);
        if (liveIdx !== -1) {
            liveObjects[liveIdx] = objData;
            updated = true;
        }
        if (presets.length > 0 && Array.isArray(presets[0])) {
            const pIdx = presets[0].findIndex(obj => obj && obj.id === objData.id);
            if (pIdx !== -1) {
                presets[0][pIdx] = objData;
                updated = true;
                try {
                    fs.writeFileSync(PRESETS_FILE, JSON.stringify(presets));
                } catch (e) {
                    console.error('Error actualizando presets.json:', e);
                }
            }
        }
        if (!updated) {
            liveObjects.push(objData);
        }
        socket.broadcast.emit('object_edited', objData);
    });

    socket.on('remove_object', (objId) => {
        if (!objId) return;
        liveObjects = liveObjects.filter(obj => obj.id !== objId);
        if (presets.length > 0 && Array.isArray(presets[0])) {
            const prevLen = presets[0].length;
            presets[0] = presets[0].filter(obj => obj && obj.id !== objId);
            if (presets[0].length !== prevLen) {
                try {
                    fs.writeFileSync(PRESETS_FILE, JSON.stringify(presets));
                } catch (e) {
                    console.error('Error actualizando presets.json:', e);
                }
            }
        }
        socket.broadcast.emit('object_removed', objId);
    });

    socket.on('update_frame', ({ frameId, dataUrl }) => {
        if (!frameId || typeof frameId !== 'string') return;
        if (dataUrl) {
            frames[frameId] = dataUrl;
        } else {
            delete frames[frameId];
        }
        try {
            fs.writeFileSync(FRAMES_FILE, JSON.stringify(frames));
        } catch (e) {
            console.error('Error guardando frames.json:', e);
        }
        socket.broadcast.emit('frame_updated', { frameId, dataUrl: dataUrl || null });
    });

    socket.on('register_model', ({ id, name, text }) => {
        if (!id || !text || typeof id !== 'string' || typeof text !== 'string') return;
        models[id] = { id, name: name || 'modelo.obj', text };
        try {
            fs.writeFileSync(MODELS_FILE, JSON.stringify(models));
        } catch (e) {
            console.error('Error guardando models.json:', e);
        }
        socket.broadcast.emit('model_registered', models[id]);
    });

    socket.on('chat_message', (msg) => {
        io.emit('chat_message', { id: socket.id, msg });
    });

    socket.on('disconnect', () => {
        console.log('Usuario desconectado:', socket.id);
        delete players[socket.id];
        io.emit('player_left', socket.id);
    });
});

app.get('/health', (req, res) => res.status(200).json({ ok: true }));

server.listen(PORT, '0.0.0.0', () => {
    console.log(`=======================================`);
    console.log(`Servidor Multijugador iniciado`);
    console.log(`Puerto: ${PORT}`);
    console.log(`Abre en tu navegador: http://localhost:${PORT}`);
    console.log(`=======================================`);
});
