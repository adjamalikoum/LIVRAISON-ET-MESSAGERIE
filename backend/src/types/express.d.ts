import type { Role } from "../domain/constants";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        username: string;
        fullName: string;
        role: Role;
        status: string;
      };
    }
  }
}

export {};
