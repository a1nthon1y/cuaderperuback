const express = require('express');
const app = express();
const cors = require('cors');

const authRoutes = require("./routes/authRoutes");

// Middlewares
app.use(cors());
app.use(express.json());

// Rutas
app.use("/api/auth", authRoutes);
app.use('/api/auditorias', require('./routes/auditoriaRoutes'));
app.use('/api/compras', require('./routes/comprasRoutes'));
app.use('/api/inventario', require('./routes/inventarioRoutes'));
app.use('/api/materiales', require('./routes/materialesRoutes'));
app.use('/api/movimientos', require('./routes/movimientosRoutes'));
app.use('/api/ordenes-produccion', require('./routes/ordenesProduccionRoutes'));
app.use('/api/producciones', require('./routes/produccionesRoutes'));
app.use('/api/proveedores', require('./routes/proveedoresRoutes'));
app.use('/api/usuarios', require('./routes/usuariosRoutes'));
app.use('/api/reportes', require('./routes/reportesRoutes'));
app.use('/api/clientes', require('./routes/clientesRoutes'));
app.use('/api/dashboard', require('./routes/dashboardRoutes'));
app.use("/api/productos",  require("./routes/productosRoutes"));
app.use("/api/movimientos-productos", require("./routes/movimientosProductosRoutes"));
// Server listen
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
    console.log(`🟢 Servidor corriendo en puerto ${PORT}`);
});
