const express = require("express");
const router = express.Router();
const proveedoresController = require("../controllers/proveedoresController");
const authenticate = require("../middlewares/authMiddleware");

// Obtener todos los proveedores
router.get("/", authenticate, proveedoresController.getAllProveedores);

// Crear un nuevo proveedor
router.post("/", authenticate, proveedoresController.createProveedor);

// Actualizar un proveedor existente
router.put("/:id", authenticate, proveedoresController.updateProveedor);

// Eliminar un proveedor
router.delete("/:id", authenticate, proveedoresController.deleteProveedor);

// Cambiar estado del proveedor
router.put("/:id/status", authenticate, proveedoresController.toggleProveedorStatus);


module.exports = router;