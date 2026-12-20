import { AppError } from '../shared/errors.js';
import { ownershipRule } from './ownership.js';

const fields = 'id, email, phone, display_name, password_hash, role, status, disabled_at';
const execute = (connection, sql, values = []) => connection.execute({ sql, timeout: 5000 }, values);
const first = async (connection, sql, values) => (await execute(connection, sql, values))[0][0] ?? null;
const deleted = `EXISTS (SELECT 1 FROM activity_events e
  WHERE e.entity_type='USER' AND e.entity_id=u.id AND e.event_type='OTHER' AND e.to_status='DELETED')`;

export function createAuthQueries(connection) {
  return {
    findUserByEmail: (email) => first(connection, `SELECT ${fields} FROM users WHERE email = ?`, [email]),
    findUserById: (id, lock = false) => first(connection, `SELECT ${fields} FROM users WHERE id = ?${lock ? ' FOR UPDATE' : ''}`, [id]),
    async listAccounts({q,userId,role,status,page,pageSize}) {
      const filters = [], params = [];
      if (status === 'DELETED') filters.push(deleted);
      else {
        filters.push(`NOT ${deleted}`);
        if (status) { filters.push('u.status=?'); params.push(status); }
      }
      if (userId) { filters.push('u.id=?'); params.push(userId); }
      if (role) { filters.push('u.role=?'); params.push(role); }
      if (q) {
        const match = `%${q.replace(/[!%_]/g, character => `!${character}`)}%`;
        if (/^\d+$/.test(q)) {
          filters.push("(CAST(u.id AS CHAR)=? OR u.phone LIKE ? ESCAPE '!')");
          params.push(q,match);
        } else {
          filters.push("(u.display_name LIKE ? ESCAPE '!' OR u.email LIKE ? ESCAPE '!' OR u.phone LIKE ? ESCAPE '!')");
          params.push(match,match,match);
        }
      }
      const where = `WHERE ${filters.join(' AND ')}`;
      const count = await first(connection, `SELECT COUNT(*) total FROM users u ${where}`, params);
      const [rows] = await execute(connection, `SELECT u.id,u.email,u.phone,u.display_name,u.role,u.status,u.created_at,h.id household_id
        FROM users u LEFT JOIN households h ON h.owner_user_id=u.id ${where}
        ORDER BY u.id DESC LIMIT ${pageSize} OFFSET ${(page-1)*pageSize}`, params);
      return {rows,total:Number(count.total)};
    },
    accountDeleted: async id => Boolean(await first(connection,
      "SELECT id FROM activity_events WHERE entity_type='USER' AND entity_id=? AND event_type='OTHER' AND to_status='DELETED' LIMIT 1", [id])),
    hasAccountCommitments: async id => Boolean(await first(connection, `SELECT b.id FROM bookings b
      WHERE (b.customer_user_id=? OR b.household_id=(SELECT id FROM households WHERE owner_user_id=?))
        AND (b.status='CONFIRMED' OR (b.status='PENDING' AND b.hold_expires_at>UTC_TIMESTAMP(6)))
      LIMIT 1 FOR UPDATE`, [id,id]) ?? await first(connection, `SELECT p.id FROM booking_proposals p
      JOIN schedule_requests r ON r.id=p.request_id
      WHERE (r.customer_user_id=? OR r.household_id=(SELECT id FROM households WHERE owner_user_id=?))
        AND p.status='SENT' AND p.expires_at>UTC_TIMESTAMP(6) LIMIT 1 FOR UPDATE`, [id,id])),
    removeAccountIdentity: (id, email) => execute(connection, `UPDATE users SET email=?,phone=NULL,display_name='Tài khoản đã xóa',
      password_hash='deleted',status='BLOCKED',disabled_at=COALESCE(disabled_at,UTC_TIMESTAMP(6)),updated_at=UTC_TIMESTAMP(6) WHERE id=?`, [email,id]),
    updateProfile: (id, {displayName, phone}) => execute(connection,
      'UPDATE users SET display_name=?, phone=?, updated_at=UTC_TIMESTAMP(6) WHERE id=?', [displayName, phone, id]),
    setPassword: (id, hash) => execute(connection,'UPDATE users SET password_hash=?,updated_at=UTC_TIMESTAMP(6) WHERE id=?',[hash,id]),
    revokeOtherSessions: (userId, sessionId) => execute(connection,
      'UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE user_id=? AND id<>? AND revoked_at IS NULL',[userId,sessionId]),
    async createUser(input) {
      try {
        await execute(connection,
          'INSERT INTO users (email, phone, display_name, password_hash, role, updated_at) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(6))',
          [input.email, input.phone ?? null, input.displayName, input.passwordHash, input.role]);
      } catch (error) {
        // This INSERT has one user-supplied unique key: users.email.
        if (error.code === 'ER_DUP_ENTRY') throw new AppError('EMAIL_ALREADY_EXISTS');
        throw error;
      }
      // LAST_INSERT_ID is selected as CHAR to preserve IDs above JS safe integers.
      const row = await first(connection, 'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
      return this.findUserById(row.id);
    },
    async createSession(userId, tokenHash, expiresAt) {
      await execute(connection, 'INSERT INTO auth_sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)', [userId, tokenHash, expiresAt]);
      const row = await first(connection, 'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
      return this.findSession(row.id, userId);
    },
    findSessionByHash: (hash) => first(connection,
      'SELECT id, user_id FROM auth_sessions WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP(6)', [hash]),
    findSession: (id, userId, lock = false) => first(connection,
      `SELECT *, (revoked_at IS NULL AND expires_at > UTC_TIMESTAMP(6)) AS is_live FROM auth_sessions WHERE id = ? AND user_id = ?${lock ? ' FOR UPDATE' : ''}`, [id, userId]),
    async rotateSession(id, tokenHash) {
      await execute(connection, 'UPDATE auth_sessions SET token_hash = ? WHERE id = ?', [tokenHash, id]);
    },
    async revokeSession(id, userId) {
      await execute(connection, 'UPDATE auth_sessions SET revoked_at = COALESCE(revoked_at, UTC_TIMESTAMP(6)) WHERE id = ? AND user_id = ?', [id, userId]);
    },
    async revokeUserSessions(userId) {
      const [result] = await execute(connection, 'UPDATE auth_sessions SET revoked_at = UTC_TIMESTAMP(6) WHERE user_id = ? AND revoked_at IS NULL', [userId]);
      return result.affectedRows;
    },
    async setUserStatus(userId, status) {
      await execute(connection, `UPDATE users SET status = ?, disabled_at = ${status === 'BLOCKED' ? 'COALESCE(disabled_at, UTC_TIMESTAMP(6))' : 'NULL'}, updated_at = UTC_TIMESTAMP(6) WHERE id = ?`, [status, userId]);
    },
    async recordAccountStatus(actorId, before, after, reason, correlationId, revokedSessionCount, removed = false) {
      await execute(connection, `INSERT INTO activity_events
        (actor_user_id, actor_type, event_type, entity_type, entity_id, from_status, to_status, before_data, after_data, reason, correlation_id)
        VALUES (?, 'ADMIN', 'OTHER', 'USER', ?, ?, ?, ?, ?, ?, ?)`, [
        actorId, after.id, before.status, removed ? 'DELETED' : after.status,
        JSON.stringify({ status: before.status, disabledAt: before.disabled_at }),
        JSON.stringify({ status: removed ? 'DELETED' : after.status, disabledAt: after.disabled_at, action: removed ? 'ACCOUNT_DELETED' : 'ACCOUNT_STATUS_CHANGED', revokedSessionCount }),
        reason, correlationId,
      ]);
    },
    findAuthentication: (id, userId) => first(connection,
      `SELECT ${fields.split(', ').map((name) => `u.${name}`).join(', ')},
       (s.revoked_at IS NULL AND s.expires_at > UTC_TIMESTAMP(6)) AS session_live
       FROM users u JOIN auth_sessions s ON s.user_id = u.id WHERE s.id = ? AND u.id = ?`, [id, userId]),
    findHousehold: (id, lock = false) => first(connection,
      `SELECT id, owner_user_id, approval_status, archived_at FROM households WHERE id = ?${lock ? ' FOR UPDATE' : ''}`, [id]),
    findOwnership: (type, id) => first(connection, ownershipRule(type).sql, [id]),
  };
}

export function createAuthRepository(database) {
  return {
    read: (work) => database.withConnection((connection) => work(createAuthQueries(connection))),
    transaction: (work) => database.transaction((connection) => work(createAuthQueries(connection))),
  };
}
