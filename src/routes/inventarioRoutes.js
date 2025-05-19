const express = require("express");
const router = express.Router();
const inventarioController = require("../controllers/inventarioController");
const authenticate = require("../middlewares/authMiddleware");

router.get("/resumen", authenticate, inventarioController.getResumenInventario);

module.exports = router;
