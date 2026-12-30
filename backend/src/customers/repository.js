import { createAuthQueries } from '../auth/repository.js';
import { AVATAR_POSITION } from '../content/images.js';

const from = `FROM households h JOIN users u ON u.id=h.owner_user_id
  JOIN content_revisions cr ON cr.id=h.published_revision_id AND cr.household_profile_id=h.id AND cr.content_type='HOUSEHOLD' AND cr.status='APPROVED'`;
const visible = `h.approval_status='APPROVED' AND h.visibility='VISIBLE' AND h.archived_at IS NULL
  AND u.status='ACTIVE' AND u.disabled_at IS NULL AND u.role='HOUSEHOLD'`;

export function createCustomerRepository(database) {
  function queries(c) {
    const execute = (sql, values = []) => c.execute({ sql, timeout: 10000 }, values);
    const rows = async (sql, values = []) => (await execute(sql, values))[0];
    const first = async (sql, values = []) => (await rows(sql, values))[0] ?? null;
    return {
      ...createAuthQueries(c),
      async households(input, id) {
        let where = visible; const values = [];
        if (id) { where += ' AND h.id=?'; values.push(id); }
        if (input.q) {
          const pattern = `%${input.q.replace(/[!%_]/g, x => `!${x}`)}%`;
          where += " AND (cr.title LIKE ? ESCAPE '!' OR JSON_UNQUOTE(JSON_EXTRACT(cr.details,'$.aliases')) COLLATE utf8mb4_0900_ai_ci LIKE ? ESCAPE '!' OR JSON_UNQUOTE(JSON_EXTRACT(cr.details,'$.locality')) COLLATE utf8mb4_0900_ai_ci LIKE ? ESCAPE '!')";
          values.push(pattern, pattern, pattern);
        }
        const booked = input.sort === 'BOOKED';
        const rated = input.sort === 'TOP_RATED';
        const rankJoin = booked
          ? `JOIN (SELECT household_id, COUNT(*) booking_count FROM bookings
              WHERE status IN ('CONFIRMED','COMPLETED') AND source IN ('ONLINE','CUSTOM_PROPOSAL')
              GROUP BY household_id) score ON score.household_id=h.id`
          : rated
          ? `JOIN (SELECT household_id, AVG(rating) average_rating, COUNT(*) review_count FROM reviews
              WHERE moderation_status='APPROVED' AND hidden_at IS NULL
              GROUP BY household_id) score ON score.household_id=h.id`
          : '';
        const metrics = booked ? ',score.booking_count' : rated ? ',score.average_rating,score.review_count' : '';
        const order = booked ? 'score.booking_count DESC,h.id'
          : rated ? 'score.average_rating DESC,score.review_count DESC,h.id'
          : 'cr.title,h.id';
        const total = await first(`SELECT COUNT(*) total ${from} ${rankJoin} WHERE ${where}`, values);
        return { total: Number(total.total), rows: await rows(`SELECT h.id,h.code,cr.id revision_id,cr.title,cr.body,cr.details,cr.created_at,cr.reviewed_at,
          (SELECT object_key FROM revision_media m WHERE m.revision_id=cr.id AND m.sort_order=${AVATAR_POSITION}) avatar_key${metrics}
          ${from} ${rankJoin} WHERE ${where} ORDER BY ${order} LIMIT ${input.pageSize} OFFSET ${(input.page-1)*input.pageSize}`, values) };
      },
      household: (id, lock = false) => first(`SELECT * FROM households WHERE id=?${lock ? ' FOR UPDATE' : ''}`, [id]),
      confirmation: (type, id) => first("SELECT after_data,created_at FROM activity_events WHERE entity_type=? AND entity_id=? AND event_type='OTHER' AND JSON_UNQUOTE(JSON_EXTRACT(after_data,'$.action'))='PUBLIC_INFORMATION_CONFIRMED' ORDER BY id DESC LIMIT 1", [type, id]),
      confirm: (householdId, actor, type, id, token, requestId) => execute(`INSERT INTO activity_events
        (household_id,actor_user_id,actor_type,event_type,entity_type,entity_id,after_data,correlation_id)
        VALUES (?,?,?,'OTHER',?,?,?,?)`, [householdId, actor.id, actor.role, type, id, JSON.stringify({ action: 'PUBLIC_INFORMATION_CONFIRMED', token }), requestId]),
    };
  }
  return { read: work => database.withConnection(c => work(queries(c))), transaction: work => database.transaction(c => work(queries(c))) };
}
