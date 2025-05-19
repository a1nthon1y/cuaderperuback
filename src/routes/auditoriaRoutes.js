const express = require("express");
const router = express.Router();
const auditoriaController = require("../controllers/auditoriaController");
const authenticate = require("../middlewares/authMiddleware");

router.get("/", authenticate, auditoriaController.getAllAuditorias);
router.post("/", authenticate, auditoriaController.createAuditoria);

module.exports = router;
