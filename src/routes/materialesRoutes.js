const express = require("express");
const router = express.Router();
const materialesController = require("../controllers/materialesController");
const authenticate = require("../middlewares/authMiddleware");

// Obtener todos los materiales
router.get("/", authenticate, materialesController.getAllMateriales);

// Obtener todos los materiales activos
router.get("/activos", authenticate, materialesController.getAllMaterialesActivos);

// Crear un nuevo material
router.post("/", authenticate, materialesController.createMaterial);

// Actualizar un material existente
router.put("/:id", authenticate, materialesController.updateMaterial);

// Activar o descativar material
router.delete("/:id", authenticate, materialesController.deleteMaterial);

// Activar o descativar material
router.put("/:id/status", authenticate, materialesController.toggleMaterialStatus);

module.exports = router;

