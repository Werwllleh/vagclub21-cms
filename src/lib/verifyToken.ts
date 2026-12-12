import {jwtVerify} from "jose";
import {PayloadRequest} from "payload";

const secretKey = new TextEncoder().encode(
  process.env.JWT_SECRET!,
);

export const verifyToken = async (token: string) => {
  try {
    const {payload} = await jwtVerify(
      token,
      secretKey,
    );

    return payload;
  } catch {
    throw new Error('Invalid token');
  }
};

export const isAuthorizedInternalOrAdmin = async (
  req: PayloadRequest,
): Promise<boolean> => {
  if (req.user) {
    return true;
  }

  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return false;
  }

  try {
    const payload = await verifyToken(token);
    return (
      payload?.internal === true &&
      ['ADMIN', 'SUPERADMIN'].includes(String(payload?.role || ''))
    );
  } catch {
    return false;
  }
};

export const hasValidUserOrInternalAuth = async (
  req: PayloadRequest,
): Promise<boolean> => {
  if (await isAuthorizedInternalOrAdmin(req)) {
    return true;
  }

  const cookieToken = getCookieValue(req, 'accessToken');
  if (!cookieToken) {
    return false;
  }

  try {
    await verifyToken(cookieToken);
    return true;
  } catch {
    return false;
  }
};

export const getCookieValue = (
  req: PayloadRequest,
  cookieName: string,
): string | null => {
  const cookieHeader = req.headers.get('cookie');

  if (!cookieHeader) {
    return null;
  }

  const cookies = cookieHeader.split(';');

  for (const cookie of cookies) {
    const [name, ...valueParts] = cookie.trim().split('=');

    if (name === cookieName) {
      return decodeURIComponent(valueParts.join('='));
    }
  }

  return null;
};
