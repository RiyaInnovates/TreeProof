function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=()');
  next();
}

function validateTreeIdParam(req, res, next) {
  const { treeId } = req.params;
  if (!/^TP-\d{4,}$/.test(treeId)) {
    return res.status(400).json({
      error: 'Invalid Tree ID format. Expected format like TP-0001.'
    });
  }
  next();
}

module.exports = {
  securityHeaders,
  validateTreeIdParam
};