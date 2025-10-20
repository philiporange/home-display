import { shuffle, randStr } from './utils.js';

const all_cameras = [
    { id: 1, url: "http://home.lan:20100/stream/1", time: "day" },
    { id: 2, url: "http://home.lan:20100/stream/2", time: "day" },
    { id: 3, url: "http://home.lan:20100/stream/3", time: "both" },
    { id: 4, url: "http://home.lan:20100/stream/4", time: "both" },
    { id: 5, url: "http://home.lan:20100/stream/5", time: "both" },
    { id: 6, url: "http://home.lan:20100/stream/6", time: "both" },
    { id: 7, url: "http://home.lan:20100/stream/7", time: "both" },
    { id: 8, url: "http://home.lan:20100/stream/8", time: "day" },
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

const pingEl = document.getElementById('ping');
const pingMenuEl = document.getElementById('pingMenu');
const pingMenuCloseEl = document.getElementById('pingMenuClose');
const cameraControlsEl = document.getElementById('cameraControls');
const alertEl = document.getElementById('alert');
const alertTextEl = document.getElementById('alertText');
const logEl = document.getElementById('log');
const logTextEl = document.getElementById('logText');
const showEl = document.getElementById('show');
const showImgEl = document.getElementById('showImg');
const singleEl = document.getElementById('single');
const singleImgEl = document.getElementById('singleImg');
const multiEl = document.getElementById('multi');
const multiImgEls = [
    document.getElementById("multiImg0"),
    document.getElementById("multiImg1"),
    document.getElementById("multiImg2"),
    document.getElementById("multiImg3")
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
};

let drawSingleRequestId = 0;

let timeouts = {
    alert: null,
    log: null,
    show: null,
    periodicRestart: null
};

function isCameraOnline(url) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = url + '?rand=' + randStr(8);
    });
}

function createErrorMessage(cameraNumber) {
    const errorDiv = document.createElement('div');
    errorDiv.className = 'camera-error';
    errorDiv.textContent = `Camera ${cameraNumber} Offline`;
    return errorDiv;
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

function drawMulti() {
    const cams = getActiveCameras();
    console.log('drawMulti() called - active cameras:', cams);

    if (cams.length === 0) {
        console.log('drawMulti() - no active cameras, clearing display');
        multiImgEls.forEach(img => {
            const parent = img.parentNode;
            const existingError = parent.querySelector('.camera-error');
            if (existingError) {
                existingError.remove();
            }
            img.removeAttribute('src');
            img.style.display = 'none';
        });
        return;
    }

    const shuffledCams = shuffle([...cams]);
    console.log('drawMulti() - shuffled cameras:', shuffledCams);
    multiImgEls.forEach((img, index) => {
        const parent = img.parentNode;
        const existingError = parent.querySelector('.camera-error');
        if (existingError) {
            existingError.remove();
        }

        let fallbackPool = [...shuffledCams];
        let cameraUrl = fallbackPool[index % fallbackPool.length];
        const assignCamera = (url) => {
            const cameraNumber = url.split('/').pop();
            img.onerror = () => {
                const errorMsg = createErrorMessage(cameraNumber);
                parent.appendChild(errorMsg);

                // Try the next available camera if any remain
                fallbackPool = fallbackPool.filter(candidate => candidate !== url);
                if (fallbackPool.length > 0) {
                    assignCamera(fallbackPool[0]);
                }
            };

            img.src = `${url}?rand=${randStr(8)}`;
            img.style.display = 'block';
        };

        assignCamera(cameraUrl);
    });
    console.log('drawMulti() - finished assigning cameras to img elements');
}

function setSingleImage(cameraUrl) {
    const cameraNumber = cameraUrl.split('/').pop();

    singleImgEl.onerror = () => {
        const existingError = singleEl.querySelector('.camera-error');
        if (!existingError) {
            singleEl.appendChild(createErrorMessage(cameraNumber));
        }
    };

    singleImgEl.src = `${cameraUrl}?rand=${randStr(8)}`;
    singleImgEl.style.display = 'block';

    const existingError = singleEl.querySelector('.camera-error');
    if (existingError) {
        existingError.remove();
    }
}

async function drawSingle() {
    const cams = getActiveCameras();

    if (cams.length === 0) {
        drawSingleRequestId++;
        cam = -1;
        const existingError = singleEl.querySelector('.camera-error');
        if (existingError) {
            existingError.remove();
        }
        singleImgEl.removeAttribute('src');
        singleImgEl.style.display = 'none';
        return;
    }

    cam = (cam + 1) % cams.length;
    const initialCameraUrl = cams[cam];
    setSingleImage(initialCameraUrl);

    const requestId = ++drawSingleRequestId;
    const onlineCams = await getOnlineCameras(cams);
    if (requestId !== drawSingleRequestId) {
        return;
    }

    if (onlineCams.length === 0) {
        const cameraNumber = initialCameraUrl.split('/').pop();
        const existingError = singleEl.querySelector('.camera-error');
        if (!existingError) {
            singleEl.appendChild(createErrorMessage(cameraNumber));
        }
        return;
    }

    if (!onlineCams.includes(initialCameraUrl)) {
        const fallbackCamera = onlineCams[0];
        const fallbackIndex = cams.indexOf(fallbackCamera);
        cam = fallbackIndex >= 0 ? fallbackIndex : 0;
        setSingleImage(fallbackCamera);
    }
}

function multiMode() {
    drawMulti();
    intervals.multi = setInterval(drawMulti, 29900);
    clearInterval(intervals.single);

    multiEl.style.display = 'initial';
    singleEl.style.display = 'none';
}

function singleMode() {
    drawSingle();
    intervals.single = setInterval(drawSingle, 29900);
    clearInterval(intervals.multi);

    singleEl.style.display = 'initial';
    multiEl.style.display = 'none';
}

function switchMode(newMode) {
    const activeCameras = getActiveCameras();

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

function alert(text, color = '#CCC') {
    alertTextEl.textContent = text;
    alertEl.style.backgroundColor = color;
    alertEl.style.opacity = 1;

    clearTimeout(timeouts.alert);
    timeouts.alert = setTimeout(() => {
        alertEl.style.opacity = 0;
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
        showImgEl.src = "#";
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
        const response = await fetch('/news');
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

function cacheCameraImage(cameraId) {
    return new Promise((resolve) => {
        const img = new Image();
        const imageUrl = `http://home.lan:20100/image/${cameraId}?rand=${randStr(8)}`;

        img.onload = () => {
            cachedCameraImages[cameraId] = {
                url: imageUrl,
                timestamp: Date.now(),
                loaded: true
            };
            console.log(`Cached image for camera ${cameraId}`);
            resolve(true);
        };

        img.onerror = () => {
            console.error(`Failed to cache image for camera ${cameraId}`);
            resolve(false);
        };

        img.src = imageUrl;
    });
}

async function refreshCameraImageCache() {
    console.log('Refreshing camera image cache...');
    const cachePromises = all_cameras.map(cam => cacheCameraImage(cam.id));
    await Promise.all(cachePromises);
    console.log('Camera image cache refreshed');
}

function getCachedImageUrl(cameraId) {
    const cached = cachedCameraImages[cameraId];
    if (cached && cached.loaded) {
        return cached.url;
    }
    // Fallback to a fresh fetch if not cached
    return `http://home.lan:20100/image/${cameraId}?rand=${randStr(8)}`;
}

function createCameraButtons() {
    cameraControlsEl.innerHTML = ''; // Clear existing buttons

    all_cameras.forEach(cam => {
        const button = document.createElement('button');
        button.className = 'camera-button';
        button.id = `camera-button-${cam.id}`;

        // Use cached image URL
        const imageUrl = getCachedImageUrl(cam.id);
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
    lastManualSelection = Date.now();
    localStorage.setItem('lastManualSelection', lastManualSelection);

    // Update activated_cameras based on manual selection
    activated_cameras = all_cameras.filter(cam => cameraStates[cam.id].active).map(cam => cam.url);
    localStorage.setItem('activated_cameras', JSON.stringify(activated_cameras));

    updateCameraButtonStates(false); // Update visual state only, don't check availability
    refreshCurrentMode(true);
}

function updateCameraButtonStates(checkAvailability = false) {
    console.log('updateCameraButtonStates() - checkAvailability:', checkAvailability);
    all_cameras.forEach(cam => {
        const button = document.getElementById(`camera-button-${cam.id}`);
        if (!button) return;

        // Ensure camera state exists
        if (!cameraStates[cam.id]) {
            cameraStates[cam.id] = {
                active: false,
                manuallySet: false,
            };
        }

        // Remove all state classes first
        button.classList.remove('active', 'inactive', 'unavailable');

        // Set visual state based on camera state first for immediate feedback
        if (cameraStates[cam.id].active) {
            button.classList.add('active');
        } else {
            button.classList.add('inactive');
        }

        // Only check camera availability if requested (when opening menu)
        if (checkAvailability) {
            console.log('updateCameraButtonStates() - checking availability for camera', cam.id);
            isCameraOnline(cam.url).then(isOnline => {
                // Only change to unavailable if the camera is truly offline
                if (!isOnline) {
                    button.classList.remove('active', 'inactive');
                    button.classList.add('unavailable');
                }
                // If camera is online, keep the current active/inactive state
            });
        }
    });
}

function refreshCurrentMode(resetSingleIndex = false) {
    console.log('refreshCurrentMode() called - resetSingleIndex:', resetSingleIndex, 'mode:', mode);

    const activeCameras = getActiveCameras();

    // Force single mode when less than 4 cameras are active
    if (activeCameras.length < 4) {
        mode = 0;
    }

    if (resetSingleIndex) {
        drawSingleRequestId++;
        if (mode === 0) {
            cam = -1;
        }
        console.log('refreshCurrentMode() - reset single index, drawSingleRequestId:', drawSingleRequestId, 'cam:', cam);
    }

    if (mode === 0) {
        console.log('refreshCurrentMode() - calling drawSingle()');
        drawSingle();
        // Reset the interval timer
        clearInterval(intervals.single);
        intervals.single = setInterval(drawSingle, 29900);
    } else {
        console.log('refreshCurrentMode() - calling drawMulti()');
        drawMulti();
        // Reset the interval timer
        clearInterval(intervals.multi);
        intervals.multi = setInterval(drawMulti, 29900);
    }
}

function hasManualCameraSelection() {
    return lastManualSelection !== null;
}

async function getOnlineCameras(cams) {
    const onlinePromises = cams.map(async cam => {
        const isOnline = await isCameraOnline(cam);
        return isOnline ? cam : null;
    });

    const results = await Promise.all(onlinePromises);
    return results.filter(cam => cam !== null);
}

function getActiveCameras() {
    console.log('getActiveCameras() - returning:', activated_cameras);
    return activated_cameras;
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

// Setup intervals
intervals.keepalive = setInterval(keepAlive, 1000);
intervals.mode = setInterval(switchMode, 300000);
intervals.daylight = setInterval(checkDaylight, 300000);
intervals.news = setInterval(fetchNews, 300000);
intervals.cameraActivation = setInterval(updateActivatedCameras, 60000);
intervals.cameraImageCache = setInterval(refreshCameraImageCache, CACHE_REFRESH_INTERVAL);


// Initialization calls
checkDaylight();
initializeCameraStates();
updateActivatedCameras();
switchMode();
listenForEvents();
periodicRestart();
fetchNews();
refreshCameraImageCache(); // Initial cache load


pingEl.onclick = () => showPingMenu();
pingMenuCloseEl.onclick = () => hidePingMenu();

// Export functionalities if needed
export { alert, log, show, switchMode, keepAlive };