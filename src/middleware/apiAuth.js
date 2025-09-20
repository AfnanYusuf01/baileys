const config = require("../config/config");

const apiAuth = (req, res, next) => {
  const token = req.header("X-API-Token");

  if (!token || token !== config.apiToken) {
    return res.status(401).json({ error: "Invalid API token" });
  }

  next();
};

module.exports = apiAuth;
