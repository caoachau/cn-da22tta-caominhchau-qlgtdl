import { AppError } from '../shared/errors.js';

export const moderationAction = 'CONTENT_VISIBILITY_MODERATED';
export const moderationTypes = Object.freeze({households:'HOUSEHOLD',places:'PLACE',rooms:'ROOM',services:'SERVICE',products:'PRODUCT',articles:'ARTICLE'});

export function moderationQueries(connection) {
  return {
    async contentModeration(entityType, entityId) {
      const [[row]] = await connection.execute({sql: `SELECT id,after_data,reason FROM activity_events
        WHERE entity_type=? AND entity_id=? AND actor_type='ADMIN'
          AND JSON_UNQUOTE(JSON_EXTRACT(after_data,'$.action'))=?
        ORDER BY id DESC LIMIT 1 FOR UPDATE`, timeout: 10000}, [entityType, entityId, moderationAction]);
      return row ?? null;
    },
    async assertContentCanShow(entityType, entityId) {
      const row = await this.contentModeration(entityType, entityId);
      const after = typeof row?.after_data === 'string' ? JSON.parse(row.after_data) : row?.after_data;
      if (after?.hidden === true) throw new AppError('CONTENT_MODERATED');
    },
  };
}
