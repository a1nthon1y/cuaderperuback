const express = require("express");
const router = express.Router();
const productosController = require("../controllers/productosController");
const authenticate = require("../middlewares/authMiddleware");

// CRUD
router.get("/", authenticate , productosController.getProductos);
router.post("/", authenticate , productosController.createProducto);
router.put("/:id", authenticate , productosController.updateProducto);
router.put("/:id", authenticate , productosController.toggleProductoStatus);
router.delete("/:id", authenticate , productosController.deleteProducto);

module.exports = router;
