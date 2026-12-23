export default function requirePermission(moduleKey, featureKey = null) {
  return function (req, res, next) {
    const role = String(req.admin?.role || "").toUpperCase();
    if (role === "ADMIN" || role === "SUPER_ADMIN") return next();

    const modulePermission = req.admin?.permissions?.[moduleKey];
    if (!modulePermission || modulePermission.enabled !== true) {
      return res.status(404).end();
    }

    if (featureKey && modulePermission.features?.[featureKey] !== true) {
      return res.status(404).end();
    }

    return next();
  };
}
