// Global variables
let map;
let ws;
let stats = {};
let totalTransactions = 0;
let totalVolume = 0;
let recentTransactions = [];
const MAX_RECENT_TRANSACTIONS = 20;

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
        zoomControl: true
    });

    // Add dark theme tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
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

        // Attempt to reconnect after 3 seconds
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
        statusElement.textContent = 'Connected';
        statusElement.className = 'status-indicator connected';
    } else {
        statusElement.textContent = 'Disconnected';
        statusElement.className = 'status-indicator disconnected';
    }
}

// Handle incoming transaction
function handleTransaction(transaction) {
    // Add transaction to recent list
    recentTransactions.unshift(transaction);
    if (recentTransactions.length > MAX_RECENT_TRANSACTIONS) {
        recentTransactions.pop();
    }

    // Update transaction feed
    updateTransactionFeed();

    // Visualize on map
    visualizeTransaction(transaction);

    // Update global stats
    totalTransactions++;
    totalVolume += parseFloat(transaction.value);
    updateGlobalStats();
}

// Visualize transaction on map
function visualizeTransaction(transaction) {
    const { lat, lon, color, symbol, amount, value } = transaction;

    // Create a pulsing circle marker
    const circle = L.circle([lat, lon], {
        color: color,
        fillColor: color,
        fillOpacity: 0.6,
        radius: 50000 + (parseFloat(value) * 100),
        weight: 2
    }).addTo(map);

    // Create popup
    const popupContent = `
        <div style="color: #000; font-family: sans-serif;">
            <strong style="color: ${color};">${symbol}</strong><br>
            Amount: ${formatNumber(amount)} ${symbol}<br>
            Value: $${formatNumber(value)}<br>
            Location: ${transaction.location}
        </div>
    `;
    circle.bindPopup(popupContent);

    // Animate and remove after 3 seconds
    setTimeout(() => {
        map.removeLayer(circle);
    }, 3000);

    // Add a marker that fades out
    const marker = L.circleMarker([lat, lon], {
        radius: 8,
        fillColor: color,
        color: '#fff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.8
    }).addTo(map);

    // Fade out animation
    let opacity = 1;
    const fadeInterval = setInterval(() => {
        opacity -= 0.05;
        if (opacity <= 0) {
            clearInterval(fadeInterval);
            map.removeLayer(marker);
        } else {
            marker.setStyle({ opacity: opacity, fillOpacity: opacity });
        }
    }, 100);
}

// Update transaction feed
function updateTransactionFeed() {
    const feedElement = document.getElementById('transactionList');
    feedElement.innerHTML = '';

    recentTransactions.forEach(transaction => {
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
    renderCryptoList();
}

// Render cryptocurrency list
function renderCryptoList() {
    const listElement = document.getElementById('cryptoList');
    listElement.innerHTML = '';

    Object.keys(cryptoConfig).forEach(symbol => {
        const config = cryptoConfig[symbol];
        const stat = stats[symbol] || { totalVolume: 0, transactionCount: 0, lastPrice: 0, averageValue: 0 };

        const item = document.createElement('div');
        item.className = 'crypto-item';
        item.style.borderLeftColor = config.color;

        item.innerHTML = `
            <div class="crypto-header">
                <span class="crypto-name">${config.name}</span>
                <span class="crypto-symbol">${symbol}</span>
            </div>
            <div class="crypto-stats">
                <div class="crypto-stat">
                    <span class="crypto-stat-label">Price</span>
                    <span class="crypto-stat-value">$${formatNumber(stat.lastPrice)}</span>
                </div>
                <div class="crypto-stat">
                    <span class="crypto-stat-label">Transactions</span>
                    <span class="crypto-stat-value">${formatNumber(stat.transactionCount)}</span>
                </div>
                <div class="crypto-stat">
                    <span class="crypto-stat-label">Volume</span>
                    <span class="crypto-stat-value">$${formatNumber(stat.totalVolume)}</span>
                </div>
                <div class="crypto-stat">
                    <span class="crypto-stat-label">Avg Value</span>
                    <span class="crypto-stat-value">$${formatNumber(stat.averageValue)}</span>
                </div>
            </div>
        `;

        listElement.appendChild(item);
    });
}

// Update global statistics
function updateGlobalStats() {
    document.getElementById('totalTransactions').textContent = formatNumber(totalTransactions);
    document.getElementById('totalVolume').textContent = '$' + formatNumber(totalVolume);
    document.getElementById('activeCryptos').textContent = Object.keys(cryptoConfig).length;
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

// Initialize everything when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    console.log('LeakStream initializing...');
    initMap();
    initWebSocket();

    // Initialize with empty crypto list
    renderCryptoList();

    console.log('LeakStream ready!');
});
