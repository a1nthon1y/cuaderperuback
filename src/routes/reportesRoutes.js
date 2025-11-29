const express = require("express");
const router = express.Router();
const reportesController = require("../controllers/reportesController");
const authenticate = require("../middlewares/authMiddleware");

router.get("/inventario", authenticate, reportesController.reporteInventario);
router.get("/compras", authenticate, reportesController.reporteCompras);
router.get("/produccion", authenticate, reportesController.reporteProduccion);
router.get("/movimientos", authenticate, reportesController.reporteMovimientos);
router.get("/movimientosProductos", authenticate, reportesController.reporteMovimientosProductos);
router.get("/clientes", authenticate, reportesController.reporteClientes);
router.get("/proveedores", authenticate, reportesController.reporteProveedores);
router.get("/productos", authenticate, reportesController.reporteProductos);

module.exports = router;

