from pathlib import Path
import json,hashlib,subprocess,sys,csv
from PIL import Image,ImageOps
from collections import Counter
root=Path(sys.argv[1]); evidence=root/'evidence'
repo=Path.cwd()
design=json.loads((repo/'frontend/mobile-app/tourism_ui/design-source.json').read_text(encoding='utf8'))
known={i['asset']:i for i in design['assets']}
extensions={'.jpg','.jpeg','.png','.webp','.gif','.ico','.avif','.svg'}
tracked=[Path(x) for x in subprocess.check_output(['git','ls-files','-z','--','frontend','backend']).decode('utf8').split('\0') if x]
def inspect(f):
 try:
  with Image.open(f) as image:
   imageFormat=image.format
   image=ImageOps.exif_transpose(image)
   grey=image.convert('L').resize((9,8),Image.Resampling.LANCZOS)
   pixel=list(grey.getdata())
   h=sum(int(pixel[y*9+x]>pixel[y*9+x+1])<<(y*8+x) for y in range(8) for x in range(8))
   return {'format':imageFormat or 'decoded','width':image.width,'height':image.height},h
 except OSError:
  return {'format':'SVG' if f.suffix=='.svg' else 'UNKNOWN','width':None,'height':None},None
assets=[]; fingerprints={}
for f in tracked:
 if f.suffix.lower() not in extensions or not f.is_file():continue
 digest=hashlib.sha256(f.read_bytes()).hexdigest()
 info,h=inspect(f)
 meta=known.get(f.name) if str(f).startswith(str(Path('frontend/mobile-app/tourism_ui/assets/images'))) else None
 if meta: fingerprints[str(f)]=h
 assets.append({'path':f.as_posix(),'bytes':f.stat().st_size,'sha256':digest,**info,
     'source':'Google Stitch / design-source.json' if meta else 'Asset kỹ thuật hoặc hình nguồn chưa xác định trong mã',
     'designDescription':meta.get('description') if meta else None,'designScreen':meta.get('screen') if meta else None})
uploads=json.loads((evidence/'media-demo-network.json').read_text(encoding='utf8'))
for row in uploads:
 row['role']='AVATAR' if row['kind']=='HOUSEHOLD' and row['sortOrder']==12 else 'COVER' if row['isCover'] else 'GALLERY'
 if not row.get('sha256'):continue
 f=repo/'.cache/task2-public-media'/row['sha256']
 info,h=inspect(f)
 row.update(info)
 row['format']='WEBP' if row['mimeType']=='image/webp' and info['width'] else info['format']
 if h is not None:
  matches=sorted(((h^v).bit_count(),k) for k,v in fingerprints.items() if v is not None)
  if matches and matches[0][0]<=5:
   row['candidateAsset']=Path(matches[0][1]).as_posix()
   row['hashDistance']=matches[0][0]
   row['candidateDesignDescription']=known[Path(matches[0][1]).name].get('description')
def summary(rows):
 hashes=Counter(x['sha256'] for x in rows if x.get('sha256'))
 return {'records':len(rows),'hashed':sum(hashes.values()),'uniqueHashes':len(hashes),'duplicateRowsBeyondFirst':sum(hashes.values())-len(hashes),'duplicateGroups':sum(n>1 for n in hashes.values())}
result={'repo':summary(assets),'demoUploads':summary(uploads),'assets':assets,'uploads':uploads}
(evidence/'media-inventory.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
for filename, rows in [('repository-media.csv',assets),('demo-media.csv',uploads)]:
 cols=list(dict.fromkeys(key for row in rows for key in row))
 with (evidence/filename).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=cols)
  w.writeheader();w.writerows(rows)
print(json.dumps({key:result[key] for key in ('repo','demoUploads')},ensure_ascii=False))
