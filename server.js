const express = require('express');
const WebSocket = require('ws');
const http = require('http');
const path = require('path');
const cors = require('cors');
const axios = require('axios');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Store connected clients
const clients = new Set();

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

// Statistics storage
const stats = {};
Object.keys(cryptoConfig).forEach(symbol => {
  stats[symbol] = {
    totalVolume: 0,
    transactionCount: 0,
    lastPrice: 0,
    averageValue: 0
  };
});

// Generate random coordinates for transaction visualization
function getRandomCoordinates() {
  const cities = [
    { lat: 40.7128, lon: -74.0060, name: 'New York' },
    { lat: 51.5074, lon: -0.1278, name: 'London' },
    { lat: 35.6762, lon: 139.6503, name: 'Tokyo' },
    { lat: 1.3521, lon: 103.8198, name: 'Singapore' },
    { lat: -33.8688, lon: 151.2093, name: 'Sydney' },
    { lat: 37.7749, lon: -122.4194, name: 'San Francisco' },
    { lat: 52.5200, lon: 13.4050, name: 'Berlin' },
    { lat: 48.8566, lon: 2.3522, name: 'Paris' },
    { lat: 55.7558, lon: 37.6173, name: 'Moscow' },
    { lat: 19.4326, lon: -99.1332, name: 'Mexico City' },
    { lat: -23.5505, lon: -46.6333, name: 'São Paulo' },
    { lat: 25.2048, lon: 55.2708, name: 'Dubai' },
    { lat: 22.3193, lon: 114.1694, name: 'Hong Kong' },
    { lat: 28.7041, lon: 77.1025, name: 'New Delhi' },
    { lat: -1.2921, lon: 36.8219, name: 'Nairobi' },
    { lat: 39.9042, lon: 116.4074, name: 'Beijing' },
    { lat: 37.5665, lon: 126.9780, name: 'Seoul' },
    { lat: 41.9028, lon: 12.4964, name: 'Rome' },
    { lat: 59.3293, lon: 18.0686, name: 'Stockholm' },
    { lat: -34.6037, lon: -58.3816, name: 'Buenos Aires' }
  ];

  return cities[Math.floor(Math.random() * cities.length)];
}

// Fetch real prices from CoinGecko API
async function fetchCryptoPrices() {
  try {
    const coinGeckoIds = {
      XRP: 'ripple',
      XLM: 'stellar',
      XDC: 'xdce-crowd-sale',
      HBAR: 'hedera-hashgraph',
      FLR: 'flare-networks',
      SOLO: 'sologenic',
      BTC: 'bitcoin'
    };

    const ids = Object.values(coinGeckoIds).join(',');
    const response = await axios.get(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24h_vol=true`);

    // Update prices
    Object.keys(coinGeckoIds).forEach(symbol => {
      const id = coinGeckoIds[symbol];
      if (response.data[id]) {
        stats[symbol].lastPrice = response.data[id].usd || 0;
      }
    });
  } catch (error) {
    console.error('Error fetching prices:', error.message);
  }
}

// Generate simulated transactions
function generateTransaction() {
  const symbols = Object.keys(cryptoConfig);
  const symbol = symbols[Math.floor(Math.random() * symbols.length)];
  const location = getRandomCoordinates();
  const price = stats[symbol].lastPrice || Math.random() * 100;

  // Generate transaction amount based on typical ranges
  let amount;
  switch(symbol) {
    case 'BTC':
      amount = (Math.random() * 2 + 0.001).toFixed(8);
      break;
    case 'XRP':
    case 'XLM':
      amount = (Math.random() * 10000 + 100).toFixed(2);
      break;
    case 'HBAR':
      amount = (Math.random() * 50000 + 500).toFixed(2);
      break;
    default:
      amount = (Math.random() * 5000 + 50).toFixed(2);
  }

  const value = parseFloat(amount) * price;

  // Update statistics
  stats[symbol].totalVolume += value;
  stats[symbol].transactionCount += 1;
  stats[symbol].averageValue = stats[symbol].totalVolume / stats[symbol].transactionCount;

  return {
    symbol,
    name: cryptoConfig[symbol].name,
    color: cryptoConfig[symbol].color,
    amount: parseFloat(amount),
    value: value.toFixed(2),
    price: price.toFixed(6),
    lat: location.lat,
    lon: location.lon,
    location: location.name,
    timestamp: Date.now()
  };
}

// Broadcast transaction to all connected clients
function broadcastTransaction() {
  if (clients.size === 0) return;

  const transaction = generateTransaction();
  const message = JSON.stringify({
    type: 'transaction',
    data: transaction
  });

  clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// Broadcast statistics to all clients
function broadcastStats() {
  if (clients.size === 0) return;

  const message = JSON.stringify({
    type: 'stats',
    data: stats
  });

  clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// WebSocket connection handler
wss.on('connection', (ws) => {
  console.log('New client connected');
  clients.add(ws);

  // Send current stats to new client
  ws.send(JSON.stringify({
    type: 'stats',
    data: stats
  }));

  ws.on('close', () => {
    console.log('Client disconnected');
    clients.delete(ws);
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
    clients.delete(ws);
  });
});

// API endpoints
app.get('/api/stats', (req, res) => {
  res.json(stats);
});

app.get('/api/config', (req, res) => {
  res.json(cryptoConfig);
});

// Serve index.html for root route
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start the server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`LeakStream server running on port ${PORT}`);
  console.log(`Visit http://localhost:${PORT} to view the application`);

  // Fetch initial prices
  fetchCryptoPrices();

  // Update prices every 60 seconds
  setInterval(fetchCryptoPrices, 60000);

  // Generate transactions at varying intervals (300ms - 1000ms)
  setInterval(() => {
    broadcastTransaction();
  }, Math.random() * 700 + 300);

  // Broadcast stats every 5 seconds
  setInterval(broadcastStats, 5000);
});
