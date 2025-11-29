const express = require("express");
const router = express.Router();
const ordenesProduccionController = require("../controllers/ordenesProduccionController");
const authenticate = require("../middlewares/authMiddleware");


// Obtener todas las órdenes
router.get("/", authenticate,ordenesProduccionController.getAllOrdenesProduccion);

// Obtener una orden específica
router.get("/:id", authenticate,ordenesProduccionController.getDetalleOrdenProduccion);

// Crear una nueva orden
router.post("/", authenticate,ordenesProduccionController.createOrdenProduccion);

// Actualizar una orden
router.put("/:id", authenticate,ordenesProduccionController.updateOrdenProduccion);

// Eliminar una orden
router.delete("/:id", authenticate,ordenesProduccionController.deleteOrdenProduccion);

// Obtener materiales asociados a una orden
router.get("/:id/materiales",authenticate, ordenesProduccionController.getMaterialesPorOrden);

module.exports = router;
