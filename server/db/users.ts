import type { DatabaseSync } from "node:sqlite";
import { rowToUserAuth, type Row } from "./mappers.ts";
import type { UserAuth } from "./types.ts";
import { normalizeUserRole, type UserRole } from "../auth.ts";
import { normalizeTimeZone } from "../services/timezone.ts";

export function userMethods(db: DatabaseSync) {
  return {
    // ---- Auth: users & sessions ----
    countUsers(): number {
      const r = db.prepare("SELECT COUNT(*) AS n FROM users").get() as Row;
      return Number(r.n) || 0;
    },
    createUser(u: {
      username: string;
      passHash: string;
      role?: string;
      passwordSet?: boolean;
      isSuperAdmin?: boolean;
      timezone?: string;
    }): UserAuth {
      const role = normalizeUserRole(u.role);
      const info = db
        .prepare("INSERT INTO users (username, pass_hash, password_set, role, is_super_admin, timezone) VALUES (?,?,?,?,?,?)")
        .run(
          u.username,
          u.passHash,
          u.passwordSet === false ? 0 : 1,
          role,
          u.isSuperAdmin && role === "admin" ? 1 : 0,
          normalizeTimeZone(u.timezone),
        );
      return this.getUserById(Number(info.lastInsertRowid))!;
    },
    updateUserRole(id: number, role: UserRole): UserAuth | null {
      const nextRole = normalizeUserRole(role);
      db.prepare("UPDATE users SET role = ?, is_super_admin = CASE WHEN ? = 'admin' THEN is_super_admin ELSE 0 END, super_admin_access = CASE WHEN ? = 'admin' THEN super_admin_access ELSE 0 END WHERE id = ?").run(
        nextRole,
        nextRole,
        nextRole,
        id,
      );
      return this.getUserById(id);
    },
    setUserSuperAdmin(id: number, enabled: boolean): UserAuth | null {
      if (!this.getUserById(id)) return null;
      if (enabled) {
        db.exec("BEGIN");
        try {
          db.prepare("UPDATE users SET is_super_admin = 0 WHERE id <> ?").run(id);
          db.prepare("UPDATE users SET role = 'admin', is_super_admin = 1 WHERE id = ?").run(id);
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
      } else {
        db.prepare("UPDATE users SET is_super_admin = 0 WHERE id = ?").run(id);
      }
      return this.getUserById(id);
    },
    getSuperAdminUser(): UserAuth | null {
      const r = db.prepare("SELECT * FROM users WHERE role = 'admin' AND is_super_admin = 1 ORDER BY id LIMIT 1").get() as
        | Row
        | undefined;
      return r ? rowToUserAuth(r) : null;
    },
    getUserById(id: number): UserAuth | null {
      const r = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as Row | undefined;
      return r ? rowToUserAuth(r) : null;
    },
    getUserByUsername(username: string): UserAuth | null {
      const r = db.prepare("SELECT * FROM users WHERE username = ?").get(username) as Row | undefined;
      return r ? rowToUserAuth(r) : null;
    },
    setUserTimezone(id: number, timezone: string): UserAuth | null {
      if (!this.getUserById(id)) return null;
      db.prepare("UPDATE users SET timezone = ? WHERE id = ?").run(normalizeTimeZone(timezone), id);
      return this.getUserById(id);
    },
    incFailedAttempts(id: number): number {
      db.prepare("UPDATE users SET failed_attempts = failed_attempts + 1 WHERE id = ?").run(id);
      const r = db.prepare("SELECT failed_attempts AS n FROM users WHERE id = ?").get(id) as Row;
      return Number(r.n) || 0;
    },
    lockUser(id: number, untilIso: string): void {
      db.prepare("UPDATE users SET locked_until = ? WHERE id = ?").run(untilIso, id);
    },
    clearLock(id: number): void {
      db.prepare("UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?").run(id);
    },
    createSession(token: string, userId: number, expiresAtIso: string): void {
      db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)").run(
        token,
        userId,
        expiresAtIso,
      );
    },
    getSession(token: string): { userId: number; expiresAt: string } | null {
      const r = db.prepare("SELECT user_id, expires_at FROM sessions WHERE token = ?").get(token) as
        | Row
        | undefined;
      return r ? { userId: r.user_id as number, expiresAt: r.expires_at as string } : null;
    },
    deleteSession(token: string): void {
      db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    },
    listUsers(): UserAuth[] {
      return (db.prepare("SELECT * FROM users ORDER BY id").all() as Row[]).map(rowToUserAuth);
    },
    setUserPassword(userId: number, passHash: string, passwordSet = true): void {
      db.prepare(
        "UPDATE users SET pass_hash = ?, password_set = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?",
      ).run(passHash, passwordSet ? 1 : 0, userId);
    },
  };
}
