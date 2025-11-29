const express = require("express");
const router = express.Router();
const movimientosProductosController = require("../controllers/movimientosProductosController");
const authenticate = require("../middlewares/authMiddleware");

// Obtener movimientos de productos
router.get("/", authenticate, movimientosProductosController.getMovimientosProductos);

// Crear movimiento
router.post("/", authenticate, movimientosProductosController.createMovimientoProducto);

// Eliminar movimiento
router.delete("/:id", authenticate, movimientosProductosController.deleteMovimientoProducto);
// Actualizar movimiento
router.put("/:id", authenticate, movimientosProductosController.updateMovimientoProducto);

module.exports = router;
