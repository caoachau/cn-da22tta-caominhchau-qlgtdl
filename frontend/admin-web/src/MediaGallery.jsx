import React, {useEffect, useState} from 'react';
import {ErrorNotice} from './components.jsx';

function ImagePreview({api,image,index,avatar=false}) {
  const [url,setUrl]=useState(null),[error,setError]=useState(null);
  useEffect(()=>{
    let active=true,objectUrl;const controller=new AbortController();
    api.request('GET',image.url,{binary:true,signal:controller.signal}).then(blob=>{
      if(active){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}
    }).catch(error=>{if(active)setError(error);});
    return()=>{active=false;controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[api,image.url]);
  const label=avatar?'Ảnh đại diện':`Ảnh ${index+1}${image.isCover?', ảnh bìa':''}`;
  return <figure className="review-image">{url?<a href={url} target="_blank" rel="noreferrer"><img src={url} alt={label} loading="lazy"/></a>:error?<ErrorNotice error={error}/>:<span role="status">Đang tải ảnh…</span>}<figcaption>{label}</figcaption></figure>;
}
export function MediaGallery({api,revisionId}) {
  const [images,setImages]=useState([]),[avatar,setAvatar]=useState(null),[error,setError]=useState(null);
  useEffect(()=>{
    let active=true;const controller=new AbortController();
    api.request('GET',`/admin/revisions/${revisionId}/images`,{signal:controller.signal}).then(data=>{if(active){setImages(data.images);setAvatar(data.avatar??null);}}).catch(error=>{if(active)setError(error);});
    return()=>{active=false;controller.abort();};
  },[api,revisionId]);
  if(error)return <ErrorNotice error={error}/>;
  return <section aria-label="Hình ảnh phiên bản"><h4>Hình ảnh</h4>{images.length||avatar?<div className="review-gallery">{avatar&&<ImagePreview key={avatar.id} api={api} image={avatar} avatar/>}{images.map((image,index)=><ImagePreview key={image.id} api={api} image={image} index={index}/>)}</div>:<p className="muted">Phiên bản này chưa có ảnh.</p>}</section>;
}
