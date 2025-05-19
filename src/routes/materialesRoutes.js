const express = require("express");
const router = express.Router();
const materialesController = require("../controllers/materialesController");
const authenticate = require("../middlewares/authMiddleware");

// Obtener todos los materiales
router.get("/", authenticate, materialesController.getAllMateriales);

// Crear un nuevo material
router.post("/", authenticate, materialesController.createMaterial);

// Actualizar un material existente
router.put("/:id", authenticate, materialesController.updateMaterial);

// Eliminar un material
router.delete("/:id", authenticate, materialesController.deleteMaterial);

module.exports = router;

