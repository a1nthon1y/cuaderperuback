const express = require("express");
const router = express.Router();
const reportesController = require("../controllers/reportesController");
const authenticate = require("../middlewares/authMiddleware");

router.get("/compras", authenticate, reportesController.getReporteCompras);

module.exports = router;
