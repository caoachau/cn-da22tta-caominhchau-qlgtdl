import React, {useEffect, useState} from 'react';
import {ImageSquare, Plus} from '@phosphor-icons/react';
import {date, Empty, ErrorNotice, Field, Loading, Modal, Pagination} from './components.jsx';
import {Button} from './ui.jsx';

const targets = {
  all: 'Tất cả nội dung',
  rooms: 'Lưu trú',
  services: 'Trải nghiệm',
  meals: 'Đặt món',
  products: 'Đặc sản',
  households: 'Hộ dân',
  places: 'Điểm phục vụ',
};
const vietnamTime = value =>
  value ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16) : '';
const instant = value => value ? new Date(value + ':00+07:00').toISOString() : null;
const initial = {
  title: '', body: '', imageUrl: '', target: 'all', order: 0, active: false,
  startsAt: null, endsAt: null,
};

function BannerEditor({api, banner, onClose, onSave}) {
  const [draft, setDraft] = useState({...banner,
    startsAt: vietnamTime(banner.startsAt), endsAt: vietnamTime(banner.endsAt),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(false);
  const [imageError, setImageError] = useState(false);
  function input(event) {
    const {name, value, checked, type} = event.target;
    setDraft(previous => ({...previous, [name]: type === 'checkbox' ? checked : value}));
    if (name === 'imageUrl') setImageError(false);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const startsAt = instant(draft.startsAt);
    const endsAt = instant(draft.endsAt);
    if (startsAt && endsAt && startsAt >= endsAt) {
      setError(new Error('Giờ kết thúc phải sau giờ bắt đầu.'));
      return;
    }
    const body = {
      title: draft.title.trim(), body: draft.body.trim(), imageUrl: draft.imageUrl.trim(),
      target: draft.target, order: Number(draft.order), active: draft.active, startsAt, endsAt,
      ...(banner.id ? {expectedVersion: banner.version} : {}),
    };
    setBusy(true);
    setError(null);
    try {
      await api.request(banner.id ? 'PUT' : 'POST',
        '/admin/home-banners' + (banner.id ? '/' + banner.id : ''), {body});
      onSave(body.active);
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }
  return <Modal title={banner.id ? 'Sửa banner' : 'Thêm banner'} onClose={onClose} busy={busy} wide>
    <ErrorNotice error={error}/>
    <form className="form-stack" onSubmit={submit}>
      <fieldset disabled={busy}>
        <Field label="Tiêu đề" name="title" value={draft.title} onChange={input} required minLength={3} maxLength={100}/>
        <Field label="Mô tả ngắn" name="body" as="textarea" rows={2} value={draft.body} onChange={input} maxLength={220}/>
        <Field label="Đường dẫn ảnh HTTPS" name="imageUrl" type="url" pattern="https://.+" value={draft.imageUrl}
          onChange={input} required maxLength={2048} hint="Dùng đường dẫn trực tiếp tới ảnh công khai."/>
        <Field label="Nút Khám phá ngay dẫn đến" name="target" as="select" value={draft.target} onChange={input}>
          {Object.entries(targets).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </Field>
        <div className="home-banner-grid">
          <Field label="Bắt đầu (giờ Việt Nam)" name="startsAt" type="datetime-local" value={draft.startsAt} onChange={input}/>
          <Field label="Kết thúc (giờ Việt Nam)" name="endsAt" type="datetime-local" value={draft.endsAt} onChange={input}/>
        </div>
        <Field label="Thứ tự" name="order" type="number" min={0} max={9999} required value={draft.order} onChange={input}/>
        <label className="check-field"><input type="checkbox" name="active" checked={draft.active} onChange={input}/>Hiển thị trong thời gian đã chọn</label>
        {preview && <figure className="home-banner-preview">
          {draft.imageUrl.startsWith('https://') && !imageError
            ? <img src={draft.imageUrl} alt="" referrerPolicy="no-referrer" onError={() => setImageError(true)}/>
            : <p>{imageError ? 'Chưa tải được ảnh từ đường dẫn này.' : 'Nhập đường dẫn ảnh để xem trước.'}</p>}
          <figcaption><strong>{draft.title}</strong><p>{draft.body}</p><small>{targets[draft.target]}</small></figcaption>
        </figure>}
        <div className="home-banner-actions">
          <Button type="button" variant="outline" onClick={() => setPreview(value => !value)}>
            {preview ? 'Đóng xem trước' : 'Xem trước'}
          </Button>
          <Button type="submit">{busy ? 'Đang lưu…' : 'Lưu banner'}</Button>
        </div>
      </fieldset>
    </form>
  </Modal>;
}

export function HomeBanners({api, notify}) {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const reload = () => setRevision(value => value + 1);
  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    api.request('GET', '/admin/home-banners', {query: {page, pageSize: 20}, signal: controller.signal})
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [api, page, revision]);
  return <>
    <header className="page-heading">
      <div><h1>Banner Khám phá</h1><p>Chọn ảnh và nơi khách đến khi chạm banner. Tối đa sáu banner đang công khai xuất hiện theo thứ tự đã chọn.</p></div>
      <Button onClick={() => setEditing(initial)}><Plus/>Thêm banner</Button>
    </header>
    <ErrorNotice error={error} onRetry={reload}/>
    {!data && !error && <Loading/>}
    {data && <>
      {data.items.length === 0 ? <Empty>Chưa có banner do quản trị viên tạo. Khách đang xem banner giới thiệu của Nếp.</Empty>
        : <div className="home-banner-grid">
          {data.items.map(item => <article className="profile home-banner-item" key={item.id}>
            <span className="badge">{item.active ? 'Đã bật' : 'Đang ẩn'}</span>
            <h3><ImageSquare size={19} aria-hidden/>{item.title}</h3>
            <p>{targets[item.target]} · Thứ tự {item.order}</p>
            {item.startsAt && <p>Từ {date(item.startsAt)}</p>}
            {item.endsAt && <p>Đến {date(item.endsAt)}</p>}
            <Button variant="outline" onClick={() => setEditing(item)}>Chỉnh sửa</Button>
          </article>)}
        </div>}
      <Pagination page={page} total={data.total} onPage={setPage}/>
    </>}
    {editing && <BannerEditor api={api} banner={editing} onClose={() => setEditing(null)} onSave={active => {
      setEditing(null);
      reload();
      notify(active ? 'Đã lưu banner và lịch hiển thị.' : 'Đã lưu banner ở trạng thái ẩn.');
    }}/>}
  </>;
}
