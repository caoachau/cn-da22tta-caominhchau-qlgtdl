import sharp from 'sharp';
import jsQR from 'jsqr';
import QRCode from 'qrcode';

function fields(payload){
  if(typeof payload!=='string')throw new Error('SEPAY_QR_INVALID');
  const result=new Map();
  for(let offset=0;offset<payload.length;){
    const header=payload.slice(offset,offset+4);
    if(!/^\d{4}$/.test(header))throw new Error('SEPAY_QR_INVALID');
    const tag=header.slice(0,2),length=Number(header.slice(2)),end=offset+4+length;
    if(!length||end>payload.length||result.has(tag))throw new Error('SEPAY_QR_INVALID');
    result.set(tag,payload.slice(offset+4,end));
    offset=end;
  }
  return result;
}

function crc16(payload){
  let crc=0xffff;
  for(const byte of Buffer.from(payload,'utf8')){
    crc^=byte<<8;
    for(let bit=0;bit<8;bit++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff;
  }
  return crc.toString(16).padStart(4,'0').toUpperCase();
}

export async function verifyVietQrImage(bytes,{bankBin,accountNumber,amount,content}){
  const {data,info}=await sharp(bytes,{limitInputPixels:1_048_576}).ensureAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  if(info.channels!==4)throw new Error('SEPAY_QR_INVALID');
  const payload=jsQR(new Uint8ClampedArray(data),info.width,info.height,{inversionAttempts:'dontInvert'})?.data;
  const root=fields(payload),merchant=fields(root.get('38')),recipient=fields(merchant.get('01')),additional=fields(root.get('62'));
  if(root.get('00')!=='01'||!['11','12'].includes(root.get('01'))||root.get('53')!=='704'||root.get('58')!=='VN'||
      merchant.get('00')!=='A000000727'||merchant.get('02')!=='QRIBFTTA'||recipient.get('00')!==bankBin||recipient.get('01')!==accountNumber||
      !/^\d+(?:\.0{1,2})?$/.test(root.get('54')??'')||Number(root.get('54'))!==amount||additional.get('08')!==content||
      !/6304[A-Fa-f\d]{4}$/.test(payload)||crc16(payload.slice(0,-4))!==root.get('63')?.toUpperCase()){
    throw new Error('SEPAY_QR_INVALID');
  }
  return payload;
}

async function renderVietQr(payload, parameters){
  const bytes = await QRCode.toBuffer(payload,{
    errorCorrectionLevel:'M',scale:8,margin:4,
    color:{dark:'#000000ff',light:'#ffffffff'},
  });
  await verifyVietQrImage(bytes,parameters);
  return bytes;
}

export async function normalizeVietQrImage(bytes, parameters){
  const payload = await verifyVietQrImage(bytes, parameters);
  return renderVietQr(payload, parameters);
}

export async function createVietQrImage({bankBin,accountNumber,amount,content}){
  if(!/^\d{6}$/.test(bankBin)||!/^\d{5,32}$/.test(accountNumber)||!Number.isSafeInteger(amount)||amount<=0||
    !/^SEVQR NEP[A-F0-9]{24}$/.test(content))throw new Error('SEPAY_QR_INVALID');
  const tlv=(tag,value)=>`${tag}${String(value.length).padStart(2,'0')}${value}`;
  const beneficiary=tlv('00',bankBin)+tlv('01',accountNumber);
  const merchant=tlv('00','A000000727')+tlv('01',beneficiary)+tlv('02','QRIBFTTA');
  const prefix=tlv('00','01')+tlv('01','12')+tlv('38',merchant)+tlv('53','704')+tlv('54',String(amount))+tlv('58','VN')+tlv('62',tlv('08',content))+'6304';
  return renderVietQr(prefix+crc16(prefix),{bankBin,accountNumber,amount,content});
}
