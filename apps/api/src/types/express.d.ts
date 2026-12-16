declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userRole?: "USER" | "ADMIN";
      requestId?: string;
    }
  }
}

export {};
