import QRCode from 'qrcode';

// Fixture helper is only used by the isolated automated tests.
export function vietQrFixture({bankBin,accountNumber,amount,content}){
  const tlv=(tag,value)=>`${tag}${String(value.length).padStart(2,'0')}${value}`;
  const recipient=tlv('00',bankBin)+tlv('01',accountNumber);
  const merchant=tlv('00','A000000727')+tlv('01',recipient)+tlv('02','QRIBFTTA');
  const text=tlv('00','01')+tlv('01','12')+tlv('38',merchant)+tlv('53','704')+tlv('54',String(amount))+tlv('58','VN')+tlv('62',tlv('08',content))+'6304';
  let crc=0xffff;
  for(const byte of Buffer.from(text)){
    crc^=byte<<8;
    for(let i=0;i<8;i++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff;
  }
  return QRCode.toBuffer(text+crc.toString(16).toUpperCase().padStart(4,'0'),{width:320,margin:4});
}
