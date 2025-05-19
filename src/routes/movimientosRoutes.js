const express = require("express");
const router = express.Router();
const movimientosController = require("../controllers/movimientosController");
const authenticate = require("../middlewares/authMiddleware");

// Obtener todos los movimientos
router.get("/", authenticate, movimientosController.getAllMovimientos);

// Crear un nuevo movimiento
router.post("/", authenticate, movimientosController.createMovimiento);

module.exports = router;
