const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
console.log('ðŸ“‚ Serving static from:', PUBLIC_DIR);
console.log('ðŸ“„ index.html exists?', fs.existsSync(path.join(PUBLIC_DIR, 'index.html')));

app.use(express.static(PUBLIC_DIR));
app.get('/', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));

const activeBuses = new Map();
const busRoutes = new Map();
busRoutes.set('BUS-01', { name: 'Route A', stops: [
  { name: 'School Gate', lat: 14.5995, lng: 120.9842 },
  { name: 'Rizal Park', lat: 14.5830, lng: 120.9790 },
  { name: 'Quiapo', lat: 14.5986, lng: 120.9830 }
]});

io.on('connection', (socket) => {
  const { role, busId } = socket.handshake.query;
  if (role === 'driver' && busId) {
    socket.on('driver-location', (pkt) => {
      const loc = { busId, lat: pkt.lat, lng: pkt.lng, speed: pkt.speed||0, heading: pkt.heading||0, ts: Date.now() };
      activeBuses.set(busId, loc);
      io.to(`bus-${busId}`).emit('location-update', loc);
      io.to('admins').emit('fleet-location', loc);
      io.to('dashboard').emit('fleet-location', loc);
    });
    socket.on('disconnect', () => {
      activeBuses.delete(busId);
      io.to('admins').emit('bus-offline', { busId });
      io.to('dashboard').emit('bus-offline', { busId });
    });
  }
  if (role === 'student') socket.on('subscribe-bus', (id) => {
    socket.join(`bus-${id}`);
    const r = busRoutes.get(id); if (r) socket.emit('route-info', { busId: id, ...r });
    if (activeBuses.has(id)) socket.emit('location-update', activeBuses.get(id));
  });
  if (role === 'admin') socket.join('admins');
  if (role === 'dashboard') socket.join('dashboard');
  if (role === 'admin' || role === 'dashboard') {
    socket.on('request-fleet', () => socket.emit('fleet-snapshot', [...activeBuses.values()]));
    socket.on('request-routes', () => socket.emit('routes-snapshot',
      [...busRoutes.entries()].map(([id, r]) => ({ busId: id, ...r }))));
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`âœ… http://localhost:${PORT}`));
