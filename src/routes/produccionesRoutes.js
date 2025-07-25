const express = require("express");
const router = express.Router();
const produccionesController = require("../controllers/produccionesController");
const authenticate = require("../middlewares/authMiddleware");

// Obtener todas las producciones realizadas
router.get("/", authenticate, produccionesController.getAllProducciones);

// Iniciar una orden de producción (descuenta stock, cambia estado)
router.put("/iniciar/:orden_id", authenticate, produccionesController.iniciarProduccion);

// Registrar producción (parcial o total)
router.post("/registrar/:orden_id", authenticate, produccionesController.registrarProduccion);

// Finalizar manualmente una orden de producción
router.put("/finalizar/:orden_id", authenticate, produccionesController.finalizarProduccion);

// Editar una producción registrada
router.put("/:id", authenticate, produccionesController.editarProduccion);

// Eliminar una producción registrada (si solo hay una)
router.delete("/:id", authenticate, produccionesController.eliminarProduccion);

module.exports = router;
