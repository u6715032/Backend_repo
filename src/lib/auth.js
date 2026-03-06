import jwt from "jsonwebtoken";
import { getClientPromise } from "@/lib/mongodb";

// FIX (exam): Implement JWT auth + role-based checks for APIs.
// - Unauthorized => 401
// - Forbidden (logged in but wrong role) => 403

function getTokenFromRequest(req) {
  const auth = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!auth) return null;
  const parts = auth.split(" ");
  if (parts.length === 2 && parts[0] === "Bearer") return parts[1];
  return null;
}

export async function requireAuth(req) {
  const token = getTokenFromRequest(req);
  if (!token) {
    const err = new Error("Unauthorized");
    err.status = 401;
    throw err;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    const err = new Error("Missing JWT_SECRET");
    err.status = 500;
    throw err;
  }

  let payload;
  try {
    payload = jwt.verify(token, secret);
  } catch {
    const err = new Error("Unauthorized");
    err.status = 401;
    throw err;
  }

  // Payload should include userId at minimum
  if (!payload?.userId) {
    const err = new Error("Unauthorized");
    err.status = 401;
    throw err;
  }

  // If role is in token, trust it (simple for exam). Otherwise load from DB.
  if (payload.role) {
    return { userId: payload.userId, role: payload.role, email: payload.email };
  }

  const client = await getClientPromise();
  const db = client.db();
  const user = await db.collection("users").findOne({ _id: payload.userId });
  if (!user) {
    const err = new Error("Unauthorized");
    err.status = 401;
    throw err;
  }

  return { userId: String(user._id), role: user.role, email: user.email };
}

export function requireRole(user, role) {
  if (!user) {
    const err = new Error("Unauthorized");
    err.status = 401;
    throw err;
  }
  if (user.role !== role) {
    const err = new Error("Forbidden");
    err.status = 403;
    throw err;
  }
}