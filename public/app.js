// Global variables
let map;
let ws;
let stats = {};
let totalTransactions = 0;
let totalVolume = 0;
let recentTransactions = [];
let activeFilter = 'ALL';
const MAX_RECENT_TRANSACTIONS = 50;

// Cryptocurrency configuration
const cryptoConfig = {
    XRP: { name: 'Ripple', color: '#23292F', symbol: 'XRP' },
    XLM: { name: 'Stellar', color: '#14B6E7', symbol: 'XLM' },
    XDC: { name: 'XDC Network', color: '#6FAFE6', symbol: 'XDC' },
    HBAR: { name: 'Hedera', color: '#222222', symbol: 'HBAR' },
    FLR: { name: 'Flare', color: '#E84142', symbol: 'FLR' },
    SOLO: { name: 'Sologenic', color: '#4A5568', symbol: 'SOLO' },
    BTC: { name: 'Bitcoin', color: '#F7931A', symbol: 'BTC' }
};

// Initialize the map
function initMap() {
    map = L.map('map', {
        center: [20, 0],
        zoom: 2,
        minZoom: 2,
        maxZoom: 6,
        worldCopyJump: true,
        zoomControl: true,
        attributionControl: false
    });

    // Add dark theme tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19
    }).addTo(map);

    console.log('Map initialized');
}

// Initialize WebSocket connection
function initWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;

    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        console.log('WebSocket connected');
        updateConnectionStatus(true);
    };

    ws.onmessage = (event) => {
        const message = JSON.parse(event.data);

        if (message.type === 'transaction') {
            handleTransaction(message.data);
        } else if (message.type === 'stats') {
            updateStats(message.data);
        }
    };

    ws.onclose = () => {
        console.log('WebSocket disconnected');
        updateConnectionStatus(false);
        setTimeout(initWebSocket, 3000);
    };

    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        updateConnectionStatus(false);
    };
}

// Update connection status indicator
function updateConnectionStatus(connected) {
    const statusElement = document.getElementById('connectionStatus');
    if (connected) {
        statusElement.className = 'status-dot connected';
    } else {
        statusElement.className = 'status-dot';
    }
}

// Handle incoming transaction
function handleTransaction(transaction) {
    // Filter check
    if (activeFilter !== 'ALL' && transaction.symbol !== activeFilter) {
        return;
    }

    // Add transaction to recent list
    recentTransactions.unshift(transaction);
    if (recentTransactions.length > MAX_RECENT_TRANSACTIONS) {
        recentTransactions.pop();
    }

    // Update transaction feed
    updateTransactionFeed();

    // Visualize on map with arc animation
    visualizeTransactionWithArc(transaction);

    // Update global stats
    totalTransactions++;
    totalVolume += parseFloat(transaction.value);
    updateGlobalStats();
}

// Visualize transaction with animated arc
function visualizeTransactionWithArc(transaction) {
    const { lat, lon, color, symbol, amount, value } = transaction;

    // Generate a random destination (simulate money flow)
    const destinations = [
        { lat: 40.7128, lon: -74.0060 }, // New York
        { lat: 51.5074, lon: -0.1278 }, // London
        { lat: 35.6762, lon: 139.6503 }, // Tokyo
        { lat: 1.3521, lon: 103.8198 }, // Singapore
        { lat: 48.8566, lon: 2.3522 } // Paris
    ];
    const destination = destinations[Math.floor(Math.random() * destinations.length)];

    // Create source marker with pulse effect
    const sourceMarker = L.circleMarker([lat, lon], {
        radius: 8,
        fillColor: color,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9
    }).addTo(map);

    // Create destination marker
    const destMarker = L.circleMarker([destination.lat, destination.lon], {
        radius: 6,
        fillColor: color,
        color: '#ffffff',
        weight: 1,
        opacity: 0.7,
        fillOpacity: 0.7
    }).addTo(map);

    // Create animated curve between points
    const latlngs = [
        [lat, lon],
        [destination.lat, destination.lon]
    ];

    const curve = L.polyline(latlngs, {
        color: color,
        weight: 2,
        opacity: 0.6,
        dashArray: '10, 10',
        className: 'transaction-arc'
    }).addTo(map);

    // Animate the curve using dash offset
    let dashOffset = 0;
    const animateInterval = setInterval(() => {
        dashOffset += 2;
        if (curve._path) {
            curve._path.style.strokeDashoffset = dashOffset;
        }
    }, 30);

    // Create floating amount at source
    createFloatingAmount(lat, lon, symbol, amount, value, color);

    // Create popup for source marker
    const popupContent = `
        <div style="color: #fff; font-family: sans-serif; min-width: 150px;">
            <strong style="color: ${color}; font-size: 1.1em;">${symbol}</strong><br>
            <div style="margin: 0.5em 0;">
                Amount: <strong>${formatNumber(amount)} ${symbol}</strong><br>
                Value: <strong style="color: #10b981;">$${formatNumber(value)}</strong><br>
                Location: <strong>${transaction.location}</strong>
            </div>
        </div>
    `;
    sourceMarker.bindPopup(popupContent);

    // Remove markers and curve after animation
    setTimeout(() => {
        clearInterval(animateInterval);
        map.removeLayer(sourceMarker);
        map.removeLayer(destMarker);
        map.removeLayer(curve);
    }, 4000);

    // Create expanding pulse effect
    createPulseEffect(lat, lon, color);
}

// Create pulse effect at location
function createPulseEffect(lat, lon, color) {
    const pulseCircle = L.circle([lat, lon], {
        color: color,
        fillColor: color,
        fillOpacity: 0.3,
        radius: 100000,
        weight: 2
    }).addTo(map);

    let scale = 1;
    let opacity = 0.6;
    const pulseInterval = setInterval(() => {
        scale += 0.15;
        opacity -= 0.04;

        pulseCircle.setStyle({
            fillOpacity: Math.max(0, opacity),
            opacity: Math.max(0, opacity)
        });

        pulseCircle.setRadius(100000 * scale);

        if (opacity <= 0) {
            clearInterval(pulseInterval);
            map.removeLayer(pulseCircle);
        }
    }, 50);
}

// Create floating amount text
function createFloatingAmount(lat, lon, symbol, amount, value, color) {
    const point = map.latLngToContainerPoint([lat, lon]);

    const floatingDiv = document.createElement('div');
    floatingDiv.className = 'floating-amount';
    floatingDiv.style.left = point.x + 'px';
    floatingDiv.style.top = point.y + 'px';
    floatingDiv.style.color = color;
    floatingDiv.innerHTML = `
        <div style="font-weight: 700;">$${formatNumber(value)}</div>
        <div style="font-size: 0.8em; opacity: 0.8;">${formatNumber(amount)} ${symbol}</div>
    `;

    document.getElementById('floatingAmounts').appendChild(floatingDiv);

    setTimeout(() => {
        floatingDiv.remove();
    }, 3000);
}

// Update transaction feed
function updateTransactionFeed() {
    const feedElement = document.getElementById('transactionsList');
    if (!feedElement) return;

    feedElement.innerHTML = '';

    recentTransactions.slice(0, 20).forEach(transaction => {
        const item = document.createElement('div');
        item.className = 'transaction-item';
        item.style.borderLeftColor = transaction.color;

        item.innerHTML = `
            <div class="transaction-header">
                <span class="transaction-crypto">${transaction.symbol}</span>
                <span class="transaction-value">$${formatNumber(transaction.value)}</span>
            </div>
            <div class="transaction-details">
                ${formatNumber(transaction.amount)} ${transaction.symbol} @ $${parseFloat(transaction.price).toFixed(4)}
            </div>
            <div class="transaction-details">
                <span class="transaction-location">${transaction.location}</span> • ${getTimeAgo(transaction.timestamp)}
            </div>
        `;

        feedElement.appendChild(item);
    });
}

// Update statistics display
function updateStats(newStats) {
    stats = newStats;
    renderStatsGrid();
}

// Render statistics grid
function renderStatsGrid() {
    const gridElement = document.getElementById('statsGrid');
    if (!gridElement) return;

    gridElement.innerHTML = '';

    Object.keys(cryptoConfig).forEach(symbol => {
        const config = cryptoConfig[symbol];
        const stat = stats[symbol] || { totalVolume: 0, transactionCount: 0, lastPrice: 0, averageValue: 0 };

        const card = document.createElement('div');
        card.className = 'stat-card';
        card.style.borderLeft = `3px solid ${config.color}`;

        card.innerHTML = `
            <div class="stat-card-header">
                <span class="stat-crypto-name">${config.name}</span>
                <span class="stat-crypto-symbol">${symbol}</span>
            </div>
            <div class="stat-card-body">
                <div class="stat-item-small">
                    <span class="stat-item-label">Price</span>
                    <span class="stat-item-value">$${formatNumber(stat.lastPrice)}</span>
                </div>
                <div class="stat-item-small">
                    <span class="stat-item-label">Transactions</span>
                    <span class="stat-item-value">${formatNumber(stat.transactionCount)}</span>
                </div>
                <div class="stat-item-small">
                    <span class="stat-item-label">Volume</span>
                    <span class="stat-item-value">$${formatNumber(stat.totalVolume)}</span>
                </div>
                <div class="stat-item-small">
                    <span class="stat-item-label">Avg Value</span>
                    <span class="stat-item-value">$${formatNumber(stat.averageValue)}</span>
                </div>
            </div>
        `;

        gridElement.appendChild(card);
    });
}

// Update global statistics
function updateGlobalStats() {
    const totalTxElement = document.getElementById('totalTransactions');
    const totalVolElement = document.getElementById('totalVolume');

    if (totalTxElement) {
        totalTxElement.textContent = formatNumber(totalTransactions);
    }

    if (totalVolElement) {
        totalVolElement.textContent = '$' + formatNumber(totalVolume);
    }
}

// Format number for display
function formatNumber(num) {
    const number = parseFloat(num);
    if (isNaN(number)) return '0';
    if (number >= 1000000) {
        return (number / 1000000).toFixed(2) + 'M';
    } else if (number >= 1000) {
        return (number / 1000).toFixed(2) + 'K';
    } else if (number >= 1) {
        return number.toFixed(2);
    } else {
        return number.toFixed(6);
    }
}

// Get time ago string
function getTimeAgo(timestamp) {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);

    if (seconds < 60) return 'just now';
    if (seconds < 3600) return Math.floor(seconds / 60) + 'm ago';
    if (seconds < 86400) return Math.floor(seconds / 3600) + 'h ago';
    return Math.floor(seconds / 86400) + 'd ago';
}

// Initialize UI event handlers
function initUI() {
    // Stats panel toggle
    const statsToggle = document.getElementById('statsToggle');
    const statsPanel = document.getElementById('statsPanel');

    if (statsToggle && statsPanel) {
        statsToggle.addEventListener('click', () => {
            statsPanel.classList.toggle('open');
        });
    }

    // Transactions panel toggle
    const transactionsToggle = document.getElementById('transactionsToggle');
    const transactionsOverlay = document.getElementById('transactionsOverlay');

    if (transactionsToggle && transactionsOverlay) {
        transactionsToggle.addEventListener('click', () => {
            transactionsOverlay.classList.toggle('open');
        });
    }

    // Crypto filter tabs
    const cryptoTabs = document.querySelectorAll('.crypto-tab');
    cryptoTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            // Remove active class from all tabs
            cryptoTabs.forEach(t => t.classList.remove('active'));

            // Add active class to clicked tab
            tab.classList.add('active');

            // Update active filter
            activeFilter = tab.dataset.crypto;

            // Clear recent transactions and restart
            recentTransactions = [];
            updateTransactionFeed();

            console.log('Filter changed to:', activeFilter);
        });
    });
}

// Initialize everything when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    console.log('LeakStream initializing...');

    initMap();
    initWebSocket();
    initUI();

    // Initialize with empty displays
    renderStatsGrid();
    updateTransactionFeed();
    updateGlobalStats();

    console.log('LeakStream ready!');
});
