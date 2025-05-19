const express = require("express");
const router = express.Router();
const ordenesProduccionController = require("../controllers/ordenesProduccionController");
const authenticate = require("../middlewares/authMiddleware");

router.get("/", authenticate, ordenesProduccionController.getAllOrdenesProduccion);
router.post("/", authenticate, ordenesProduccionController.createOrdenProduccion);

module.exports = router;
