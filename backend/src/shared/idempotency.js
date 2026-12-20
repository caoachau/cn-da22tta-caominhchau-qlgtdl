export function createIdempotencyQueries(connection) {
  const execute = (sql, values) => connection.execute({sql, timeout:10000}, values);
  return {
    async idempotency(actorId, action, key) {
      const [[row]] = await execute(
        'SELECT HEX(request_hash) request_hash,response_body FROM idempotency_keys WHERE actor_user_id=? AND action=? AND idempotency_key=? FOR UPDATE',
        [actorId, action, key],
      );
      return row ?? null;
    },
    saveIdempotency: (actorId, action, key, hash, body, at, status = 200) => execute(
      'INSERT INTO idempotency_keys (actor_user_id,action,idempotency_key,request_hash,response_status,response_body,completed_at) VALUES (?,?,?,UNHEX(?),?,?,?)',
      [actorId, action, key, hash, status, JSON.stringify(body), at],
    ),
  };
}
