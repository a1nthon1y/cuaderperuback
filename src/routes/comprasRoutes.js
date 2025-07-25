const express = require("express");
const router = express.Router();
const {
  getAllCompras,
  createCompra,
  updateEstadoCompra,
  deleteCompra,
  updateCompra
} = require("../controllers/comprasController");
const authenticate = require("../middlewares/authMiddleware");

router.get("/", authenticate,getAllCompras); // Historial de compras
router.post("/", authenticate,createCompra); // Crear orden de compra
router.put("/:id/estado", authenticate,updateEstadoCompra); // Cambiar estado
router.delete("/:id",authenticate, deleteCompra);
router.put("/:id",authenticate, updateCompra); // Editar compra pendiente

module.exports = router;