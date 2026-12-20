import { createHash } from 'node:crypto';

export const MAX_IMAGES = 12;
// Gallery positions are 0–11. The household avatar uses its own position.
export const AVATAR_POSITION = MAX_IMAGES;
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_BATCH_BYTES = 24 * 1024 * 1024;
export const galleryRows = rows => rows.filter(row => row.sort_order !== AVATAR_POSITION);
export const imageOf = row => ({
  id: String(row.id), url: `/media/${row.object_key}`, mimeType: row.mime_type,
  sizeBytes: Number(row.size_bytes), sortOrder: row.sort_order, isCover: Boolean(row.is_cover), caption: row.caption,
});
export const mediaToken = rows => createHash('sha256').update(JSON.stringify(rows.map(row =>
  [String(row.id), row.object_key, row.sort_order, Number(row.is_cover), row.caption]))).digest('hex');

// A new draft copies references; it never moves a publication's images.
export function createMediaQueries(connection) {
  const execute = (sql, values = []) => connection.execute({ sql, timeout: 10000 }, values);
  return {
    async revisionImages(revisionId) {
      return (await execute('SELECT * FROM revision_media WHERE revision_id=? ORDER BY sort_order,id', [revisionId]))[0];
    },
    async copyRevisionImages(sourceId, destinationId, {includeAvatar = true} = {}) {
      await execute(`INSERT INTO revision_media
        (revision_id,storage_provider,object_key,mime_type,size_bytes,uploaded_by,sort_order,is_cover,caption)
        SELECT ?,storage_provider,object_key,mime_type,size_bytes,uploaded_by,sort_order,is_cover,caption
        FROM revision_media WHERE revision_id=? AND (? OR sort_order<>?) ORDER BY sort_order`,
      [destinationId, sourceId, Number(includeAvatar), AVATAR_POSITION]);
    },
    async addImage(revisionId, actorId, file, position, cover) {
      await execute(`INSERT INTO revision_media
        (revision_id,storage_provider,object_key,mime_type,size_bytes,uploaded_by,sort_order,is_cover)
        VALUES (?,?,?,'image/webp',?,?,?,?)`, [revisionId, file.provider, file.key, file.size, actorId, position, Number(cover)]);
    },
    async arrangeImages(revisionId, imageIds, coverId) {
      if (!imageIds.length) return;
      // Keep unique sort/cover constraints enabled while swapping positions.
      await execute('UPDATE revision_media SET sort_order=sort_order+100,is_cover=0 WHERE revision_id=? AND sort_order<>?', [revisionId, AVATAR_POSITION]);
      const positions = imageIds.map(() => 'WHEN ? THEN ?').join(' ');
      await execute(`UPDATE revision_media SET sort_order=CASE id ${positions} END,is_cover=(id=?)
        WHERE revision_id=? AND id IN (${imageIds.map(() => '?').join(',')})`,
      [...imageIds.flatMap((id,index) => [id,index]),coverId,revisionId,...imageIds]);
    },
    async removeImage(revisionId, imageId) {
      await execute('DELETE FROM revision_media WHERE id=? AND revision_id=?', [imageId, revisionId]);
    },
    async addImages(revisionId, actorId, images) {
      await execute(`INSERT INTO revision_media
        (revision_id,storage_provider,object_key,mime_type,size_bytes,uploaded_by,sort_order,is_cover)
        VALUES ${images.map(() => "(?,?,?,'image/webp',?,?,?,?)").join(',')}`,
      images.flatMap(({file,position,cover}) => [revisionId,file.provider,file.key,file.size,actorId,position,Number(cover)]));
    },
    async clearCover(revisionId) {
      await execute('UPDATE revision_media SET is_cover=0 WHERE cover_revision_id=?', [revisionId]);
    },
  };
}
