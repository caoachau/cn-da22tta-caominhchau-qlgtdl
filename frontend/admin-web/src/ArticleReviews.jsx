import React, {useState} from 'react';
import {ArrowClockwise} from '@phosphor-icons/react';
import {date, Empty, ErrorNotice, Field, Loading, Modal, Pagination} from './components.jsx';
import {useRemote} from './pages.jsx';
import {Button} from './ui.jsx';

export function ArticleReviews({api, notify}) {
  const [page, setPage] = useState(1);
  const [article, setArticle] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const state = useRemote(api, '/admin/article-submissions', {page, pageSize: 20});

  async function review(decision) {
    if (busy) return;
    const comment = note.trim();
    if (decision === 'REJECTED' && !comment) {
      setError(new Error('Nhập nội dung hộ cần điều chỉnh.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.request('POST', '/admin/article-submissions/' + article.revisionId + '/review', {
        body: {decision, ...(comment ? {note: comment} : {})},
      });
      setArticle(null);
      setPage(1);
      state.reload();
      notify(decision === 'APPROVED' ? 'Bài viết đã công khai cho khách.' : 'Đã gửi nội dung cần sửa cho hộ.');
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }

  return <section>
    <header className="page-heading">
      <div><h1>Bài viết địa phương</h1><p>Đọc nội dung hộ gửi trước khi công khai cho khách.</p></div>
      <Button variant="outline" onClick={state.reload}><ArrowClockwise/>Tải lại</Button>
    </header>
    <ErrorNotice error={state.error} onRetry={state.reload}/>
    {state.loading ? <Loading/> : state.data && <>
      {state.data.items.length === 0
        ? <Empty>Chưa có bài viết đang chờ duyệt.</Empty>
        : <div className="home-banner-grid">
          {state.data.items.map(item => <article className="profile" key={item.revisionId}>
            <h3>{item.title}</h3><p>{date(item.submittedAt)}</p>
            <Button variant="outline" onClick={() => {
              setNote('');
              setError(null);
              setArticle(item);
            }}>Đọc và xét duyệt</Button>
          </article>)}
        </div>}
      <Pagination page={page} total={state.data.total} onPage={setPage}/>
    </>}
    {article && <Modal title={article.title} wide busy={busy} onClose={() => setArticle(null)}>
      <div className="dialog-body">
        <article className="profile"><p className="preserve">{article.body}</p></article>
        <ErrorNotice error={error}/>
        <Field label="Ghi chú cho hộ" name="note" as="textarea" rows={3} maxLength={2000}
          value={note} onChange={event => setNote(event.target.value)} disabled={busy}/>
        <div className="home-banner-actions">
          <Button variant="outline" disabled={busy} onClick={() => review('REJECTED')}>Yêu cầu điều chỉnh</Button>
          <Button disabled={busy} onClick={() => review('APPROVED')}>{busy ? 'Đang xử lý…' : 'Duyệt bài viết'}</Button>
        </div>
      </div>
    </Modal>}
  </section>;
}
