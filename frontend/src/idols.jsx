import React,{useEffect,useState} from 'react';
import {useApp} from './state';
import {Avatar,Icon,VerifiedStar} from './ui';
import {CropPhoto,preparePhoto,PROFILE_IMAGE_ACCEPT} from './photo-crop';

const SIGNS=['','Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const BLANK={birthday:'',zodiac:{sun:'',moon:'',rising:''},mbti:'',height:'',bornCity:'',bornState:'',
 favoriteColors:[],quote:'',yearGoal:'',idolGoal:''};
function readableBirthday(value){
 const m=/^(\d\d)-(\d\d)$/.exec(value||'');
 if(!m)return '';
 const date=new Date(Date.UTC(2024,Number(m[1])-1,Number(m[2])));
 return date.toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'});
}
function PhotoManager({member,kind,onCrop}){
 const {data,run,message}=useApp(),[busy,setBusy]=useState(false),[dragged,setDragged]=useState(null);
 const profile=data?.idolProfiles?.[member.id]||BLANK;
 const photos=kind==='gallery'?(profile.gallery||[]):(profile.circleGallery||[]);
 const max=kind==='gallery'?12:8;
 async function send(payload){return run('/api/idol-gallery/update',{idolId:member.id,kind,...payload});}
 async function guarded(job){if(busy)return;setBusy(true);try{await job();}catch(err){message(err.message);}finally{setBusy(false);}}
 async function receiveFiles(fileList,replaceId=null){
  const files=Array.from(fileList||[]);if(!files.length)return;
  await guarded(async()=>{
   for(const file of files.slice(0,replaceId?1:Math.max(0,max-photos.length))){
    const originalDataUrl=await preparePhoto(file,{maxChars:1450000});
    if(kind==='circle'){onCrop({source:originalDataUrl,originalDataUrl,replaceId});break;}
    await send({action:replaceId?'replace':'upload',id:replaceId,originalDataUrl});
   }
  });
 }
 async function move(from,to){
  if(from===to||to<0||to>=photos.length)return;
  await guarded(async()=>{const order=photos.map(p=>p.id);const moved=order.splice(from,1)[0];order.splice(to,0,moved);await send({action:'reorder',ids:order});});
 }
 async function remove(p){
  if(!window.confirm('Remove this photo from the '+kind+' gallery?'))return;
  await guarded(()=>send({action:'delete',id:p.id}));
 }
 return <section className="idol-photo-manager">
  <div className="idol-photo-manager-top"><div><strong>{kind==='gallery'?'Main gallery':'Circular profile pictures'}</strong>
   <small>{photos.length}/{max} · Drag or use arrows to reorder. The first photo is featured.</small></div>
   {photos.length<max&&<label className="action secondary idol-photo-upload">+ Add photo{kind==='gallery'?'s':''}
    <input type="file" accept={PROFILE_IMAGE_ACCEPT} multiple={kind==='gallery'} disabled={busy} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';receiveFiles(files);}}/>
   </label>}
  </div>
  <div className="idol-photo-manager-items">
   {photos.map((p,i)=><div className="idol-photo-manager-item" key={p.id}
    draggable={!busy} onDragStart={e=>{setDragged(i);e.dataTransfer.effectAllowed='move';}}
    onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(dragged!==null)move(dragged,i);setDragged(null);}} onDragEnd={()=>setDragged(null)}>
    <img src={p.url} className={kind==='circle'?'round':''} alt={'Gallery photo '+(i+1)}/>
    <small>{i===0?'★ Featured':'Photo '+(i+1)}</small>
    <div className="idol-photo-manager-actions">
     <button type="button" disabled={busy||i===0} onClick={()=>move(i,i-1)} title="Move earlier">←</button>
     <button type="button" disabled={busy||i===photos.length-1} onClick={()=>move(i,i+1)} title="Move later">→</button>
     {kind==='circle'&&<button type="button" onClick={()=>onCrop({source:p.originalUrl,replaceId:p.id,recrop:true})}>Crop</button>}
     <label>Replace<input type="file" accept={PROFILE_IMAGE_ACCEPT} disabled={busy} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';receiveFiles(files,p.id);}}/></label>
     <button type="button" onClick={()=>remove(p)} disabled={busy} title="Remove photo">×</button>
    </div>
   </div>)}
   {!photos.length&&<p className="fineprint">No official photos have been added yet.</p>}
  </div>
  {kind==='circle'&&photos.length<max&&profile.gallery?.length>0&&<div className="idol-photo-from-gallery">
   <small>Make a circular photo from the gallery:</small>
   {profile.gallery.map(p=><button key={p.id} type="button" onClick={()=>onCrop({source:p.originalUrl,fromGallery:true})} title="Crop this gallery photo as a circle">
    <img src={p.url} alt="Gallery source"/></button>)}
  </div>}
 </section>;
}

function IdolEditor({member,profile,close}){
 const {run,message}=useApp();
 const [draft,setDraft]=useState(()=>({...BLANK,...profile,zodiac:{...BLANK.zodiac,...profile.zodiac},
  favoriteColors:(profile.favoriteColors||[]).map(c=>({...c}))}));
 const [cropJob,setCropJob]=useState(null),[busy,setBusy]=useState(false);
 const set=(key,value)=>setDraft(d=>({...d,[key]:value}));
 const zodiac=(key,value)=>setDraft(d=>({...d,zodiac:{...d.zodiac,[key]:value}}));
 const colors=(index,key,value)=>setDraft(d=>({...d,favoriteColors:d.favoriteColors.map((c,i)=>i===index?{...c,[key]:value}:c)}));
 async function save(e){
  e.preventDefault();setBusy(true);
  try{
   await run('/api/idol-profiles/update',{idolId:member.id,
    birthday:draft.birthday,zodiac:draft.zodiac,mbti:draft.mbti,height:draft.height,
    bornCity:draft.bornCity,bornState:draft.bornState,favoriteColors:draft.favoriteColors,
    quote:draft.quote,yearGoal:draft.yearGoal,idolGoal:draft.idolGoal});
   message('Member profile saved ♡');close();
  }catch(err){message(err.message);}finally{setBusy(false);}
 }
 return <div className="react-modal-cover" role="presentation" onMouseDown={e=>e.target===e.currentTarget&&close()}>
  <div className="react-modal idol-editor" role="dialog" aria-modal="true" aria-label={'Edit '+member.name+' member profile'}>
   <header><div><span className="eyebrow">{member.team} · MEMBERS</span><h2>Edit {member.name}'s Profile</h2></div><button aria-label="Close editor" onClick={close}><Icon name="x"/></button></header>
   <div className="idol-editor-media">
    <PhotoManager member={member} kind="gallery" onCrop={setCropJob}/>
    <PhotoManager member={member} kind="circle" onCrop={setCropJob}/>
    <p className="fineprint">Photo uploads and ordering save immediately. Biography changes save using the button below.</p>
   </div>
   <form className="react-form" onSubmit={save}>
    <div className="idol-form-grid">
     <label>Birthday (month and day)<input type="text" placeholder="MM-DD" pattern="(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])" maxLength={5} value={draft.birthday} onChange={e=>set('birthday',e.target.value)}/></label>
     <label>MBTI<input maxLength={8} placeholder="INFP-T" value={draft.mbti} onChange={e=>set('mbti',e.target.value.toUpperCase())}/></label>
     <label>Height<input maxLength={26} placeholder="5'3&#34; / 160 cm" value={draft.height} onChange={e=>set('height',e.target.value)}/></label>
     <label>Born in — city<input maxLength={70} placeholder="City" value={draft.bornCity} onChange={e=>set('bornCity',e.target.value)}/></label>
     <label>Born in — state<input maxLength={70} placeholder="State" value={draft.bornState} onChange={e=>set('bornState',e.target.value)}/></label>
    </div>
    <fieldset className="idol-zodiac-fieldset"><legend>Zodiac placements (all optional)</legend><div className="idol-form-grid">
     {['sun','moon','rising'].map(key=><label key={key}>{key[0].toUpperCase()+key.slice(1)} sign<select value={draft.zodiac[key]||''} onChange={e=>zodiac(key,e.target.value)}>{SIGNS.map(s=><option key={s} value={s}>{s||'Not provided'}</option>)}</select></label>)}
    </div><small>You can show only your Sun sign, only Rising, or any combination.</small></fieldset>
    <fieldset className="idol-zodiac-fieldset"><legend>Favorite colors (maximum 2)</legend>
     {(draft.favoriteColors||[]).map((color,i)=><div className="idol-color-editor" key={i}>
      <input type="color" aria-label={'Favorite color '+(i+1)+' picker'} value={color.color} onChange={e=>colors(i,'color',e.target.value)}/>
      <input aria-label={'Favorite color '+(i+1)+' name'} maxLength={35} placeholder="Custom color name" value={color.name} onChange={e=>colors(i,'name',e.target.value)}/>
      <button type="button" aria-label={'Remove color '+(i+1)} onClick={()=>setDraft(d=>({...d,favoriteColors:d.favoriteColors.filter((_,n)=>n!==i)}))}><Icon name="x" size={16}/></button>
     </div>)}
     {draft.favoriteColors.length<2&&<button type="button" className="action soft" onClick={()=>setDraft(d=>({...d,favoriteColors:[...d.favoriteColors,{name:'',color:'#d9a6da'}]}))}>+ Add favorite color</button>}
    </fieldset>
    <label>Favorite quote<textarea maxLength={300} value={draft.quote} onChange={e=>set('quote',e.target.value)}/></label>
    <label>This year's goal<textarea maxLength={500} value={draft.yearGoal} onChange={e=>set('yearGoal',e.target.value)}/></label>
    <label>Goal as an idol<textarea maxLength={500} value={draft.idolGoal} onChange={e=>set('idolGoal',e.target.value)}/></label>
    <p className="fineprint">These details are public. Only publish information this idol approves sharing.</p>
    <button className="action primary full" type="submit" disabled={busy}>{busy?'Saving profile…':'Save member profile'}</button>
   </form>
  </div>
  {cropJob&&<CropPhoto source={cropJob.source} title={'Crop '+member.name+' circle photo'} onCancel={()=>setCropJob(null)}
   onSave={async cropped=>{
    const body={idolId:member.id,kind:'circle',action:cropJob.recrop?'crop':cropJob.replaceId?'replace':'upload',
     ...(cropJob.replaceId?{id:cropJob.replaceId}:{}),
     ...(cropJob.recrop?{}:{originalDataUrl:cropJob.originalDataUrl||await (async()=>{
      const response=await fetch(cropJob.source,{credentials:'same-origin'});
      if(!response.ok)throw Error('Could not load the source photo.');
      return preparePhoto(new File([await response.blob()],'gallery.jpg',{type:'image/jpeg'}),{maxChars:1450000});
     })()}),
     cropDataUrl:cropped};
    await run('/api/idol-gallery/update',body);setCropJob(null);message('Circle photo saved ♡');
   }}/>}
 </div>;
}
function InfoRow({label,children}){
 return children?<div><dt>{label}</dt><dd>{children}</dd></div>:null;
}
function Gallery({member,profile}){
 const [slide,setSlide]=useState(0),[failed,setFailed]=useState(false);
 const photos=profile.gallery?.length?profile.gallery.map(p=>p.url):
  [profile.photoUrl||member.avatarUrl||(member.id==='arielle'?'/assets/portraits/arielle_real.webp':null)].filter(Boolean);
 const index=slide<photos.length?slide:0;
 function select(i){setSlide((i+photos.length)%photos.length);setFailed(false);}
 useEffect(()=>setFailed(false),[photos[index]]);
 if(!photos.length)return null;
 return <section className="idol-gallery" aria-label={member.name+' photo gallery'}>
  <div className="idol-feature">
   {!failed?<img src={photos[index]} alt={member.name+' · official photo '+(index+1)} onError={()=>setFailed(true)}/>:<span>Photo unavailable</span>}
   <div className="photo-label">Photo gallery{photos.length>1&&<span aria-live="polite">{index+1} / {photos.length}</span>}</div>
   {photos.length>1&&<>
    <button type="button" aria-label="Previous gallery photo" onClick={()=>select(index-1)}><Icon name="chevron"/></button>
    <button type="button" aria-label="Next gallery photo" onClick={()=>select(index+1)}><Icon name="chevron"/></button>
   </>}
  </div>
  {photos.length>1&&<div className="idol-thumbnails">{photos.map((src,i)=><button type="button" key={src+i} aria-pressed={i===index} onClick={()=>select(i)} aria-label={'Show photo '+(i+1)}><img src={src} alt=""/></button>)}</div>}
 </section>;
}
export function MeetIdolsPage(){
 const {data,routeDetail,navigate,selectedIdolId,setSelectedIdolId,setSelectedProfile}=useApp();
 const members=data?.members||[],me=data?.me;
 const [edit,setEdit]=useState(false);
 const active=members.find(m=>m.id===(routeDetail||selectedIdolId))||members[0];
 useEffect(()=>{setEdit(false);},[active?.id]);
 if(!active)return <p>No idol profiles available.</p>;
 const profile=data.idolProfiles?.[active.id]||BLANK,zodiac=profile.zodiac||{};
 const social=Object.values(data.social?.profiles||{}).find(p=>p?.verifiedIdol&&p.idolId===active.id);
 const canEdit=me&&!me.mustChangePassword&&(me.role==='admin'||(me.role==='idol'&&me.idolId===active.id));
 const showMessages=!me||(me.role||'fan')==='fan';
 const hasPhoto=profile.gallery?.length||profile.photoUrl||active.avatarUrl||active.id==='arielle';
 const hometown=[profile.bornCity,profile.bornState].filter(Boolean).join(', ');
 const entry=data.officialDiary?.diaries?.find(e=>e.authorId===social?.id||e.author?.trim().toLowerCase()===active.name.toLowerCase());
 const hasBio=profile.birthday||profile.mbti||profile.height||hometown||profile.favoriteColors?.length;
 const hasZodiac=zodiac.sun||zodiac.moon||zodiac.rising;
 const hasGoals=profile.quote||profile.yearGoal||profile.idolGoal;
 function select(member){if(member){setSelectedIdolId(member.id);navigate('idols',member.id);}}
 return <main className="view idol-directory">
  <div className="idol-heading">
   <h1>Idol profiles</h1>
   <nav aria-label="Choose team">{[...new Set(members.map(m=>m.team))].map(team=>
    <button key={team} aria-pressed={active.team===team} onClick={()=>{if(active.team!==team)select(members.find(m=>m.team===team));}}>{team}</button>)}</nav>
  </div>
  <nav className="idol-picker" aria-label="Choose an idol">
   {members.filter(m=>m.team===active.team).map(m=><button key={m.id} aria-current={active.id===m.id?'page':undefined} onClick={()=>select(m)}>
    <Avatar member={m} size="sm"/><span>{m.name}</span></button>)}
  </nav>
  <article className={'idol-biography'+(hasPhoto?' with-photo':'')} aria-label={active.name+' official biography'}>
   <header className="official-identity">
    <div className="official-portrait"><Avatar member={{...active,avatarUrl:profile.circlePhotoUrl||active.avatarUrl||profile.gallery?.[0]?.url||profile.photoUrl}} profile={social} size="xl"/></div>
    <div className="official-person">
     <span className="eyebrow">Official idol profile</span>
     <h2>{active.name} <VerifiedStar profile={{verifiedIdol:true}}/></h2>
     <p>{active.team} · USA50{social&&' · @'+social.handle}</p>
    </div>
    {social&&<div className="oshi-total"><strong>{social.oshiCount||0}</strong><span>Oshi fans</span></div>}
    <div className="official-profile-links">
     {showMessages&&<button className="action primary" onClick={()=>navigate('messages','idol:'+active.id)}><Icon name="messages" size={16}/>Idol messages</button>}
     {social&&<button className="action secondary" onClick={()=>{navigate('profile');setSelectedProfile(social.id);}}><Icon name="community" size={16}/>Social profile</button>}
     {entry&&<button className="action secondary" onClick={()=>navigate('diary',entry.id)}><Icon name="collection" size={15}/>Diary</button>}
     {canEdit&&<button className="action secondary" onClick={()=>setEdit(true)}><Icon name="settings" size={15}/>Edit biography</button>}
    </div>
   </header>
   <Gallery key={active.id} member={active} profile={profile}/>
   <div className="idol-info">
    <section>
     <h3>About {active.name}</h3>
     {social?.bio&&social.bio!=='Sharing my USA50 fan moments ♡'&&<p>{social.bio}</p>}
     <dl>
      <InfoRow label="Team">{active.team}</InfoRow>
      <InfoRow label="Birthday">{readableBirthday(profile.birthday)}</InfoRow>
      <InfoRow label="Personality (MBTI)">{profile.mbti}</InfoRow>
      <InfoRow label="Height">{profile.height}</InfoRow>
      <InfoRow label="Birthplace">{hometown}</InfoRow>
      {profile.favoriteColors?.length>0&&<InfoRow label="Favorite colors"><span className="idol-colors">{profile.favoriteColors.map((color,i)=><span key={i}><i style={{background:color.color}}/>{color.name||color.color}</span>)}</span></InfoRow>}
     </dl>
     {!hasBio&&!hasGoals&&!hasZodiac&&<p>{active.name} hasn’t added a biography yet.</p>}
    </section>
    {hasZodiac&&<section><h3>Zodiac signs</h3><dl className="signs">
     <InfoRow label="Sun sign">{zodiac.sun}</InfoRow><InfoRow label="Moon sign">{zodiac.moon}</InfoRow><InfoRow label="Rising sign">{zodiac.rising}</InfoRow>
    </dl></section>}
    {hasGoals&&<section><h3>In {active.name}’s words</h3>
     {profile.quote&&<><h4>Favorite quote</h4><blockquote>“{profile.quote}”</blockquote></>}
     {profile.yearGoal&&<><h4>This year’s goal</h4><p>{profile.yearGoal}</p></>}
     {profile.idolGoal&&<><h4>Goal as an idol</h4><p>{profile.idolGoal}</p></>}
    </section>}
    {profile.circleGallery?.length>1&&<section><h3>Profile photos</h3><div className="idol-portraits">{profile.circleGallery.map((p,i)=><img key={p.id} src={p.url} alt={active.name+' portrait '+(i+1)}/>)}</div></section>}
   </div>
  </article>
  {edit&&canEdit&&<IdolEditor key={active.id} member={active} profile={profile} close={()=>setEdit(false)}/>}
 </main>;
}
