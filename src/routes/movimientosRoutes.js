const express = require("express");
const router = express.Router();
const movimientosController = require("../controllers/movimientosController");
const authenticate = require("../middlewares/authMiddleware");

// Obtener todos los movimientos
router.get("/", authenticate, movimientosController.getAllMovimientos);

// Crear un nuevo movimiento
router.post("/", authenticate, movimientosController.createMovimiento);

// Eliminar un movimiento
router.delete("/:id", authenticate, movimientosController.deleteMovimiento);


// Editar un movimiento
router.put("/:id", authenticate, movimientosController.updateMovimiento);


module.exports = router;
