import { shuffle, randStr } from './utils.js';

const all_cameras = [
    { id: 1,     url: "http://home.lan:20100/stream/1",   snapshot: "http://home.lan:20100/image/1",  time: "day"  },
    { id: 3,     url: "http://home.lan:20100/stream/3",   snapshot: "http://home.lan:20100/image/3",  time: "both" },
    { id: 5,     url: "http://home.lan:20100/stream/5",   snapshot: "http://home.lan:20100/image/5",  time: "both" },
    { id: 'd0',  url: "http://10.0.0.80:8080/camera-0",  snapshot: "http://10.0.0.80:8080/camera-0.jpg",  time: "both" },
    { id: 'd1a', url: "http://10.0.0.80:8080/camera-1a", snapshot: "http://10.0.0.80:8080/camera-1a.jpg", time: "both" },
    { id: 'd1b', url: "http://10.0.0.80:8080/camera-1b", snapshot: "http://10.0.0.80:8080/camera-1b.jpg", time: "both" },
    { id: 'd2',  url: "http://10.0.0.80:8080/camera-2",  snapshot: "http://10.0.0.80:8080/camera-2.jpg",  time: "both" },
    { id: 'd3',  url: "http://10.0.0.80:8080/camera-3",  snapshot: "http://10.0.0.80:8080/camera-3.jpg",  time: "both" },
    { id: 'd4',  url: "http://10.0.0.80:8080/camera-4",  snapshot: "http://10.0.0.80:8080/camera-4.jpg",  time: "both" },
    { id: 'd5',  url: "http://10.0.0.80:8080/camera-5",  snapshot: "http://10.0.0.80:8080/camera-5.jpg",  time: "both" },
];
let activated_cameras = [];
let lastManualSelection = null;

try {
    const storedActivatedCameras = localStorage.getItem('activated_cameras');
    if (storedActivatedCameras) {
        activated_cameras = JSON.parse(storedActivatedCameras);
    }

    const storedLastManualSelection = localStorage.getItem('lastManualSelection');
    if (storedLastManualSelection) {
        lastManualSelection = parseInt(storedLastManualSelection, 10);
    }
} catch (e) {
    console.error("Error loading from localStorage", e);
}


const modeCount = 2;
let mode = 0;
let cam = 0;
let daylight = true;
let lastMessage = Date.now();

// Camera state management
let cameraStates = {};
let cachedCameraImages = {};
const CACHE_REFRESH_INTERVAL = 3600000; // 1 hour in milliseconds

// Camera health tracking — removes offline cameras from rotation
const HEALTH_CHECK_INTERVAL = 60000; // 60s between probes
const OFFLINE_THRESHOLD = 3; // consecutive failures before removal
let cameraHealth = {}; // { [url]: { failCount, offline } }

// Motion events from vision_server are display-selection signals. Events from
// the last minute are mandatory; older events bias weighted camera selection.
const MOTION_REQUIRED_WINDOW = 60000;
const MOTION_WEIGHTED_WINDOW = 15 * 60 * 1000;
const MOTION_EXPIRY_INTERVAL = 5000;
let motionActivity = {}; // { [url]: lastMotionAt }

const DETECTION_ONLY_CAMERA_HOST = '10.0.150.0';
const PORCH_ALERT_CAMERA_ID = 'camera-4';

const pingEl = document.getElementById('ping');
const pingMenuEl = document.getElementById('pingMenu');
const pingMenuCloseEl = document.getElementById('pingMenuClose');
const cameraControlsEl = document.getElementById('cameraControls');
const alertEl = document.getElementById('alert');
const alertTextEl = document.getElementById('alertText');
const alertCameraEl = document.getElementById('alertCamera');
const alertCameraImgEl = document.getElementById('alertCameraImg');
const alertCameraLabelEl = document.getElementById('alertCameraLabel');
const logEl = document.getElementById('log');
const logTextEl = document.getElementById('logText');
const showEl = document.getElementById('show');
const showImgEl = document.getElementById('showImg');
const singleEl = document.getElementById('single');
const singleImgEl = document.getElementById('singleImg');
const singleLabelEl = document.getElementById('singleLabel');
const multiEl = document.getElementById('multi');
const multiImgEls = [
    document.getElementById("multiImg0"),
    document.getElementById("multiImg1"),
    document.getElementById("multiImg2"),
    document.getElementById("multiImg3")
];
const multiLabelEls = [
    document.getElementById("multiLabel0"),
    document.getElementById("multiLabel1"),
    document.getElementById("multiLabel2"),
    document.getElementById("multiLabel3")
];
const newsContainerEl = document.getElementById('newsContainer');

let intervals = {
    single: null,
    multi: null,
    mode: null,
    daylight: null,
    keepalive: null,
    news: null,
    cameraActivation: null,
    cameraImageCache: null,
    healthCheck: null,
    streamMonitor: null,
    motionExpiry: null,
};

let timeouts = {
    alert: null,
    log: null,
    show: null,
    periodicRestart: null,
    pinned: null,
};

// Pinned camera mode — long-press locks a single camera for 5 minutes
const LONG_PRESS_THRESHOLD = 500;
const PINNED_DURATION = 5 * 60 * 1000;
let pinnedCamera = null;

// URLs that have successfully loaded at least one frame. Test card is
// only shown for cameras not in this set (i.e. newly added to rotation).
let cameraHasLoaded = new Set();

const TEST_CARD_SRC = 'test_card.jpg';
const SNAPSHOT_POLL_INTERVAL = 1000;
const POLL_FAIL_THRESHOLD = 10;
const POLL_TIMEOUT = 8000;
const PROBE_TIMEOUT = 5000;

function withCacheBuster(url) {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}rand=${randStr(8)}`;
}

function createStreamState(slot, index, imgEl, labelEl) {
    return {
        slot,
        index,
        imgEl,
        labelEl,
        generation: 0,
        cameraUrl: null,
        pollTimeout: null,
        lastFrameAt: 0,
        startedAt: 0,
    };
}

const singleStreamState = createStreamState('single', null, singleImgEl, singleLabelEl);
const alertStreamState = createStreamState('alert', null, alertCameraImgEl, alertCameraLabelEl);
const multiStreamStates = multiImgEls.map((imgEl, index) => (
    createStreamState('multi', index, imgEl, multiLabelEls[index])
));

async function fetchCameraStatuses() {
    try {
        const response = await fetch('camera-status');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error('Failed to fetch camera statuses', error);
        return null;
    }
}

async function fetchDahnersStatuses() {
    try {
        const response = await fetch('dahners-status');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        const byId = {};
        if (data.cameras) {
            for (const cam of data.cameras) {
                // Map "camera-0" → "d0", "camera-1a" → "d1a", etc.
                const id = 'd' + cam.name.replace('camera-', '');
                byId[id] = { online: cam.connected && cam.status === 'live' };
            }
        }
        return byId;
    } catch (error) {
        console.error('Failed to fetch Dahners statuses', error);
        return null;
    }
}

function getCameraHealth(url) {
    if (!cameraHealth[url]) {
        cameraHealth[url] = { failCount: 0, offline: false, pollFailCount: 0 };
    }
    return cameraHealth[url];
}

let healthCheckRunning = false;
async function checkCameraHealth() {
    if (healthCheckRunning) return;
    healthCheckRunning = true;
    let stateChanged = false;

    try {
        const [statuses, dahnersStatuses] = await Promise.all([
            fetchCameraStatuses(),
            fetchDahnersStatuses(),
        ]);

        for (const cam of all_cameras) {
            if (!activated_cameras.includes(cam.url)) continue;

            const health = getCameraHealth(cam.url);
            const isDahners = String(cam.id).startsWith('d');
            const streamStatus = isDahners
                ? (dahnersStatuses ? dahnersStatuses[String(cam.id)] : undefined)
                : (statuses ? statuses[String(cam.id)] : undefined);
            const online = streamStatus !== undefined
                ? !!(streamStatus && streamStatus.online)
                : await probeCameraDirect(cam);

            if (online) {
                const wasOffline = health.offline;
                health.failCount = 0;
                health.offline = false;
                if (wasOffline) {
                    console.log(`Camera ${cam.id} back online`);
                    stateChanged = true;
                }
            } else {
                health.failCount++;
                if (health.failCount >= OFFLINE_THRESHOLD && !health.offline) {
                    health.offline = true;
                    cameraHasLoaded.delete(cam.url);
                    console.log(`Camera ${cam.id} marked offline after ${health.failCount} failures`);
                    stateChanged = true;
                }
            }
        }

        if (stateChanged) {
            refreshCurrentMode(true);
        }
    } finally {
        healthCheckRunning = false;
    }
}


function checkDaylight() {
    const now = new Date();
    const times = SunCalc.getTimes(now, 52.3, -1.5);
    const newDaylight = now > times.sunrise && now < times.sunset;
    if (newDaylight !== daylight) {
        daylight = newDaylight;
        updateActivatedCameras();
    }
}

function periodicRestart() {
    const now = new Date();
    let restartAt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), 0, 5);
    if (restartAt.getUTCHours() % 4 !== 0) {
        restartAt.setUTCHours(restartAt.getUTCHours() + 4 - (restartAt.getUTCHours() % 4));
    }

    let delay = restartAt - now;
    if (delay < 0) {
        delay += 4 * 3600 * 1000; // Next restart interval
    }

    console.log(`Restarting in ${delay}ms`);
    timeouts.periodicRestart = setTimeout(() => window.location.reload(), delay);
}

function getCameraLabel(cameraUrl) {
    const camera = all_cameras.find((cam) => cam.url === cameraUrl);
    if (camera) {
        return `CAM-${camera.id}`;
    }

    const cameraId = cameraUrl.split('/').pop();
    return `CAM-${cameraId}`;
}

function getCameraByStreamId(streamId) {
    const id = String(streamId);
    const direct = all_cameras.find((cam) => String(cam.id) === id);
    if (direct) return direct;

    if (id.startsWith('camera-')) {
        const dahnersId = 'd' + id.replace('camera-', '');
        return all_cameras.find((cam) => String(cam.id) === dahnersId);
    }

    return null;
}

function resolveCameraUrlFromStream(stream) {
    if (stream === undefined || stream === null) return null;

    const value = String(stream);
    if (/^https?:\/\//.test(value)) {
        const known = all_cameras.find((cam) => (
            cam.url === value ||
            cam.snapshot === value ||
            `${cam.url}.jpg` === value
        ));
        return known ? known.url : value;
    }

    const known = getCameraByStreamId(value);
    if (known) return known.url;

    return `http://home.lan:20100/stream/${value}`;
}

function getNotificationStream(msg = {}) {
    return msg.stream ?? msg.url ?? msg.stream_id ?? msg.camera_url ?? msg.camera ?? msg.id;
}

function isDetectionOnlyCameraUrl(cameraUrl) {
    if (!cameraUrl) return false;

    try {
        return new URL(cameraUrl).hostname === DETECTION_ONLY_CAMERA_HOST;
    } catch (error) {
        return String(cameraUrl).includes(DETECTION_ONLY_CAMERA_HOST);
    }
}

function getMotionAge(cameraUrl, now = Date.now()) {
    const lastMotionAt = motionActivity[cameraUrl];
    if (!lastMotionAt) return Infinity;
    return now - lastMotionAt;
}

function getMotionWeight(cameraUrl, now = Date.now()) {
    const age = getMotionAge(cameraUrl, now);
    if (age > MOTION_WEIGHTED_WINDOW) return 0;

    const recency = 1 - (Math.max(0, age) / MOTION_WEIGHTED_WINDOW);
    return 1 + (recency * 12);
}

function getMotionCameras(maxAge, now = Date.now()) {
    return Object.entries(motionActivity)
        .filter(([url, lastMotionAt]) => (
            now - lastMotionAt <= maxAge &&
            !isDetectionOnlyCameraUrl(url) &&
            !getCameraHealth(url).offline
        ))
        .sort((a, b) => b[1] - a[1])
        .map(([url]) => url);
}

function getRequiredMotionCameras(now = Date.now()) {
    return getMotionCameras(MOTION_REQUIRED_WINDOW, now);
}

function getWeightedMotionCameras(now = Date.now()) {
    return getMotionCameras(MOTION_WEIGHTED_WINDOW, now);
}

function getDisplayCameras() {
    const motionCameras = getWeightedMotionCameras();
    const activeCameras = getActiveCameras();
    const seen = new Set(motionCameras);

    return [
        ...motionCameras,
        ...activeCameras.filter((url) => !seen.has(url)),
    ];
}

function getWeightedCameraCandidates(exclude = new Set(), now = Date.now()) {
    return getDisplayCameras()
        .filter((url) => (
            !exclude.has(url) &&
            !isDetectionOnlyCameraUrl(url) &&
            !getCameraHealth(url).offline
        ))
        .map((url) => {
            const baseWeight = activated_cameras.includes(url) ? 1 : 0;
            const motionWeight = getMotionWeight(url, now);
            return { url, weight: baseWeight + motionWeight };
        })
        .filter((candidate) => candidate.weight > 0);
}

function chooseWeightedCamera(exclude = new Set()) {
    const candidates = getWeightedCameraCandidates(exclude);
    const totalWeight = candidates.reduce((total, candidate) => total + candidate.weight, 0);
    if (totalWeight <= 0) return null;

    let pick = Math.random() * totalWeight;
    for (const candidate of candidates) {
        pick -= candidate.weight;
        if (pick <= 0) return candidate.url;
    }

    return candidates[candidates.length - 1].url;
}

function expireMotionActivity() {
    const now = Date.now();

    Object.entries(motionActivity).forEach(([url, lastMotionAt]) => {
        if (now - lastMotionAt > MOTION_WEIGHTED_WINDOW) {
            delete motionActivity[url];
        }
    });
}

function recordMotionEvent(msg) {
    const stream = getNotificationStream(msg);
    const cameraUrl = resolveCameraUrlFromStream(stream);
    if (!cameraUrl) return;
    if (isDetectionOnlyCameraUrl(cameraUrl)) return;

    const health = getCameraHealth(cameraUrl);
    health.failCount = 0;
    health.pollFailCount = 0;
    health.offline = false;
    motionActivity[cameraUrl] = Date.now();

    if (isCameraOnScreen(cameraUrl)) return;

    if (mode === 1 && multiEl.style.display !== 'none') {
        ensureMultiCameraVisible(cameraUrl);
        return;
    }

    setSingleImage(cameraUrl);
}

function recordDetectionEvent(msg) {
    const stream = getNotificationStream(msg);
    const cameraUrl = resolveCameraUrlFromStream(stream);
    if (!cameraUrl) return;

    const duration = msg.duration || 30000;
    show(cameraUrl, duration);
}

function getFallbackLabelEl(slot, index = null) {
    if (slot === 'single') return singleLabelEl;
    if (slot === 'alert') return alertCameraLabelEl;
    return multiLabelEls[index];
}

function hideFallbackLabel(slot, index = null) {
    const labelEl = getFallbackLabelEl(slot, index);
    if (!labelEl) return;

    labelEl.textContent = '';
    labelEl.style.display = 'none';
}

function showFallbackLabel(cameraUrl, slot, index = null) {
    const labelEl = getFallbackLabelEl(slot, index);
    if (!labelEl) return;

    labelEl.textContent = getCameraLabel(cameraUrl);
    labelEl.style.display = 'block';
}

function getSnapshotUrl(cameraUrl) {
    const camera = all_cameras.find((cam) => cam.url === cameraUrl);
    const base = camera ? camera.snapshot : `http://home.lan:20100/image/${cameraUrl.split('/').pop()}`;
    return withCacheBuster(base);
}

function probeCameraDirect(cam) {
    if (cam.url === cam.snapshot) {
        // Streaming cameras are assumed always online
        return Promise.resolve(true);
    }
    return new Promise((resolve) => {
        const img = new Image();
        let done = false;
        const finish = (ok) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            img.onload = null;
            img.onerror = null;
            img.src = '';
            resolve(ok);
        };
        const timer = setTimeout(() => finish(false), PROBE_TIMEOUT);
        img.onload = () => finish(true);
        img.onerror = () => finish(false);
        img.src = withCacheBuster(cam.snapshot);
    });
}

function stopStream(streamState, clearImage = false) {
    clearTimeout(streamState.pollTimeout);
    streamState.pollTimeout = null;

    streamState.cameraUrl = null;
    streamState.lastFrameAt = 0;
    streamState.startedAt = 0;

    streamState.imgEl.onload = null;
    streamState.imgEl.onerror = null;

    if (clearImage) {
        streamState.imgEl.removeAttribute('src');
        streamState.imgEl.style.display = 'none';
    }

    hideFallbackLabel(streamState.slot, streamState.index);
}

function pollSnapshot(streamState, cameraUrl, generation) {
    if (generation !== streamState.generation) return;

    const img = new Image();
    const url = getSnapshotUrl(cameraUrl);
    let settled = false;

    const handleSuccess = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutTimer);
        if (generation !== streamState.generation) return;

        const health = getCameraHealth(cameraUrl);
        health.pollFailCount = 0;

        streamState.imgEl.src = url;
        streamState.imgEl.style.display = 'block';
        streamState.lastFrameAt = Date.now();
        cameraHasLoaded.add(cameraUrl);
        hideFallbackLabel(streamState.slot, streamState.index);

        streamState.pollTimeout = setTimeout(() => {
            pollSnapshot(streamState, cameraUrl, generation);
        }, SNAPSHOT_POLL_INTERVAL);
    };

    const handleFailure = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutTimer);
        img.onload = null;
        img.onerror = null;
        img.src = '';
        if (generation !== streamState.generation) return;

        const health = getCameraHealth(cameraUrl);
        health.pollFailCount = (health.pollFailCount || 0) + 1;

        if (health.pollFailCount >= POLL_FAIL_THRESHOLD && !health.offline) {
            health.offline = true;
            health.failCount = OFFLINE_THRESHOLD;
            cameraHasLoaded.delete(cameraUrl);
            console.log(`Camera ${getCameraLabel(cameraUrl)} offline - no frames after ${health.pollFailCount} poll attempts`);
            refreshCurrentMode(true);
            return;
        }

        if (!cameraHasLoaded.has(cameraUrl)) {
            showFallbackLabel(cameraUrl, streamState.slot, streamState.index);
            streamState.imgEl.src = TEST_CARD_SRC;
        }

        streamState.pollTimeout = setTimeout(() => {
            pollSnapshot(streamState, cameraUrl, generation);
        }, SNAPSHOT_POLL_INTERVAL * 3);
    };

    const timeoutTimer = setTimeout(handleFailure, POLL_TIMEOUT);
    img.onload = handleSuccess;
    img.onerror = handleFailure;
    img.src = url;
}

function isStreamingCamera(cameraUrl) {
    const cam = all_cameras.find(c => c.url === cameraUrl);
    return cam && cam.url === cam.snapshot;
}

function startStream(streamState, cameraUrl) {
    stopStream(streamState, false);

    streamState.generation += 1;
    streamState.cameraUrl = cameraUrl;
    streamState.startedAt = Date.now();
    streamState.lastFrameAt = 0;

    if (!cameraHasLoaded.has(cameraUrl)) {
        streamState.imgEl.src = TEST_CARD_SRC;
        showFallbackLabel(cameraUrl, streamState.slot, streamState.index);
    }
    streamState.imgEl.style.display = 'block';

    if (isStreamingCamera(cameraUrl)) {
        streamState.imgEl.src = cameraUrl;
        streamState.lastFrameAt = Date.now();
        cameraHasLoaded.add(cameraUrl);
        hideFallbackLabel(streamState.slot, streamState.index);
    } else {
        pollSnapshot(streamState, cameraUrl, streamState.generation);
    }
}

function monitorStreamState(streamState) {
    if (!streamState.cameraUrl) return;

    const now = Date.now();
    if (streamState.lastFrameAt === 0 && now - streamState.startedAt >= 10000) {
        showFallbackLabel(streamState.cameraUrl, streamState.slot, streamState.index);
        streamState.imgEl.src = TEST_CARD_SRC;
    }
}

function monitorStreams() {
    monitorStreamState(singleStreamState);
    multiStreamStates.forEach(monitorStreamState);
}

function getVisibleMultiCameras() {
    return multiStreamStates
        .map((streamState) => streamState.cameraUrl)
        .filter((cameraUrl) => cameraUrl);
}

function getVisibleMultiCameraSet() {
    return new Set(getVisibleMultiCameras());
}

function isCameraOnScreen(cameraUrl) {
    return singleStreamState.cameraUrl === cameraUrl ||
        multiStreamStates.some((streamState) => streamState.cameraUrl === cameraUrl);
}

function startStreamIfChanged(streamState, cameraUrl) {
    if (streamState.cameraUrl === cameraUrl) return false;
    startStream(streamState, cameraUrl);
    return true;
}

function findLeastRecentMultiSlot(protectedUrls = new Set()) {
    const slots = multiStreamStates.map((streamState, index) => ({ streamState, index }));
    const empty = slots.find(({ streamState }) => !streamState.cameraUrl);
    if (empty) return empty.index;

    let candidates = slots.filter(({ streamState }) => !protectedUrls.has(streamState.cameraUrl));
    if (candidates.length === 0) {
        candidates = slots;
    }

    candidates.sort((a, b) => {
        const aLastMotion = motionActivity[a.streamState.cameraUrl] || 0;
        const bLastMotion = motionActivity[b.streamState.cameraUrl] || 0;
        return aLastMotion - bLastMotion;
    });

    return candidates[0]?.index ?? 0;
}

function ensureMultiCameraVisible(cameraUrl) {
    if (!cameraUrl || getCameraHealth(cameraUrl).offline) return false;
    if (getVisibleMultiCameraSet().has(cameraUrl)) return false;

    const protectedUrls = new Set(getRequiredMotionCameras());
    protectedUrls.delete(cameraUrl);
    const index = findLeastRecentMultiSlot(protectedUrls);
    return startStreamIfChanged(multiStreamStates[index], cameraUrl);
}

function fillEmptyMultiSlots() {
    let changed = false;

    multiStreamStates.forEach((streamState) => {
        if (streamState.cameraUrl) return;

        const visible = getVisibleMultiCameraSet();
        const cameraUrl = chooseWeightedCamera(visible);
        if (!cameraUrl) return;

        changed = startStreamIfChanged(streamState, cameraUrl) || changed;
    });

    return changed;
}

function rotateOneMultiSlotByWeight() {
    const visible = getVisibleMultiCameraSet();
    const cameraUrl = chooseWeightedCamera(visible);
    if (!cameraUrl) return false;

    const protectedUrls = new Set(getRequiredMotionCameras());
    const index = findLeastRecentMultiSlot(protectedUrls);
    return startStreamIfChanged(multiStreamStates[index], cameraUrl);
}

function drawMulti({ allowWeightedSwap = true } = {}) {
    const cams = getDisplayCameras();
    console.log('drawMulti() called - display cameras:', cams);

    if (cams.length < multiStreamStates.length) {
        multiStreamStates.forEach((streamState) => stopStream(streamState, true));
        switchMode(0);
        return;
    }

    let changed = false;
    getRequiredMotionCameras().forEach((cameraUrl) => {
        changed = ensureMultiCameraVisible(cameraUrl) || changed;
    });

    changed = fillEmptyMultiSlots() || changed;

    if (allowWeightedSwap && !changed) {
        rotateOneMultiSlotByWeight();
    }

    console.log('drawMulti() - finished updating img elements');
}

function setSingleImage(cameraUrl) {
    startStreamIfChanged(singleStreamState, cameraUrl);
}

function drawSingle() {
    const motionCams = getRequiredMotionCameras();
    const cams = getDisplayCameras();

    if (cams.length === 0) {
        cam = -1;
        stopStream(singleStreamState, true);
        return;
    }

    if (motionCams.length > 0) {
        cam = cams.indexOf(motionCams[0]);
        setSingleImage(motionCams[0]);
        return;
    }

    const weightedCamera = chooseWeightedCamera();
    if (weightedCamera) {
        cam = cams.indexOf(weightedCamera);
        setSingleImage(weightedCamera);
        return;
    }

    cam = (cam + 1) % cams.length;
    setSingleImage(cams[cam]);
}

function multiMode() {
    stopStream(singleStreamState, true);
    drawMulti();
    clearInterval(intervals.multi);
    clearInterval(intervals.single);
    intervals.multi = setInterval(drawMulti, 29900);

    multiEl.style.display = 'block';
    singleEl.style.display = 'none';
}

function singleMode() {
    multiStreamStates.forEach((streamState) => stopStream(streamState, true));
    drawSingle();
    clearInterval(intervals.single);
    clearInterval(intervals.multi);
    intervals.single = setInterval(drawSingle, 29900);

    singleEl.style.display = 'block';
    multiEl.style.display = 'none';
}

function switchMode(newMode) {
    const activeCameras = getDisplayCameras();

    // Force single mode when less than 4 cameras are active
    if (activeCameras.length < 4) {
        mode = 0;
    } else {
        mode = newMode === undefined ? (mode + 1) % modeCount : newMode;
    }

    if (mode === 0) {
        singleMode();
    } else {
        multiMode();
    }
}

function shouldShowPorchAlertCamera(msg = {}) {
    const values = [
        msg.text,
        msg.type,
        msg.name,
        msg.source,
        msg.alert,
        msg.location,
        msg.event,
    ];
    const haystack = values
        .filter((value) => value !== undefined && value !== null)
        .join(' ')
        .toLowerCase();

    return haystack.includes('porch') || haystack.includes('doorbell');
}

function showAlertCamera() {
    const cameraUrl = resolveCameraUrlFromStream(PORCH_ALERT_CAMERA_ID);
    if (!cameraUrl) return;

    alertEl.classList.add('alert-with-camera');
    if (alertCameraEl) {
        alertCameraEl.style.display = 'block';
    }
    startStream(alertStreamState, cameraUrl);
}

function hideAlertCamera() {
    stopStream(alertStreamState, true);
    alertEl.classList.remove('alert-with-camera');
    if (alertCameraEl) {
        alertCameraEl.style.display = 'none';
    }
}

function alert(text, color = '#CCC', msg = {}) {
    alertTextEl.textContent = text;
    alertEl.style.backgroundColor = color;
    alertEl.style.opacity = 1;

    if (shouldShowPorchAlertCamera({ ...msg, text })) {
        showAlertCamera();
    } else {
        hideAlertCamera();
    }

    clearTimeout(timeouts.alert);
    timeouts.alert = setTimeout(() => {
        alertEl.style.opacity = 0;
        hideAlertCamera();
    }, 10000);
}

function log(text, color = '#CCC') {
    logTextEl.textContent = text;
    logEl.style.backgroundColor = color;
    logEl.style.opacity = 1;

    clearTimeout(timeouts.log);
    timeouts.log = setTimeout(() => {
        logEl.style.opacity = 0;
    }, 10000);
}

function show(url, duration = 30000) {
    showImgEl.src = url;
    showEl.style.opacity = 1;

    clearTimeout(timeouts.show);
    timeouts.show = setTimeout(() => {
        showEl.style.opacity = 0;
        showImgEl.removeAttribute('src');
    }, duration);
}

function keepAlive() {
    const age = Date.now() - lastMessage;
    if (age > 300000) {
        window.location.reload();
    } else if (age > 120000) {
        listenForEvents();
    }
}

async function fetchNews() {
    try {
        const response = await fetch('news');
        if (!response.ok) throw new Error('Failed to fetch news');
        const newsItems = await response.json();
        drawTicker(newsItems);
    } catch (error) {
        console.error('Error fetching news:', error);
    }
}

function drawTicker(newsItems) {
    newsContainerEl.innerHTML = ''; // Clear
    newsItems.forEach(item => {
        const newsEl = document.createElement('span');
        newsEl.innerHTML = item.text;
        newsEl.className = 'news-content';
        if (item.type === 'breaking') {
            newsEl.className = 'news-content breaking';
        }
        newsContainerEl.appendChild(newsEl);
    });

    // Calculate speed of scrolling
    const contentWidth = newsContainerEl.scrollWidth;
    const speed = 100;
    const duration = contentWidth / speed;
    const animationName = 'slide-left-custom';

    // Remove existing animation style
    if (document.getElementById('news-animation')) {
        document.getElementById('news-animation').remove();
    }

    // Create a new animation style
    const styleSheet = document.createElement('style');
    styleSheet.id = 'news-animation';
    styleSheet.type = 'text/css';
    styleSheet.innerHTML = `
        @keyframes ${animationName} {
            from {
                transform: translateX(100%);
            }
            to {
                transform: translateX(-${contentWidth}px);
            }
        }
    `;
    document.head.appendChild(styleSheet);

    // Apply the dynamically created animation and duration
    newsContainerEl.style.animationName = animationName;
    newsContainerEl.style.animationDuration = `${duration}s`;
    newsContainerEl.style.animationTimingFunction = 'linear';
    newsContainerEl.style.animationIterationCount = 'infinite';
}


function initializeCameraStates() {
    all_cameras.forEach(cam => {
        cameraStates[cam.id] = {
            active: activated_cameras.includes(cam.url),
            manuallySet: lastManualSelection !== null,
        };
    });
}

function cacheCameraImage(cam) {
    return new Promise((resolve) => {
        const img = new Image();
        const imageUrl = withCacheBuster(cam.snapshot);

        img.onload = () => {
            img.onload = null;
            img.onerror = null;
            img.src = '';
            cachedCameraImages[cam.id] = {
                url: imageUrl,
                timestamp: Date.now(),
                loaded: true
            };
            resolve(true);
        };

        img.onerror = () => {
            img.onload = null;
            img.onerror = null;
            img.src = '';
            resolve(false);
        };

        img.src = imageUrl;
    });
}

async function refreshCameraImageCache() {
    console.log('Refreshing camera image cache...');
    const snapshotCameras = all_cameras.filter(cam => cam.url !== cam.snapshot);
    const cachePromises = snapshotCameras.map(cam => cacheCameraImage(cam));
    await Promise.all(cachePromises);
    console.log('Camera image cache refreshed');
}

function getCachedImageUrl(cam) {
    const cached = cachedCameraImages[cam.id];
    if (cached && cached.loaded) {
        return cached.url;
    }
    return withCacheBuster(cam.snapshot);
}

function createCameraButtons() {
    cameraControlsEl.innerHTML = ''; // Clear existing buttons

    all_cameras.forEach(cam => {
        const button = document.createElement('button');
        button.className = 'camera-button';
        button.id = `camera-button-${cam.id}`;

        const imageUrl = getCachedImageUrl(cam);
        button.style.backgroundImage = `url(${imageUrl})`;

        button.innerHTML = `
            <div class="camera-status"></div>
            CAM ${cam.id}
        `;

        button.onclick = () => toggleCameraState(cam.id);
        cameraControlsEl.appendChild(button);
    });

    updateCameraButtonStates(true); // Check availability when creating buttons (opening menu)
}

function toggleCameraState(camId) {
    if (!cameraStates[camId]) return;

    cameraStates[camId].active = !cameraStates[camId].active;
    cameraStates[camId].manuallySet = true;
    const camUrl = all_cameras.find(c => c.id === camId)?.url;
    if (camUrl) {
        cameraHealth[camUrl] = { failCount: 0, offline: false };
    }
    lastManualSelection = Date.now();
    localStorage.setItem('lastManualSelection', lastManualSelection);

    // Update activated_cameras based on manual selection
    activated_cameras = all_cameras.filter(cam => cameraStates[cam.id].active).map(cam => cam.url);
    localStorage.setItem('activated_cameras', JSON.stringify(activated_cameras));

    updateCameraButtonStates(false); // Update visual state only, don't check availability
    refreshCurrentMode(true);
}

function updateCameraButtonStates(checkAvailability = false) {
    all_cameras.forEach(cam => {
        const button = document.getElementById(`camera-button-${cam.id}`);
        if (!button) return;

        if (!cameraStates[cam.id]) {
            cameraStates[cam.id] = { active: false, manuallySet: false };
        }

        button.classList.remove('active', 'inactive', 'unavailable');

        if (cameraStates[cam.id].active) {
            button.classList.add('active');
        } else {
            button.classList.add('inactive');
        }
    });

    if (checkAvailability) {
        Promise.all([fetchCameraStatuses(), fetchDahnersStatuses()]).then(([statuses, dahnersStatuses]) => {
            all_cameras.forEach(cam => {
                const button = document.getElementById(`camera-button-${cam.id}`);
                if (!button) return;
                const isDahners = String(cam.id).startsWith('d');
                const source = isDahners ? dahnersStatuses : statuses;
                if (!source) return;
                const streamStatus = source[String(cam.id)];
                if (!streamStatus || !streamStatus.online) {
                    button.classList.remove('active', 'inactive');
                    button.classList.add('unavailable');
                }
            });
        });
    }
}

function refreshCurrentMode(resetSingleIndex = false) {
    console.log('refreshCurrentMode() called - resetSingleIndex:', resetSingleIndex, 'mode:', mode);

    const activeCameras = getDisplayCameras();

    // Force single mode when less than 4 cameras are active
    if (activeCameras.length < 4) {
        mode = 0;
    }

    if (resetSingleIndex) {
        if (mode === 0) {
            cam = -1;
        }
    }

    if (mode === 0) {
        console.log('refreshCurrentMode() - calling drawSingle()');
        singleMode();
    } else {
        console.log('refreshCurrentMode() - calling drawMulti()');
        multiMode();
    }
}

function hasManualCameraSelection() {
    return lastManualSelection !== null;
}

function getActiveCameras() {
    const healthy = activated_cameras.filter(url => (
        !isDetectionOnlyCameraUrl(url) &&
        !getCameraHealth(url).offline
    ));
    console.log('getActiveCameras() - returning:', healthy);
    return healthy;
}

function updateActivatedCameras() {
    const now = Date.now();
    const manualSelectionTimeout = 3 * 60 * 60 * 1000; // 3 hours

    if (lastManualSelection && (now - lastManualSelection < manualSelectionTimeout)) {
        // Manual selection is active, do nothing
        return;
    }

    // No recent manual selection, update based on time of day
    if (lastManualSelection !== null) {
        lastManualSelection = null; // Reset manual selection
        localStorage.removeItem('lastManualSelection');
    }

    const currentDaylight = daylight;
    activated_cameras = all_cameras.filter(cam => {
        if (currentDaylight) {
            return cam.time === 'day' || cam.time === 'both';
        } else {
            return cam.time === 'night' || cam.time === 'both';
        }
    }).map(cam => cam.url);
    localStorage.setItem('activated_cameras', JSON.stringify(activated_cameras));

    // Update cameraStates to reflect the new activated cameras
    all_cameras.forEach(cam => {
        if (!cameraStates[cam.id]) {
            cameraStates[cam.id] = {
                active: false,
                manuallySet: false,
            };
        }
        cameraStates[cam.id].active = activated_cameras.includes(cam.url);
        cameraStates[cam.id].manuallySet = false;
    });

    updateCameraButtonStates(false); // Don't check availability in periodic updates
    refreshCurrentMode(true);
}

function showPingMenu() {
    pingMenuEl.classList.add('visible');
    createCameraButtons();
}

function hidePingMenu() {
    pingMenuEl.classList.remove('visible');
    window.location.reload();
}

function animatePing() {
    pingEl.classList.add('animated');
    setTimeout(() => {
        pingEl.classList.remove('animated');
    }, 1000);
}

function listenForEvents() {
    let eventSource = new EventSource('events');
    eventSource.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        lastMessage = Date.now();

        animatePing();

        if (msg._channel) {
            const cbName = `event_${msg._channel}_cb`;
            console.log(cbName);

            if (typeof window[cbName] === 'function') {
                window[cbName](msg);
            }
        }
    };
}

// SSE event callbacks — the listener dispatches to window.event_<channel>_cb
window.event_alert_cb = (msg) => alert(msg.text, msg.color, msg);
window.event_log_cb = (msg) => log(msg.text, msg.color);
window.event_motion_cb = (msg) => recordMotionEvent(msg);
window.event_detection_cb = (msg) => recordDetectionEvent(msg);
window.event_show_cb = (msg) => {
    let streamUrl;
    if (/^https?:\/\//.test(msg.stream)) {
        streamUrl = msg.stream;
    } else {
        const known = all_cameras.find((c) => String(c.id) === String(msg.stream));
        streamUrl = known ? known.url : `http://home.lan:20100/stream/${msg.stream}`;
    }
    show(streamUrl, msg.duration || 30000);
};
window.event_reload_cb = () => window.location.reload();

// Setup intervals
intervals.keepalive = setInterval(keepAlive, 1000);
intervals.mode = setInterval(switchMode, 300000);
intervals.daylight = setInterval(checkDaylight, 300000);
intervals.news = setInterval(fetchNews, 300000);
intervals.cameraActivation = setInterval(updateActivatedCameras, 60000);
intervals.cameraImageCache = setInterval(refreshCameraImageCache, CACHE_REFRESH_INTERVAL);
intervals.healthCheck = setInterval(checkCameraHealth, HEALTH_CHECK_INTERVAL);
intervals.streamMonitor = setInterval(monitorStreams, 1000);
intervals.motionExpiry = setInterval(expireMotionActivity, MOTION_EXPIRY_INTERVAL);


async function initialHealthCheck() {
    const [statuses, dahnersStatuses] = await Promise.all([
        fetchCameraStatuses(),
        fetchDahnersStatuses(),
    ]);

    for (const cam of all_cameras) {
        if (!activated_cameras.includes(cam.url)) continue;

        const isDahners = String(cam.id).startsWith('d');
        const streamStatus = isDahners
            ? (dahnersStatuses ? dahnersStatuses[String(cam.id)] : undefined)
            : (statuses ? statuses[String(cam.id)] : undefined);
        let online;
        if (streamStatus !== undefined) {
            online = !!(streamStatus && streamStatus.online);
        } else {
            online = await probeCameraDirect(cam);
        }

        if (!online) {
            const health = getCameraHealth(cam.url);
            health.failCount = OFFLINE_THRESHOLD;
            health.offline = true;
            console.log(`Camera ${cam.id} offline at startup`);
        }
    }
}

// Initialization
checkDaylight();
initializeCameraStates();
updateActivatedCameras();
listenForEvents();
periodicRestart();
fetchNews();
refreshCameraImageCache();

initialHealthCheck().then(() => {
    switchMode();
});


pingEl.onclick = () => showPingMenu();
pingMenuCloseEl.onclick = () => hidePingMenu();

// Touch interaction — tap cycles cameras, long-press pins a stream full-screen

function getCameraUrlFromTarget(target) {
    const li = target.closest('#multi ul li');
    if (li) {
        const lis = Array.from(multiEl.querySelectorAll('ul li'));
        const index = lis.indexOf(li);
        if (index >= 0 && multiStreamStates[index]) {
            return multiStreamStates[index].cameraUrl;
        }
    }
    if (target.closest('#single')) {
        return singleStreamState.cameraUrl;
    }
    return null;
}

function pinCamera(cameraUrl) {
    if (!cameraUrl) return;
    pinnedCamera = cameraUrl;

    clearInterval(intervals.single);
    clearInterval(intervals.multi);
    clearInterval(intervals.mode);

    multiStreamStates.forEach((ss) => stopStream(ss, true));
    setSingleImage(cameraUrl);
    singleEl.style.display = 'block';
    multiEl.style.display = 'none';

    clearTimeout(timeouts.pinned);
    timeouts.pinned = setTimeout(unpinCamera, PINNED_DURATION);
}

function unpinCamera() {
    pinnedCamera = null;
    clearTimeout(timeouts.pinned);
    timeouts.pinned = null;

    intervals.mode = setInterval(switchMode, 300000);
    refreshCurrentMode(true);
}

function handleTap() {
    if (pinnedCamera) {
        const cams = getDisplayCameras();
        if (cams.length === 0) return;
        const idx = cams.indexOf(pinnedCamera);
        const next = (idx + 1) % cams.length;
        pinnedCamera = cams[next];
        setSingleImage(pinnedCamera);
        clearTimeout(timeouts.pinned);
        timeouts.pinned = setTimeout(unpinCamera, PINNED_DURATION);
        return;
    }
    if (mode === 0) {
        drawSingle();
    } else {
        multiStreamStates.forEach((ss) => stopStream(ss, true));
        drawMulti();
    }
}

function handleLongPress(cameraUrl) {
    if (pinnedCamera) {
        unpinCamera();
    } else {
        pinCamera(cameraUrl);
    }
}

let touchState = { startTime: 0, timer: null, longPressed: false };

function onPointerDown(e) {
    if (pingMenuEl.classList.contains('visible')) return;
    if (e.target.closest('#ping')) return;

    touchState.longPressed = false;
    touchState.startTime = Date.now();
    const target = e.target;

    touchState.timer = setTimeout(() => {
        touchState.longPressed = true;
        const cameraUrl = getCameraUrlFromTarget(target);
        handleLongPress(cameraUrl);
    }, LONG_PRESS_THRESHOLD);
}

function onPointerUp(e) {
    clearTimeout(touchState.timer);
    if (touchState.longPressed) return;
    if (Date.now() - touchState.startTime < 50) return;

    handleTap();
}

function onPointerCancel() {
    clearTimeout(touchState.timer);
    touchState.longPressed = false;
}

[singleEl, multiEl].forEach((el) => {
    el.addEventListener('touchstart', onPointerDown, { passive: true });
    el.addEventListener('touchend', onPointerUp);
    el.addEventListener('touchcancel', onPointerCancel);
    el.addEventListener('touchmove', onPointerCancel);
    el.addEventListener('mousedown', onPointerDown);
    el.addEventListener('mouseup', onPointerUp);
    el.addEventListener('mouseleave', onPointerCancel);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
});

// Export functionalities if needed
export { alert, log, show, switchMode, keepAlive };
