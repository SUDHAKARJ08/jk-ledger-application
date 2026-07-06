const jwt = require('jsonwebtoken');

// A secret key for JWT signing. In production, this should be in process.env.JWT_SECRET
const JWT_SECRET = process.env.JWT_SECRET || 'jk_traders_super_secret_key_2026';

const authMiddleware = (req, res, next) => {
  // Allow open access to auth routes
  if (req.path.startsWith('/auth/')) {
    return next();
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: No token provided' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // Attach user info to request
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

module.exports = { authMiddleware, JWT_SECRET };
