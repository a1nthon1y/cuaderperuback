const express = require("express");
const router = express.Router();
const authenticate = require("../middlewares/authMiddleware");
const clientesController = require("../controllers/clientesController");

// Listar todos los clientes
router.get("/", authenticate, clientesController.getClientes);

// Crear cliente
router.post("/", authenticate, clientesController.createCliente);

// Actualizar cliente
router.put("/:id", authenticate, clientesController.updateCliente);

// Activar o desactivar cliente
router.put("/:id/status", authenticate, clientesController.toggleClienteStatus);
// Eliminar cliente
router.delete("/:id", authenticate, clientesController.deleteCliente);

module.exports = router;
