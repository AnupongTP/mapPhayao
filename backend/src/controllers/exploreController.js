const exploreService = require("../services/exploreService");
const { validateLocationQuery } = require("./locationReportController");

async function getExploreNearby(req, res, next) {
  const validation = validateLocationQuery(req.query);
  if (validation.error) {
    return res.status(400).json({
      success: false,
      error: validation.error,
    });
  }

  try {
    return res.status(200).json(await exploreService.getExploreNearby(validation));
  } catch (error) {
    return next(error);
  }
}

module.exports = { getExploreNearby };
