const express = require("express");
const exploreController = require("../controllers/exploreController");

const router = express.Router();

router.get("/nearby", exploreController.getExploreNearby);

module.exports = router;
