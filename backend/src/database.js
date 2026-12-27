import mysql from 'mysql2/promise';
import { databaseOptions, DatabaseConfigError } from './config/database.js';
import { beginChanges, finishChanges } from './shared/realtime.js';

// A timed-out waiter must release a connection if the pool supplies one later.
export function acquireConnection(pool, timeoutMs = 12_000) {
  return new Promise((resolve, reject) => {
    let expired = false;
    const timer = setTimeout(() => {
      expired = true;
      reject(new DatabaseConfigError('DATABASE_ACQUIRE_TIMEOUT'));
    }, timeoutMs);
    pool.getConnection().then((connection) => {
      clearTimeout(timer);
      if (expired) connection.release();
      else resolve(connection);
    }, (error) => {
      clearTimeout(timer);
      if (expired) return;
      if (['Queue limit reached.', 'No connections available.'].includes(error?.message)) {
        reject(new DatabaseConfigError('DATABASE_POOL_BUSY'));
      } else {
        reject(error);
      }
    });
  });
}

export async function inspectConnection(connection, expectedDatabase, { local = false } = {}) {
  const query = (sql) => connection.query({ sql, timeout: 5_000 });
  // Only session state changes; no schema, seed or business data writes.
  await query("SET SESSION time_zone = '+00:00'");
  const [[identity]] = await query('SELECT 1 AS ok, DATABASE() AS database_name, VERSION() AS mysql_version');
  const [cipher] = await query("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
  const [protocol] = await query("SHOW SESSION STATUS LIKE 'Ssl_version'");
  if (Number(identity?.ok) !== 1 || identity.database_name !== expectedDatabase) {
    throw new DatabaseConfigError('DATABASE_IDENTITY_CHECK_FAILED');
  }
  if (local && connection.config?.host !== '127.0.0.1') {
    throw new DatabaseConfigError('LOCAL_DATABASE_REQUIRES_DEVELOPMENT_LOOPBACK');
  }
  if (!local && (!cipher[0]?.Value || !['TLSv1.2', 'TLSv1.3'].includes(protocol[0]?.Value))) {
    throw new DatabaseConfigError('TLS_SESSION_NOT_VERIFIED');
  }
  return {
    mysqlVersion: identity.mysql_version,
    databaseMatchesExpected: true,
    connectionMode: local ? 'LOCAL_LOOPBACK' : 'CLOUD_TLS',
    tlsProtocol: protocol[0]?.Value || null,
    tlsCipher: cipher[0]?.Value || null,
  };
}

export function databaseAccess(pool, onChanges) {
  async function withConnection(work) {
    const connection = await acquireConnection(pool);
    try {
      await connection.query({ sql: "SET SESSION time_zone = '+00:00'", timeout: 5000 });
      return await work(connection);
    } finally { connection.release(); }
  }
  return {
    withConnection,
    transaction: (work) => withConnection(async (connection) => {
      await connection.beginTransaction();
      if (onChanges) beginChanges(connection);
      let committed = false;
      try {
        const result = await work(connection);
        await connection.commit();
        committed = true;
        return result;
      } catch (error) {
        try { await connection.rollback(); }
        catch { connection.destroy(); }
        throw error;
      } finally {
        if (onChanges) {
          const changes = finishChanges(connection);
          if (committed && changes.length) onChanges(changes);
        }
      }
    }),
  };
}

export function createDatabase(env = process.env, onChanges) {
  const options = databaseOptions(env);
  const pool = mysql.createPool(options);
  let currentCheck;
  return {
    ...databaseAccess(pool, onChanges),
    // Coalesce concurrent probes rather than filling the pool from health traffic.
    check() {
      currentCheck ??= (async () => {
        const connection = await acquireConnection(pool);
        try {
          return await inspectConnection(connection, options.database, { local: !options.ssl });
        } catch (error) {
          connection.destroy();
          throw error;
        } finally {
          connection.release();
        }
      })().finally(() => { currentCheck = undefined; });
      return currentCheck;
    },
    close: () => pool.end(),
  };
}
