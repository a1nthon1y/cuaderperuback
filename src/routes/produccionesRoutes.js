const express = require("express");
const router = express.Router();
const produccionesController = require("../controllers/produccionesController");
const authenticate = require("../middlewares/authMiddleware");

router.get("/", authenticate, produccionesController.getAllProducciones);
router.post("/", authenticate, produccionesController.createProduccion);

module.exports = router;
