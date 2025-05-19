const express = require("express");
const router = express.Router();
const comprasController = require("../controllers/comprasController");
const authenticate = require("../middlewares/authMiddleware");

router.get("/", authenticate, comprasController.getAllCompras);
router.post("/", authenticate, comprasController.createCompra);

module.exports = router;
